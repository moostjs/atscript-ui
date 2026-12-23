import type { WfActionRequest, WfButton, WfFinished, WfMessage, WfNext } from "./finish-types";
import { computed, ref, watch, type ComputedRef, type Ref, type Unit } from "../reactivity";

export interface WfFinishOptions {
  payload: () => WfFinished | null;
  /**
   * The app's router: gets the targets of the app's own origin, of a full address the path. Without
   * one, for a target elsewhere, and when it fails, the browser loads the address.
   */
  navigate: () => ((url: string) => void | Promise<void>) | undefined;
  /** Every action, just before it runs. */
  onAction: (action: WfActionRequest) => void;
  onDismiss: () => void;
  /** Runs an `immediate` action when it is time for it; default at once, with the start. */
  defer?: (run: () => void) => void;
}

/**
 * The finish screen of a workflow. `start()` runs an `immediate` action or the
 * countdown of an `auto` one; its stop clears the countdown. A payload whose
 * action has run or was cancelled does not run again at a later start.
 */
export interface WfFinish extends Unit {
  next: ComputedRef<WfNext | null>;
  message: ComputedRef<WfMessage | null>;
  totalSeconds: Ref<number>;
  secondsRemaining: Ref<number>;
  autoCancelled: Ref<boolean>;
  /** The `auto` mode's skip button. */
  skipScope: ComputedRef<{ readonly label: string; readonly behavior: "now" | "cancel" } | null>;
  skipAuto: () => void;
  cancelAuto: () => void;
  manualPrimary: ComputedRef<WfButton | null>;
  manualOptions: ComputedRef<WfButton[]>;
  triggerButton: (btn: WfButton) => void;
  onKeydown: (ev: KeyboardEvent) => void;
}

/** A target with a host of its own: `https://…`, `//…`. */
const FULL_ADDRESS = /^\s*(https?:)?[\\/]{2}/i;

/** Where a target leads from the page at `href`: `path` for the router, or the browser loads it. */
function routeOf(target: string, href: string | undefined): { path?: string; isScript?: boolean } {
  try {
    const url = new URL(target, href);
    if (url.protocol === "javascript:") return { isScript: true };
    const here = href === undefined ? undefined : new URL(href);
    // Not `origin`: a page in an app's shell (`capacitor:`, `file:`) has none.
    if (url.protocol !== here?.protocol || url.host !== here.host) return {};
    if (!FULL_ADDRESS.test(target)) return { path: target };
    // A path that starts with `//` is the address of another host.
    return url.pathname.startsWith("//") ? {} : { path: url.pathname + url.search + url.hash };
  } catch {
    return { path: target };
  }
}

