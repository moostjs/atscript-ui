import { deepEqual } from "@atscript/ui";

/**
 * For a list made anew at each change: an item that says the same as before is the same object
 * again, and so is a list of the same items. A memoized component then skips what did not change.
 * `deep`: the properties compared by content, the others are by identity.
 */
export function createKeepSame<T extends object>(
  keyOf: (item: T) => unknown,
  deep: readonly (keyof T)[] = [],
): (next: T[]) => T[] {
  let last: T[] = [];
  let byKey = new Map<unknown, T>();
  return (next) => {
    const kept = next.map((item) => {
      const before = byKey.get(keyOf(item));
      return before && sameItem(before, item, deep) ? before : item;
    });
    if (kept.length === last.length && kept.every((item, i) => item === last[i])) return last;
    last = kept;
    byKey = new Map(kept.map((item) => [keyOf(item), item]));
    return kept;
  };
}

function sameItem<T extends object>(a: T, b: T, deep: readonly (keyof T)[]): boolean {
  const keys = Object.keys(b) as (keyof T)[];
  return (
    keys.length === Object.keys(a).length &&
    keys.every(
      (key) => Object.is(a[key], b[key]) || (deep.includes(key) && deepEqual(a[key], b[key])),
    )
  );
}
