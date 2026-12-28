import { forgetOfflineMeta, retryValueHelpTexts } from "@atscript/ui";
import { deviceTimeOf } from "./device-data";
import { shallowRef, type Ref, type Unit } from "./reactivity";
import { isAskedToWait } from "./table/server-wait";

// Whether the server can be reached, for all that is on the page. It is offline when the browser says
// so, and when a request had no answer and a question to the server has none either: one request can
// fail for good while the others are answered (an ad blocker, CORS, a second API that is down), and
// that is an error of its own. A proxy that says 502, 503 or 504 because nobody is behind it is no
// answer either. It lasts until the server answers something that was asked since, until the browser
// says that the network is back, or until the user asks for it and the server answers.
//
// Back, everything on the page is loaded again. Whatever goes wrong, that must not become a loop: a
// connection that is lost again soon is taken for back only after a pause, and the pauses grow.

/**
 * The waits before the server is asked whether it is there again. The browser does not tell when the
 * Wi-Fi is there and the way behind it is not.
 */
const PAUSES_MS = [2000, 5000, 10_000, 20_000, 40_000, 60_000];
/** Without an answer for so long, a question has none. */
const QUESTION_MS = 10_000;
/** The same while a part of the page waits to say why it has no data. */
const DOUBT_MS = 5000;
/** After the user has asked, for so long the user cannot ask again. */
const RETRY_PAUSE_MS = 5000;
/** A loss that comes sooner after the last one belongs to it. Longer than each pause. */
const QUIET_MS = 120_000;

/**
 * Of the button that asks at once: `"asking"` while the server is asked, `"unanswered"` for some
 * seconds after it was not there. Only when `"ready"` it can be asked again.
 */
export type OfflineRetry = "ready" | "asking" | "unanswered";

/** Asks the server for something small. */
export type AskServer = () => Promise<unknown>;

interface Network {
  /** The browser says so, or {@link isCut}. */
  isOffline: Ref<boolean>;
  /** Requests have shown it: the word of the browser alone can be wrong. */
  isCut: Ref<boolean>;
  users: number;
  askers: Set<AskServer>;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** How many questions had no answer. */
  asked: number;
  lastAsked: number;
  /** The question on its way. */
  question: Promise<void> | undefined;
  /** Counts the requests and the questions in the order they are sent. */
  sent: number;
  /** The last one sent of those the server has answered. */
  answered: number;
  /** The last one sent before the loss: an answer to it was on its way already. */
  sentBeforeLoss: number;
  lostAt: number;
  /** When the page was loaded again the last time. */
  reloadedAt: number;
  /** How often something was missing again within {@link QUIET_MS} after that. */
  relapses: number;
  /** The server has answered, too soon after the last loss. */
  isHeld: boolean;
  /** Counts how often data from the device are to be asked for again; see {@link renew}. */
  renewals: Ref<number>;
  renewTimer: ReturnType<typeof setTimeout> | undefined;
  retry: Ref<OfflineRetry>;
  retryTimer: ReturnType<typeof setTimeout> | undefined;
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
    sent: 0,
    answered: 0,
    sentBeforeLoss: 0,
    lostAt: -Infinity,
    reloadedAt: -Infinity,
    relapses: 0,
    isHeld: false,
    renewals: shallowRef(0),
    renewTimer: undefined,
    retry: shallowRef("ready"),
    retryTimer: undefined,
  });

const isBrowser = () => typeof window !== "undefined";
const isOfflineByBrowser = () => navigator.onLine === false;
const isHidden = () => document.visibilityState === "hidden";
const pauseAfter = (times: number) => PAUSES_MS[Math.min(times, PAUSES_MS.length - 1)]!;

/** Nothing can be expected of the server now. Reactive; `false` in a server render. */
export const isOffline = (): boolean => isBrowser() && own().isOffline.value;
/** As {@link isOffline}, and requests have shown it. */
export const isCut = (): boolean => isBrowser() && own().isCut.value;
/** Counts up when data from the device are to be asked for again, although the page is online. */
export const renewals = (): number => own().renewals.value;
/** When the connection was lost the last time. */
export const lostAt = (): number => own().lostAt;

