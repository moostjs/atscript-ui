import { useState } from "react";

const EMPTY = {};

/**
 * The same object for as long as `map` has the same values: an app that writes `cells={{ … }}`
 * with functions from outside its component does not render every row with it.
 */
export function useStableMap<T extends object>(map: T | undefined): T {
  const next = map ?? (EMPTY as T);
  const [held, setHeld] = useState(next);
  if (held === next || sameValues(held, next)) return held;
  setHeld(next);
  return next;
}

function sameValues<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(b) as (keyof T)[];
  return keys.length === Object.keys(a).length && keys.every((key) => Object.is(a[key], b[key]));
}
