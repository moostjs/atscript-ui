import { forgetOfflineMeta, retryValueHelpTexts } from "@atscript/ui";
import { deviceTimeOf } from "./device-data";
import { shallowRef, type Ref, type Unit } from "./reactivity";

// Whether the server can be reached, for all that is on the page. It is offline when the browser says
// so, and after a request without any answer; until the next answer, or until the browser says that
// the network is back.

/**
 * The waits before the server is asked whether it is there again. The browser does not tell when the
 * Wi-Fi is there and the way behind it is not.
 */
const PAUSES_MS = [2000, 5000, 10_000, 20_000, 40_000, 60_000];
/** Without an answer for so long, a question has none. */
const QUESTION_MS = 10_000;

/** Asks the server for something small. */
export type AskServer = () => Promise<unknown>;

interface Network {
  /** The browser says so, or {@link isCut}. */
  isOffline: Ref<boolean>;
  /** A request has shown it: the word of the browser alone can be wrong. */
  isCut: Ref<boolean>;
  users: number;
  askers: Set<AskServer>;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** How many questions had no answer. */
  asked: number;
  lastAsked: number;
  /** The question on its way; another one takes its place. */
  question: object | undefined;
}

let network: Network | undefined;
const own = (): Network =>
  (network ??= {
    isOffline: shallowRef(false),
    isCut: shallowRef(false),
    users: 0,
    askers: new Set(),
    timer: undefined,
    asked: 0,
    lastAsked: -Infinity,
    question: undefined,
  });

const isBrowser = () => typeof window !== "undefined";
const isOfflineByBrowser = () => navigator.onLine === false;
const isHidden = () => document.visibilityState === "hidden";

/** Nothing can be expected of the server now. Reactive; `false` in a server render. */
export const isOffline = (): boolean => isBrowser() && own().isOffline.value;
/** As {@link isOffline}, and a request has shown it. */
export const isCut = (): boolean => isBrowser() && own().isCut.value;

/**
 * Follows the network while started. `ask`: how to find out that the server is there again, when
 * nothing else asks it; the one started last is taken. In a server render it does nothing.
 */
export function createNetworkWatch(ask?: AskServer): Unit {
  return {
    start() {
      if (!isBrowser()) return () => {};
      const net = own();
      if (net.users++ === 0) listen(net);
      if (ask) net.askers.add(ask);
      if (net.isCut.value) plan(net);
      return () => {
        if (ask) net.askers.delete(ask);
        if (--net.users === 0) leave(net);
      };
    },
  };
}

function listen(net: Network): void {
  net.isOffline.value = isOfflineByBrowser();
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);
}
function leave(net: Network): void {
  window.removeEventListener("online", onOnline);
  window.removeEventListener("offline", onOffline);
  document.removeEventListener("visibilitychange", onVisible);
  rest(net);
  net.asked = 0;
  net.isOffline.value = false;
  net.isCut.value = false;
}

const onOnline = () => back(own());
/** Is it so? A server on this device answers all the same. */
const onOffline = () => {
  const net = own();
  net.isOffline.value = true;
  if (!isHidden()) question(net);
};
const onVisible = () => {
  const net = own();
  if (isHidden()) rest(net);
  else if (net.isOffline.value) plan(net, net.lastAsked + PAUSES_MS[0]! - Date.now());
};

function rest(net: Network): void {
  clearTimeout(net.timer);
  net.timer = undefined;
  net.question = undefined;
}

/** It answers again, or may. */
function back(net: Network): void {
  rest(net);
  forgetOfflineMeta();
  retryValueHelpTexts();
  net.asked = 0;
  net.isOffline.value = false;
  net.isCut.value = false;
}

function plan(net: Network, ms?: number): void {
  if (net.timer !== undefined || net.question || net.askers.size === 0 || isHidden()) return;
  // The browser tells when it is back.
  if (ms === undefined && isOfflineByBrowser()) return;
  const pause = ms ?? PAUSES_MS[Math.min(net.asked, PAUSES_MS.length - 1)]!;
  net.timer = setTimeout(
    () => {
      net.timer = undefined;
      question(net);
    },
    Math.max(0, pause),
  );
}

function question(net: Network): void {
  const ask = [...net.askers].at(-1);
  if (!ask) return;
  rest(net);
  const mine = (net.question = {});
  net.lastAsked = Date.now();
  net.asked++;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timeout = setTimeout(() => resolve(false), QUESTION_MS);
  });
  const answer = Promise.resolve()
    .then(ask)
    .then(
      (result) => deviceTimeOf(result) === undefined,
      (error) => !isWithoutAnswer(error),
    );
  void Promise.race([answer, late]).then((isThere) => {
    clearTimeout(timeout);
    if (net.question !== mine) return;
    net.question = undefined;
    if (isThere) {
      // The pauses go on growing until something real is answered.
      const { asked } = net;
      back(net);
      net.asked = asked;
    } else {
      cut(net);
    }
  });
}