/**
 * Follows the network while started. `ask`: how to find out whether the server is there; the one
 * started last is taken, and the others only when that one has no answer. In a server render it does
 * nothing.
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
  stopRenewal(net);
  clearTimeout(net.retryTimer);
  net.retry.value = "ready";
  net.question = undefined;
  net.asked = 0;
  net.reloadedAt = -Infinity;
  net.relapses = 0;
  net.isHeld = false;
  net.isOffline.value = false;
  net.isCut.value = false;
}

const onOnline = () => back(own());
/** Is it so? A server on this device answers all the same. */
const onOffline = () => {
  const net = own();
  net.isOffline.value = true;
  net.sentBeforeLoss = net.sent;
  if (!isHidden()) void question(net);
};
const onVisible = () => {
  const net = own();
  if (isHidden()) rest(net);
  else if (net.isOffline.value) plan(net, net.lastAsked + PAUSES_MS[0]! - Date.now());
};

function rest(net: Network): void {
  clearTimeout(net.timer);
  net.timer = undefined;
}

/** It answers again, or may. `isWanted`: the user asks for it, and does not wait for a pause. */
function back(net: Network, isWanted = false): void {
  rest(net);
  net.question = undefined;
  if (net.isCut.value) {
    const pause = net.relapses > 0 && !isWanted ? pauseAfter(net.relapses) : 0;
    const left = net.reloadedAt + pause - Date.now();
    if (left > 0) {
      net.isHeld = true;
      plan(net, left);
      return;
    }
    net.reloadedAt = Date.now();
    stopRenewal(net);
  }
  net.isHeld = false;
  forgetOfflineMeta();
  retryValueHelpTexts();
  net.asked = 0;
  net.isOffline.value = false;
  net.isCut.value = false;
}

function plan(net: Network, ms?: number): void {
  if (net.timer !== undefined || net.question || isHidden()) return;
  if (net.askers.size === 0 && !net.isHeld) return;
  // The browser tells when it is back.
  if (ms === undefined && isOfflineByBrowser()) return;
  net.timer = setTimeout(
    () => {
      net.timer = undefined;
      if (net.askers.size > 0) void question(net);
      else back(net);
    },
    Math.max(0, ms ?? pauseAfter(net.asked)),
  );
}

/** Asks the server whether it is there. Settles once the page knows. */
function question(net: Network, limit = QUESTION_MS): Promise<void> {
  rest(net);
  const nth = ++net.sent;
  net.lastAsked = Date.now();
  net.asked++;
  const mine = isThere(net, limit).then((isAnswered) => {
    if (net.question !== mine) return;
    net.question = undefined;
    if (isAnswered) answered(net, nth);
    // Unless one that was sent after it has an answer.
    else if (net.answered < nth) cut(net);
  });
  return (net.question = mine);
}

async function isAnswer(ask: AskServer): Promise<boolean> {
  try {
    return deviceTimeOf(await ask()) === undefined;
  } catch (error) {
    return !isWithoutAnswer(error) && !isOfProxy(error);
  }
}

async function isThere({ askers }: Network, limit: number): Promise<boolean> {
  const [last, ...others] = [...askers].toReversed();
  if (!last) return false;
  // One server of several may be down for good, and the page is not offline for that.
  const anyAnswer = async () =>
    (await isAnswer(last)) ||
    Promise.any(others.map(async (ask) => (await isAnswer(ask)) || Promise.reject())).catch(
      () => false,
    );
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timeout = setTimeout(() => resolve(false), limit);
  });
  return Promise.race([anyAnswer(), late]).finally(() => clearTimeout(timeout));
}

/** Whether the user can ask {@link retryNow}. Reactive. */
export const offlineRetry = (): OfflineRetry => (isBrowser() ? own().retry.value : "ready");

/**
 * The user wants to know now whether the server is there. While it answers and data are from the device
 * all the same, those are asked for again. Does nothing for some seconds after the last time, so that
 * nobody can hammer the server; the pauses of the page itself stay as they are.
 */
