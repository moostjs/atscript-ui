import { shallowRef, type Ref } from "../reactivity";

/** Code that only some tables need, loaded once for all of them. */
export interface LazyParts<T> {
  /** `undefined` until it is there. Reactive. */
  readonly parts: Readonly<Ref<T | undefined>>;
  /**
   * Loads it in a browser, unless it is there or on its way. A failure is told to this caller; the
   * next one that asks tries again, after half a minute at the earliest.
   */
  ask: (onNotLoaded: (error: Error) => void) => void;
}

const RETRY_MS = 30_000;

export function createLazyParts<T>(load: () => Promise<T>): LazyParts<T> {
  const parts = shallowRef<T>();
  /** `performance.now()` before which nothing is asked. */
  let waitUntil = 0;
  return {
    parts,
    ask(onNotLoaded) {
      if (parts.value || typeof window === "undefined" || performance.now() < waitUntil) return;
      waitUntil = Infinity;
      load().then(
        (loaded) => {
          parts.value = loaded;
        },
        (error: unknown) => {
          waitUntil = performance.now() + RETRY_MS;
          onNotLoaded(error instanceof Error ? error : new Error(String(error)));
        },
      );
    },
  };
}
