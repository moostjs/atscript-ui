import { ref, type Ref } from "../reactivity";
import type { ReactiveTableState } from "./types";

/** Longer than this nobody waits for one answer, whatever the server says. */
const MAX_WAIT_MS = 10_000;
const FIRST_WAIT_MS = 1000;
const MAX_WAITS = 3;
/** A shorter wait is not told to the user: the words would only flicker. */
const TOLD_AFTER_MS = 2000;
/** Too Many Requests; and what a proxy or a server says of another one behind it. */
const WAITS = new Set([429, 502, 503, 504]);

/**
 * The reads of a table that wait when the server is asked too often: many groups or pages. It is one
 * for all of them, as the server counts them together: while one waits, no other is sent.
 */
export interface ServerWait {
  /**
   * `ask`, and again after an answer 429, or a 502, 503 or 504 that says when to come again. At
   * most three times; then its error is that of the last answer. An abort of `signal` ends the wait.
   * For reads alone: a write may have been done.
   */
  read: <T>(ask: () => Promise<T>, signal: AbortSignal) => Promise<T>;
  isWaiting: () => boolean;
  /**
   * For the user: it has taken two seconds since the server first refused, and none of those that wait
   * has an answer yet.
   */
  isBusy: Readonly<Ref<boolean>>;
  /** Is called after each wait. */
  onEnd: (listener: () => void) => void;
}

const waits = new WeakMap<ReactiveTableState, ServerWait>();

export function serverWaitOf(state: ReactiveTableState): ServerWait {
  let wait = waits.get(state);
  if (!wait) waits.set(state, (wait = createServerWait()));
  return wait;
}

function createServerWait(): ServerWait {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let until = 0;
  /** Those that are asked again, or for the first time, at its end. */
  const waiting = new Set<() => void>();
  const listeners: (() => void)[] = [];
  /** Waits since the server has last answered. */
  let count = 0;
  /** The last refusal, or the end of the wait for it. */
  let last = -Infinity;
  const isBusy = ref(false);
  let telling: ReturnType<typeof setTimeout> | undefined;
  /** How many reads have waited and are not over. */
  let held = 0;

  function calm(): void {
    clearTimeout(telling);
    telling = undefined;
    isBusy.value = false;
  }

  function end(): void {
    clearTimeout(timer);
    timer = undefined;
    until = 0;
    last = Date.now();
    const all = [...waiting];
    waiting.clear();
    for (const go of all) go();
    for (const listener of listeners) listener();
  }

  function wait(ms: number): void {
    const next = Date.now() + ms;
    if (timer !== undefined && next <= until) return;
    clearTimeout(timer);
    until = next;
    timer = setTimeout(end, ms);
  }

  const theEnd = (signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      const go = () => {
        signal.removeEventListener("abort", stop);
        resolve();
      };
      const stop = () => {
        waiting.delete(go);
        reject(signal.reason);
        // Nobody waits any more: what is asked for now need not either.
        if (waiting.size === 0) end();
      };
      waiting.add(go);
      signal.addEventListener("abort", stop, { once: true });
    });

  /** Whether an answer is waited for again. Those refused together wait together. */
  function isRefused(error: unknown, tries: number): boolean {
    const asked = waitOf(error);
    if (asked === undefined) return false;
    // It has refused all the last ones, too: each of many groups would wait anew.
    if (Date.now() - last > MAX_WAIT_MS) count = 0;
    last = Date.now();
    if (tries >= MAX_WAITS || (timer === undefined && count >= MAX_WAITS)) return false;
    if (timer === undefined) count++;
    telling ??= setTimeout(() => (isBusy.value = true), TOLD_AFTER_MS);
    wait(Math.min(MAX_WAIT_MS, asked ?? FIRST_WAIT_MS * 2 ** (count - 1)));
    return true;
  }

  return {
    async read(ask, signal) {
      let isHeld = false;
      try {
        for (let tries = 0; ; tries++) {
          // Without a wait it is sent in this tick, together with others.
          if (timer !== undefined) {
            if (!isHeld) held++;
            isHeld = true;
            await theEnd(signal);
          }
          try {
            const answer = await ask();
            count = 0;
            // One that was sent before the refusal says nothing about it.
            if (timer === undefined) calm();
            return answer;
          } catch (error) {
            if (signal.aborted || !isRefused(error, tries)) throw error;
          }
        }
      } finally {
        if (isHeld && --held === 0) calm();
      }
    },
    isWaiting: () => timer !== undefined,
    isBusy,
    onEnd: (listener) => void listeners.push(listener),
  };
}

/** Whether an answer means to come again later. */
export const isAskedToWait = (error: unknown): boolean => waitOf(error) !== undefined;

/**
 * How long the server wants to be left alone, in milliseconds: `null` for a 429 that does not say,
 * `undefined` for any other error. Atscript DB names the seconds of its `Retry-After` in an entry of
 * the error (`params.retryAfter`, code `STORE_THROTTLED`).
 */
function waitOf(error: unknown): number | null | undefined {
  const { status, errors } = (error ?? {}) as { status?: unknown; errors?: unknown };
  if (typeof status !== "number" || !WAITS.has(status)) return undefined;
  const entries: { params?: { retryAfter?: unknown } }[] = Array.isArray(errors) ? errors : [];
  const seconds = entries
    .map((entry) => Number(entry?.params?.retryAfter ?? NaN))
    .find((value) => value >= 0);
  if (seconds !== undefined) return seconds * 1000;
  return status === 429 ? null : undefined;
}