export async function retryNow(): Promise<void> {
  if (!isBrowser()) return;
  const net = own();
  if (net.users === 0 || net.retry.value !== "ready") return;
  net.retry.value = "asking";
  if (!net.isOffline.value) reload(net);
  else if (net.askers.size === 0) back(net, true);
  else {
    const { asked } = net;
    await (net.question ?? question(net, DOUBT_MS));
    if (net.users === 0) return;
    // The answer came too soon after the last loss for the page, but not for the user.
    if (net.isHeld) back(net, true);
    else if (net.isOffline.value) {
      net.retry.value = "unanswered";
      // The pauses of the page do not grow with the questions of the user.
      net.asked = asked;
      rest(net);
      plan(net);
    }
  }
  net.retryTimer = setTimeout(() => (net.retry.value = "ready"), RETRY_PAUSE_MS);
}

/** Something is missing: soon after the last time, everything waits longer. */
function relapse(net: Network): void {
  net.relapses = Date.now() - net.reloadedAt < QUIET_MS ? net.relapses + 1 : 0;
}

function cut(net: Network): void {
  if (!net.isCut.value) {
    net.lostAt = Date.now();
    net.sentBeforeLoss = net.sent;
    relapse(net);
    net.asked = net.relapses;
  }
  net.isHeld = false;
  net.isOffline.value = true;
  net.isCut.value = true;
  plan(net);
}

/**
 * Learns from a request whether the server can be reached, and gives its answer as it is. A request
 * without one fails once it is known whether the page is offline. `isOther`: its answer may come from
 * somewhere else than the server, so that only a failure says something. `signal`: cancelled by it, the
 * request says nothing.
 */
