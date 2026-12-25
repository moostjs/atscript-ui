import type { UiT } from "@atscript/ui";
import { computed, ref, watch, type ComputedRef, type Unit } from "../reactivity";
import { createWatcher } from "../units";
import { askInBackground, askInTurn } from "./passkey-turns";
import type { AsPasskeyRequest } from "./types";
import { answerText, creationOptionsOf, requestOptionsOf } from "./webauthn-json";

export interface PasskeyOptions {
  request: () => AsPasskeyRequest | undefined;
  /** Whether the browser also offers the passkeys in the autofill of an input. */
  autofill: () => boolean | undefined;
  /** Nothing is asked while it is so: a disabled, a read-only or a hidden field. */
  locked: () => boolean;
  value: () => string | undefined;
  setValue: (value: string | undefined) => void;
  /** Runs the field's action. */
  act: () => void;
  /** The error the form has for the field. */
  fieldError: () => string | undefined;
  t: UiT;
}

export interface PasskeyShown {
  /** There is something to press: the server asks for a passkey, and the browser can. */
  available: boolean;
  /** The browser asks the user after a press. */
  busy: boolean;
  error: string | undefined;
}

/** While started, it asks for the autofill; it has to be started in the browser alone. */
export interface Passkey extends Unit {
  shown: ComputedRef<PasskeyShown>;
  /** For the click of the button. It never rejects. */
  ask: () => Promise<void>;
}

/** A call for the autofill that ends sooner was refused, not cancelled, and would be again. */
const REFUSED_WITHIN_MS = 1000;

/**
 * After so many answers from the autofill it is not asked for any more. The server sends a new
 * challenge for each that it refuses, and a device that answers by itself would never stop.
 */
const MAX_AUTOFILL_ANSWERS = 3;

function canAsk(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext !== false &&
    typeof window.PublicKeyCredential === "function" &&
    !!navigator.credentials
  );
}

async function canAutofill(): Promise<boolean> {
  try {
    return (await PublicKeyCredential.isConditionalMediationAvailable?.()) === true;
  } catch {
    return false;
  }
}

/** The browser's answer; `null` as `credentials.get` says it. */
async function askBrowser(
  { kind, options }: AsPasskeyRequest,
  init: { signal: AbortSignal; mediation?: "conditional" },
): Promise<PublicKeyCredential | null> {
  const credential =
    kind === "add"
      ? await navigator.credentials.create({ ...init, publicKey: creationOptionsOf(options) })
      : await navigator.credentials.get({ ...init, publicKey: requestOptionsOf(options) });
  return credential as PublicKeyCredential | null;
}

const nameOf = (error: unknown) => (error as { name?: unknown } | null | undefined)?.name;
/** Also a timeout, which the browser does not tell from it. */
const isCancelled = (error: unknown) =>
  nameOf(error) === "NotAllowedError" || nameOf(error) === "AbortError";

/** The error alone: neither what was asked nor the answer belongs on the console. */
function log(error: unknown): void {
  console.error("[atscript-ui] AsPasskey: the browser could not use a passkey:", error);
}

