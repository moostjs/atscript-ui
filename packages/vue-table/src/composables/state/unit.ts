import { watch, type WatchOptions, type WatchSource } from "vue";
import type { Unit } from "@atscript/ui-core/reactivity";

/**
 * A `watch` that can start later, stop, and start again: `start()` handles what changed since
 * the creation or the last stop, then watches. Several sources are compared one by one.
 */
export function createWatcher<const T extends readonly unknown[]>(
  sources: { [K in keyof T]: WatchSource<T[K]> },
  handler: (next: T, prev: T) => void,
  options?: Pick<WatchOptions, "flush">,
): Unit;
export function createWatcher<T>(
  source: WatchSource<T>,
  handler: (next: T, prev: T) => void,
  options?: Pick<WatchOptions, "flush">,
): Unit;
export function createWatcher(
  source: WatchSource<unknown> | WatchSource<unknown>[],
  handler: (next: never, prev: never) => void,
  options?: Pick<WatchOptions, "flush">,
): Unit {
  let seen: unknown = Array.isArray(source) ? source.map(read) : read(source);
  return {
    start() {
      let starting = true;
      return watch(
        source,
        (next: unknown) => {
          const prev = seen;
          const handle = !starting || !unchanged(source, next, prev);
          starting = false;
          seen = next;
          if (handle) handler(next as never, prev as never);
        },
        { ...options, immediate: true },
      );
    },
  };
}

function read(source: WatchSource<unknown>): unknown {
  return typeof source === "function" ? source() : source.value;
}

function unchanged(source: unknown, next: unknown, prev: unknown): boolean {
  if (!Array.isArray(source)) return Object.is(next, prev);
  return (next as unknown[]).every((value, i) => Object.is(value, (prev as unknown[])[i]));
}

/** Starts the units in order; the returned stop stops them all. */
export function startUnits(units: readonly Unit[]): () => void {
  const stops = units.map((unit) => unit.start());
  return () => {
    for (const stop of stops) stop();
  };
}