export function createWfFinish(opts: WfFinishOptions): WfFinish {
  // ── Action execution ───────────────────────────────────────
  async function dispatchRedirect(url: string): Promise<void> {
    const loc = (globalThis as { location?: Partial<Location> }).location;
    const { path, isScript } = routeOf(url, loc?.href);
    if (isScript) {
      console.error(
        `[AsWfFinish] Refused to redirect to "${url}": it is a script, not an address.`,
      );
      return;
    }
    const navigate = opts.navigate();
    if (navigate && path !== undefined) {
      try {
        await navigate(path);
        return;
      } catch (error) {
        // The run is over and its form gone: without a page to go to, the user would be stuck.
        console.error(
          `[AsWfFinish] \`navigate\` failed for "${url}"; the browser loads it.`,
          error,
        );
      }
    }
    if (loc?.assign) {
      loc.assign(url);
      return;
    }
    // Mirrors db-client's SSR-throw posture but soft-fails in the render
    // path — crashing the finish screen is worse than a logged misconfiguration.
    console.error(
      `[AsWfFinish] Cannot redirect to "${url}": no \`navigate\` prop and no browser environment. ` +
        `Pass a \`navigate\` prop to AsWfForm / AsWfFinish.`,
    );
  }

  function runAction(action: WfActionRequest): void {
    // Analytics first so consumers can log even when the action also fires
    // navigation that unloads the page.
    opts.onAction(action);
    if (action.type === "redirect") {
      void dispatchRedirect(action.target);
      return;
    }
    if (action.type === "reload") {
      window.location.reload();
      return;
    }
    if (action.type === "dismiss") {
      opts.onDismiss();
    }
  }

  // ── Derived state ──────────────────────────────────────────
  const next = computed(() => opts.payload()?.next ?? null);
  const message = computed(() => opts.payload()?.message ?? null);

  // ── Auto mode: timer + countdown ───────────────────────────
  let autoTimer: ReturnType<typeof setTimeout> | undefined;
  let countdownInterval: ReturnType<typeof setInterval> | undefined;
  let autoStartedAt = 0;
  const totalSeconds = ref(0);
  const secondsRemaining = ref(0);
  const autoCancelled = ref(false);
  /** The payload whose action has run or was cancelled: a start skips it. */
  let donePayload: WfFinished | null = null;

  function clearAutoTimers(): void {
    if (autoTimer !== undefined) {
      clearTimeout(autoTimer);
      autoTimer = undefined;
    }
    if (countdownInterval !== undefined) {
      clearInterval(countdownInterval);
      countdownInterval = undefined;
    }
  }

  function startAutoTimer(): void {
    const n = next.value;
    if (!n || n.trigger !== "auto") return;
    const payload = opts.payload();
    clearAutoTimers();
    autoCancelled.value = false;
    autoStartedAt = Date.now();
    totalSeconds.value = Math.ceil(n.timeoutMs / 1000);
    secondsRemaining.value = totalSeconds.value;
    autoTimer = setTimeout(() => {
      clearAutoTimers();
      donePayload = payload;
      runAction(n.action);
    }, n.timeoutMs);
    // 250ms tick — fast enough that the integer countdown updates feel
    // responsive near second boundaries, slow enough to avoid wasting frames
    // now that the visible progress is driven by CSS keyframes.
    countdownInterval = setInterval(() => {
      const elapsed = Date.now() - autoStartedAt;
      const remainMs = Math.max(0, n.timeoutMs - elapsed);
      const nextSec = Math.ceil(remainMs / 1000);
      if (nextSec !== secondsRemaining.value) secondsRemaining.value = nextSec;
    }, 250);
  }

  function skipAuto(): void {
    const n = next.value;
    if (!n || n.trigger !== "auto") return;
    const behavior = n.skipButton?.behavior ?? "now";
    clearAutoTimers();
    donePayload = opts.payload();
    if (behavior === "now") {
      runAction(n.action);
    } else {
      // "cancel" → flow ends here; consumer must navigate themselves.
      autoCancelled.value = true;
    }
  }

  function cancelAuto(): void {
    clearAutoTimers();
    donePayload = opts.payload();
    autoCancelled.value = true;
  }

  // ── Start/stop: drive immediate + auto modes ───────────────
  function applyMode(): void {
    const n = next.value;
    if (!n) return;
    if (n.trigger === "immediate") {
      donePayload = opts.payload();
      if (opts.defer) opts.defer(() => runAction(n.action));
      else runAction(n.action);
      return;
    }
    if (n.trigger === "auto") {
      startAutoTimer();
    }
  }

  function start(): () => void {
    // Re-run if payload swaps while started (rare, but defensive).
    const unwatch = watch(
      () => opts.payload(),
      (newPayload, prev) => {
        if (newPayload === prev) return;
        clearAutoTimers();
        applyMode();
      },
    );
    if (opts.payload() !== donePayload) applyMode();
    return () => {
      unwatch();
      clearAutoTimers();
    };
  }

  // ── Manual mode wiring ────────────────────────────────────
  const manualPrimary = computed<WfButton | null>(() =>
    next.value?.trigger === "manual" ? (next.value.primary ?? null) : null,
  );
  const manualOptions = computed<WfButton[]>(() =>
    next.value?.trigger === "manual" ? (next.value.options ?? []) : [],
  );

  function onKeydown(ev: KeyboardEvent): void {
    if (ev.key !== "Enter") return;
    // On a focused button or link, Enter is its own click.
    if ((ev.target as Element).closest("button, a[href]")) return;
    // Enter-key target: primary if set, else first option (round-2 delta).
    const target = manualPrimary.value ?? manualOptions.value[0] ?? null;
    if (!target) return;
    ev.preventDefault();
    runAction(target.action);
  }

  // Render-helpers exposed to slots so consumers can build any UI.
  function triggerButton(btn: WfButton): void {
    runAction(btn.action);
  }

  const skipScope = computed(() => {
    const n = next.value;
    if (n?.trigger !== "auto" || !n.skipButton) return null;
    const behavior = n.skipButton.behavior ?? "now";
    return { label: n.skipButton.label, behavior } as const;
  });

  return {
    next,
    message,
    totalSeconds,
    secondsRemaining,
    autoCancelled,
    skipScope,
    skipAuto,
    cancelAuto,
    manualPrimary,
    manualOptions,
    triggerButton,
    onKeydown,
    start,
  };
}