export function learn<T>(
  request: Promise<T>,
  { isOther = false, signal }: { isOther?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  if (!isBrowser()) return request;
  const net = own();
  const nth = ++net.sent;
  return Promise.resolve(request).then(
    (answer) => {
      const time = deviceTimeOf(answer);
      if (typeof answer === "object" && answer !== null) {
        ages.set(answer, { at: time ?? Date.now(), isOld: time !== undefined, isOther });
      }
      if (time !== undefined) void doubt(net, nth).then(() => renew(net));
      else if (!isOther) answered(net, nth);
      return answer;
    },
    async (error: unknown) => {
      if (signal?.aborted) throw error;
      if (isUnsure(error)) await doubt(net, nth, error);
      else if (typeof statusOf(error) === "number" && !isOfProxy(error)) answered(net, nth);
      throw error;
    },
  );
}

function answered(net: Network, nth: number): void {
  net.answered = Math.max(net.answered, nth);
  if (net.isOffline.value && nth > net.sentBeforeLoss) back(net);
}

/** The server did not answer: only this one, or is it gone? `error`: what came in its place. */
async function doubt(net: Network, nth: number, error?: unknown): Promise<void> {
  // One that was sent later and has an answer says that it is there.
  while (net.users > 0 && !net.isCut.value && net.answered < nth) {
    if (net.askers.size === 0) {
      // There is a proxy, and nobody can say what it means.
      if (isOfProxy(error)) return;
      cut(net);
    } else await (net.question ?? question(net, DOUBT_MS));
  }
}

/**
 * An answer came from the device, and the server is there: it was back in between, or it cannot
 * answer this one. Asks for such data again after pauses that grow; an error waits for the user.
 */
function renew(net: Network): void {
  if (net.renewTimer !== undefined || net.users === 0 || net.isCut.value) return;
  relapse(net);
  const go = () => {
    net.renewTimer = undefined;
    // Back again, everything that is old is loaded anyway.
    if (net.isCut.value) return;
    if (isHidden()) {
      wait();
      return;
    }
    reload(net);
  };
  const wait = () => {
    net.renewTimer = setTimeout(go, pauseAfter(net.relapses));
  };
  wait();
}
/** Data from the device are asked for again. */
function reload(net: Network): void {
  stopRenewal(net);
  net.reloadedAt = Date.now();
  net.renewals.value++;
}
function stopRenewal(net: Network): void {
  clearTimeout(net.renewTimer);
  net.renewTimer = undefined;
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

/** As the time of {@link isSince}: only data from the device are old. */
export const DEVICE_ONLY = -Infinity;
/** Whether data of this age were read after `time`. */
export const isSince = (age: DataAge | undefined, time: number | undefined): boolean =>
  time !== undefined && age !== undefined && !age.isOld && age.at > time;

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
 * What `fetch` says in Chrome, Firefox and Safari, also when an answer breaks off. Not what Chrome says
 * of a module: that can be gone with a new version of the app. The last two are Safari's when a service
 * worker had no answer to give; Chrome says the same as without one.
 */
const FETCH_FAILED =
  /^(failed to fetch(?! dynamically)|fetch failed|networkerror when|load failed|network ?error$|the (network|internet) connection|error in (body|input) stream|fetchevent\.respondwith received an error|response served by service worker is an error)/i;

const WITHOUT_ANSWER = new Set(["TransportError", "AbortError", "TimeoutError"]);

/**
 * Whether nothing has answered a request: no server, and no proxy before it. By its marks, not by its
 * class: an app can have a client of its own. One that was cancelled counts as well, as the `fetch` of
 * an app may give up after some time: whoever has cancelled it asks its own signal first.
 */
export function isWithoutAnswer(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { name, status, message } = error as {
    name?: unknown;
    status?: unknown;
    message?: unknown;
  };
  if (typeof status === "number") return false;
  if (typeof name === "string" && WITHOUT_ANSWER.has(name)) return true;
  return error instanceof TypeError && FETCH_FAILED.test(String(message));
}

const statusOf = (error: unknown) => (error as { status?: unknown } | null | undefined)?.status;
/** A proxy says so while the server behind it is gone, so it is no sign that this one is there. */
const isOfProxy = (error: unknown): boolean => [502, 503, 504].includes(Number(statusOf(error)));
/**
 * Whether the server may be gone: nothing has answered, or a proxy that has nobody behind it. One that
 * says when to come again knows of a server.
 */
export const isUnsure = (error: unknown): boolean =>
  isWithoutAnswer(error) || (isOfProxy(error) && !isAskedToWait(error));

/**
 * Whether a request that {@link learn} has seen failed because the page has no connection. Not where
 * the server answers others: that is an error like any other. Where nobody can be asked, each request
 * without an answer counts.
 */
export const isByLoss = (error: unknown): boolean =>
  isWithoutAnswer(error)
    ? isCut() || !isBrowser() || own().askers.size === 0
    : isCut() && isOfProxy(error);

/**
 * `answer`, if the server gave it. One from the device is taken for none: a file would not say how
 * old its rows are.
 */
export function ofServer<T extends object>(answer: T): T {
  const isStored = deviceTimeOf(answer) !== undefined;
  // A page made of an answer has no mark of its own.
  if (!isStored && !ages.get(answer as object)?.isOld) return answer;
  throw noAnswer();
}
function noAnswer(cause?: unknown): Error {
  const error = new Error("[atscript-ui] The server did not answer.", { cause });
  error.name = "TransportError";
  return error;
}
/**
 * `error` of a request that nobody here has cancelled. An `AbortError` would tell an app that it was
 * the user.
 */
export const notCancelled = (error: unknown): unknown =>
  (error as { name?: unknown } | null | undefined)?.name === "AbortError" ? noAnswer(error) : error;

/** In place of data that were never loaded, while the server cannot be reached. */
export class OfflineError extends Error {
  override readonly name = "OfflineError";
}

/** `error` as a page shows it: in place of one {@link isByLoss}, that there is no connection. */
export const shownError = (
  error: Error,
  t: (id: string, params?: Record<string, unknown>) => string,
): Error =>
  isByLoss(error) ? new OfflineError(t("UI_OFFLINE_NOT_AVAILABLE"), { cause: error }) : error;
/** By its name: a page can have the code twice. */
export const isOfflineError = (error: unknown): boolean =>
  (error as { name?: unknown } | null | undefined)?.name === "OfflineError";