/** Signs in with a passkey, or adds one: asks the browser, and hands its answer to the form. */
export function createPasskey(opts: PasskeyOptions): Passkey {
  // Not known in a server's render, nor in the first one of the browser, which has to say the same.
  const isSupported = ref<boolean>();
  const busy = ref(false);
  const problem = ref<"UI_AOOTH_PASSKEY_EXISTS" | "UI_AOOTH_PASSKEY_FAILED">();
  /** The server's error at the field, which the form drops as the refused value goes. */
  const refusal = ref<string>();
  let isStarted = false;
  let press: AbortController | undefined;

  const shown = computed<PasskeyShown>(() => {
    const isAsked = !!opts.request();
    return {
      available: isAsked && isSupported.value !== false,
      busy: busy.value,
      error: isAsked ? errorText() : undefined,
    };
  });
  function errorText(): string | undefined {
    if (isSupported.value === false) {
      // With `autofill` it is one of several ways to sign in: the form does without it.
      return opts.autofill() ? undefined : opts.t("UI_AOOTH_PASSKEY_UNSUPPORTED");
    }
    return problem.value ? opts.t(problem.value) : refusal.value;
  }

  function clearError() {
    problem.value = undefined;
    refusal.value = undefined;
  }

  function endPress() {
    press = undefined;
    busy.value = false;
  }

  function cancelPress() {
    press?.abort();
    endPress();
  }

  function handOver(answer: string) {
    clearError();
    try {
      opts.setValue(answer);
      opts.act();
    } catch (error) {
      // Of the app's own handler. As in a click: the page hears of it, and nothing here stops.
      if (typeof reportError === "function") reportError(error);
      else console.error("[atscript-ui] AsPasskey: the action failed:", error);
    }
  }

  async function ask() {
    const request = opts.request();
    if (!request || !isStarted || !isSupported.value || press || opts.locked()) return;
    const own = (press = new AbortController());
    busy.value = true;
    clearError();
    await askInTurn(own, async (signal) => {
      let answer: string | undefined;
      try {
        const credential = await askBrowser(request, { signal });
        if (signal.aborted) return;
        if (credential) answer = answerText(credential);
      } catch (error) {
        if (signal.aborted) return;
        if (request.kind === "add" && nameOf(error) === "InvalidStateError") {
          problem.value = "UI_AOOTH_PASSKEY_EXISTS";
        } else if (!isCancelled(error)) {
          problem.value = "UI_AOOTH_PASSKEY_FAILED";
          log(error);
        }
      }
      endPress();
      if (answer !== undefined) {
        // Before the turn of the autofill: this challenge has its answer.
        leaveAutofill?.();
        handOver(answer);
      }
    });
    // Another form of the page took the turn.
    if (press === own) endPress();
  }

  // ── Autofill ──────────────────────────────────────────────
  let leaveAutofill: (() => void) | undefined;
  /** Kept through a stop and a new start: it is the same form. */
  const autofillAnswers = ref(0);

  /** Waits for a passkey picked in the autofill; returns the stop. */
  function waitForAutofill(): () => void {
    let isOver = false;
    function leave() {
      isOver = true;
      stop?.();
    }
    let stop: (() => void) | undefined;
    leaveAutofill = leave;
    void canAutofill().then((can) => {
      if (can && !isOver) stop = askInBackground(wait);
    });
    async function wait(signal: AbortSignal) {
      const request = opts.request();
      const since = Date.now();
      let credential: PublicKeyCredential | null = null;
      try {
        if (request) credential = await askBrowser(request, { signal, mediation: "conditional" });
        if (signal.aborted) return;
        if (credential) {
          const answer = answerText(credential);
          leave();
          autofillAnswers.value++;
          handOver(answer);
          return;
        }
      } catch (error) {
        if (signal.aborted) return;
        if (!isCancelled(error)) {
          // The user has asked for nothing yet: the button says it, once pressed.
          if (credential) problem.value = "UI_AOOTH_PASSKEY_FAILED";
          log(error);
          leave();
          return;
        }
      }
      if (Date.now() - since < REFUSED_WITHIN_MS) leave();
    }
    return leave;
  }

  /** The challenge the autofill is to answer; `undefined`: none. */
  const autofillFor = computed(() => {
    const request = opts.request();
    if (!isSupported.value || !opts.autofill() || opts.locked()) return undefined;
    if (autofillAnswers.value >= MAX_AUTOFILL_ANSWERS) return undefined;
    return request?.kind === "login" ? request.options.challenge : undefined;
  });

  // ── A new challenge ───────────────────────────────────────
  // Each is good for one answer. The request is another object in every answer of the server.
  const challenges = createWatcher(
    () => opts.request()?.options.challenge,
    (_, last) => {
      cancelPress();
      clearError();
      if (last === undefined || opts.value() === undefined) return;
      refusal.value = opts.fieldError();
      opts.setValue(undefined);
    },
  );

  return {
    shown,
    ask,
    start() {
      isStarted = true;
      isSupported.value = canAsk();
      const stops = [
        challenges.start(),
        watch(opts.locked, (isLocked) => isLocked && cancelPress()),
        watch(
          autofillFor,
          (challenge, _, onCleanup) => {
            if (challenge !== undefined) onCleanup(waitForAutofill());
          },
          { immediate: true },
        ),
      ];
      return () => {
        isStarted = false;
        for (const stop of stops) stop();
        cancelPress();
      };
    },
  };
}