function cut(net: Network): void {
  net.isOffline.value = true;
  net.isCut.value = true;
  plan(net);
}

/**
 * Learns from a request whether the server can be reached, and gives it back as it is. `isOther`: its
 * answer may come from somewhere else than the server, so that only a failure says something.
 */
export function learn<T>(request: Promise<T>, isOther = false): Promise<T> {
  if (!isBrowser()) return request;
  Promise.resolve(request).then(
    (answer) => {
      const time = deviceTimeOf(answer);
      if (typeof answer === "object" && answer !== null) {
        ages.set(answer, { at: time ?? Date.now(), isOld: time !== undefined, isOther });
      }
      if (time !== undefined) failed();
      else if (!isOther) answered();
    },
    (error: unknown) => {
      if (isWithoutAnswer(error)) failed();
      else if (typeof (error as { status?: unknown } | null)?.status === "number") answered();
    },
  );
  return request;
}

function answered(): void {
  const net = own();
  net.asked = 0;
  if (net.isOffline.value) back(net);
}
function failed(): void {
  const net = own();
  if (net.users > 0) cut(net);
}

// ── How old the data are ──────────────────────────────────────

/** What a part of a page shows. */
export interface DataAge {
  /** When it was read, in milliseconds; of several answers the oldest one. */
  at: number;
  /** It is from the device, or has stayed because a request for newer data got no answer. */
  isOld: boolean;
  /** It may not come from the server at all. */
  isOther: boolean;
}

const ages = new WeakMap<object, DataAge>();

/** That of an answer that {@link learn} has seen; else it is new. */
export const ageOf = (answer: object): DataAge =>
  ages.get(answer) ?? { at: Date.now(), isOld: false, isOther: true };

/** Another object with the data of an answer. */
export function passAge<T extends object>(from: object, to: T): T {
  const age = ages.get(from);
  if (age) ages.set(to, age);
  return to;
}

export function oldestOf(all: readonly (DataAge | undefined)[]): DataAge | undefined {
  let oldest: DataAge | undefined;
  for (const age of all) {
    if (!age) continue;
    oldest = oldest
      ? {
          at: Math.min(oldest.at, age.at),
          isOld: oldest.isOld || age.isOld,
          isOther: oldest.isOther && age.isOther,
        }
      : age;
  }
  return oldest;
}

// ── A request without an answer ───────────────────────────────

/**
 * What `fetch` says in Chrome, Firefox and Safari. Not what Chrome says of a module: that can be gone
 * with a new version of the app.
 */
const FETCH_FAILED =
  /^(failed to fetch(?! dynamically)|fetch failed|networkerror when|load failed|network ?error$|the (network|internet) connection)/i;

/**
 * Whether nothing has answered a request: no server, and no proxy before it. Not one that was
 * cancelled. By its marks, not by its class: an app can have a client of its own.
 */
export function isWithoutAnswer(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { name, aborted, status, message } = error as {
    name?: unknown;
    aborted?: unknown;
    status?: unknown;
    message?: unknown;
  };
  if (aborted === true || name === "AbortError" || typeof status === "number") return false;
  if (name === "TransportError") return true;
  return error instanceof TypeError && FETCH_FAILED.test(String(message));
}

/**
 * `answer`, if the server gave it. One from the device is taken for none: a file would not say how
 * old its rows are.
 */
export function ofServer<T extends object>(answer: T): T {
  const isStored = deviceTimeOf(answer) !== undefined;
  // A page made of an answer has no mark of its own.
  if (!isStored && !ages.get(answer as object)?.isOld) return answer;
  const error = new Error("[atscript-ui] The server did not answer.");
  error.name = "TransportError";
  throw error;
}

/** In place of data that were never loaded, while the server cannot be reached. */
export class OfflineError extends Error {
  override readonly name = "OfflineError";
}

/** `error` as a page shows it: in place of a request without an answer, that there is no connection. */
export const shownError = (
  error: Error,
  t: (id: string, params?: Record<string, unknown>) => string,
): Error =>
  isWithoutAnswer(error)
    ? new OfflineError(t("UI_OFFLINE_NOT_AVAILABLE"), { cause: error })
    : error;
/** By its name: a page can have the code twice. */
export const isOfflineError = (error: unknown): boolean =>
  (error as { name?: unknown } | null | undefined)?.name === "OfflineError";
