import { useLayoutEffect, useState } from "react";
import { computed } from "@atscript/ui-core/reactivity";

// An object written in a component is a new one at every render, also when it says what the last
// one said. A component that passes such an object and reads what comes of it would render again
// for each of its own renders. So one that says the same is the same one: where it goes in
// (`useSame`), and where a result comes out (`sameParts`, in `useTracked`).
//
// That takes values that are replaced, never edited in place: an object that was edited is still the
// same one. The data of a form is, so it comes out as copies alone (`plainOf`).

type Compare = (a: unknown, b: unknown) => boolean;

/** Whether both are the same value, or lists or plain objects of the same ones. */
export const sameParts: Compare = (a, b) => Object.is(a, b) || sameEntries(a, b, Object.is);

/**
 * Whether they say the same, at any depth. For settings, never for rows and other objects an app
 * may tell by identity (`row === chosen`). A function says the same as itself alone: what it closes
 * over may be another.
 */
export function saysSame(a: unknown, b: unknown, depth = MAX_DEPTH): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime());
  return depth > 0 && sameEntries(a, b, (x, y) => saysSame(x, y, depth - 1));
}
/** An object that holds itself ends here. */
const MAX_DEPTH = 8;

function sameEntries(a: unknown, b: unknown, same: Compare): boolean {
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
function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || "$$typeof" in value) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** `next`, or `before` when that says the same: for a computed, which gets what it said before. */
export const keep = <T>(before: T | undefined, next: T, same: Compare = saysSame): T =>
  before !== undefined && same(before, next) ? before : next;

/**
 * `source` with each property read by itself: one that is the same as before changes nothing for
 * who reads it.
 */
export function keptParts<T extends object>(source: T, same?: Compare): T {
  const view = {} as T;
  for (const key of Object.keys(source) as (keyof T)[]) {
    const part = computed<T[typeof key]>((before) => keep(before, source[key], same));
    Object.defineProperty(view, key, { enumerable: true, get: () => part.value });
  }
  return view;
}

/**
 * `value`, or that of the last render on the page while it says the same ({@link saysSame}):
 * `columns={[…]}` is another array at every render.
 */
export function useSame<T>(value: T): T {
  const [last] = useState(() => createLast(value));
  const kept = last.or(value);
  useLayoutEffect(() => last.set(kept));
  return kept;
}

function createLast<T>(value: T) {
  let last = value;
  return {
    or: (next: T) => keep(last, next),
    set(next: T) {
      last = next;
    },
  };
}

/** The place of the first difference between two values: `.rows[0].open`. */
export function differenceOf(a: unknown, b: unknown, depth = MAX_DEPTH): string {
  const isList = Array.isArray(a) && Array.isArray(b);
  if (depth === 0 || (!isList && !(isPlain(a) && isPlain(b)))) return "";
  const one = a as Record<string, unknown>;
  const other = b as Record<string, unknown>;
  const key = Object.keys(other).find((name) => !saysSame(one[name], other[name]));
  if (key === undefined) return "";
  return (isList ? `[${key}]` : `.${key}`) + differenceOf(one[key], other[key], depth - 1);
}
