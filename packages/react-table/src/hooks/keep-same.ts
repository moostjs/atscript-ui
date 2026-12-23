import { deepEqual } from "@atscript/ui";
import { arraysEqual } from "@atscript/ui-table";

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
  return (next) => {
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
      return before && sameItem(before, item, deep) ? before : item;
    });
    if (!arraysEqual(kept, last)) last = kept;
    return last;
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
