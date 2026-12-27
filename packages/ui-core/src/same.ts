type Compare = (a: unknown, b: unknown) => boolean;

/**
 * Whether both are the same value, or lists or plain objects of the same ones.
 *
 * @internal
 */
export const sameParts: Compare = (a, b) => Object.is(a, b) || sameEntries(a, b, Object.is);

/**
 * Whether they say the same, at any depth. For settings, never for rows and other objects an app
 * may tell by identity (`row === chosen`). A function says the same as itself alone: what it closes
 * over may be another.
 *
 * @internal
 */
export function saysSame(a: unknown, b: unknown, depth = MAX_DEPTH): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime());
  return depth > 0 && sameEntries(a, b, (x, y) => saysSame(x, y, depth - 1));
}
/** An object that holds itself ends here. */
const MAX_DEPTH = 8;

/** Whether both are lists or plain objects whose parts are the same by `same`. */
export function sameEntries(a: unknown, b: unknown, same: Compare): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => same(item, b[i]));
  }
  if (!isPlain(a) || !isPlain(b)) return false;
  const keys = Object.keys(b);
  return (
    keys.length === Object.keys(a).length &&
    keys.every((key) => Object.hasOwn(a, key) && same(a[key], b[key]))
  );
}

/** No element of React either: it leads to all of its component. */
export function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || "$$typeof" in value) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export interface KeepOptions<T> {
  /** How properties are compared that are made anew each time; the others are by identity. */
  same?: { [K in keyof T]?: (before: T[K], next: T[K]) => boolean };
  /** What becomes of an item that says something else than before. */
  onNew?: (item: T) => T;
  /** `before` stays in the place of `next`. */
  onKept?: (before: T, next: T) => void;
}

/**
 * For a list made anew at each change: an item that says the same as before is the same object
 * again, and so is a list of the same items. A memoized component then skips what did not change.
 */
export function createKeepSame<T extends object>(
  keyOf: (item: T) => unknown,
  options?: KeepOptions<T>,
): (next: T[]) => T[] {
  let last: T[] = [];
  return (next) => (last = keepItems(last, next, keyOf, options));
}

/** {@link createKeepSame} for one list, `last` being what it gave before. */
export function keepItems<T extends object>(
  last: T[],
  next: T[],
  keyOf: (item: T) => unknown,
  { same = {}, onNew = (item) => item, onKept }: KeepOptions<T> = {},
): T[] {
  let byKey: Map<unknown, T> | undefined;
  // Most items are where they were.
  function beforeOf(item: T, i: number): T | undefined {
    const key = keyOf(item);
    const there = last[i];
    if (there && keyOf(there) === key) return there;
    byKey ??= new Map(last.map((one) => [keyOf(one), one]));
    return byKey.get(key);
  }
  const kept = next.map((item, i) => {
    const before = beforeOf(item, i);
    if (before === item) return item;
    if (!before || !sameItem(before, item, same)) return onNew(item);
    onKept?.(before, item);
    return before;
  });
  return sameParts(kept, last) ? last : kept;
}

function sameItem<T extends object>(
  a: T,
  b: T,
  same: NonNullable<KeepOptions<T>["same"]>,
): boolean {
  const keys = Object.keys(b) as (keyof T)[];
  return (
    keys.length === Object.keys(a).length &&
    keys.every((key) => Object.is(a[key], b[key]) || !!same[key]?.(a[key], b[key]))
  );
}
