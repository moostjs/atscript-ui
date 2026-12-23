import {
  computed,
  shallowReactive,
  watch,
  type WatchOptions,
  type WatchSource,
  type Unit,
} from "./reactivity";

/** See {@link createWatcher}. */
export interface Watcher extends Unit {
  /** Takes what the source says now as handled. */
  settle: () => void;
}

/**
 * A `watch` that can start later, stop, and start again: `start()` handles what changed since
 * the creation or the last stop, then watches. Several sources are compared one by one.
 *
 * In a server render `start()` does nothing, as a `watch` there: no computed is cached past a
 * change, so one that builds a new object each time would look changed since the creation.
 */
export function createWatcher<const T extends readonly unknown[]>(
  sources: { [K in keyof T]: WatchSource<T[K]> },
  handler: (next: T, prev: T) => void,
  options?: Pick<WatchOptions, "flush">,
): Watcher;
export function createWatcher<T>(
  source: WatchSource<T>,
  handler: (next: T, prev: T) => void,
  options?: Pick<WatchOptions, "flush">,
): Watcher;
export function createWatcher(
  source: WatchSource<unknown> | WatchSource<unknown>[],
  handler: (next: never, prev: never) => void,
  options?: Pick<WatchOptions, "flush">,
): Watcher {
  const now = () => (Array.isArray(source) ? source.map(read) : read(source));
  let seen: unknown = now();
  return {
    settle() {
      seen = now();
    },
    start() {
      if (!setsWatchers()) return () => {};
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

/** Whether a `watch` set here watches: in a server render Vue sets none and reads no source. */
function setsWatchers(): boolean {
  let reads = false;
  watch(
    () => {
      reads = true;
    },
    () => {},
  )();
  return reads;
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

/** What `read` lists, in one reactive array; while started, it follows. */
export function createList<T>(read: () => readonly T[]): Unit & { items: T[] } {
  const list = computed(read);
  const items = shallowReactive([...list.value]);
  // `sync`: a render sees the new items with the first of what changed.
  const watcher = createWatcher(list, (next) => items.splice(0, items.length, ...next), {
    flush: "sync",
  });
  return { items, start: () => watcher.start() };
}
