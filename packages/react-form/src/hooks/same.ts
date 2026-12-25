import { useLayoutEffect, useState } from "react";
import type { FormFieldDef } from "@atscript/ui";
import { computed } from "@atscript/ui-core/reactivity";

// An object written in a component is a new one at every render, also when it says what the last
// one said. A component that passes such an object and reads what comes of it would render again
// for each of its own renders. So one that says the same is the same one: where it goes in
// (`useSame`), and where a result comes out (`sameParts`, in `useTracked`).
//
// That takes values that are replaced, never edited in place. The data of a form is edited, so it
// comes out as copies alone (`plainOf`). And an app may edit its object before it copies it:
// `columns.push(price); setColumns([...columns])`. Then the copy says what the last one says by now,
// not what it said, so we remember that of what an app passes in (`remember`).
//
// A function says the same as itself alone. One that comes with a kept value may read more than that
// value says: this has to be compared too (`says` of `useView`), or the function is another one.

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

/**
 * `next`, or `before` when that says the same: for a computed, which gets what it said before.
 *
 * @internal
 */
export const keep = <T>(before: T | undefined, next: T, same: Compare = saysSame): T =>
  before !== undefined && same(before, next) && !isEdited(before) ? before : next;

/** What was in the lists and objects of a value of the app when it came in. */
const cameWith = new WeakMap<object, Map<object, object>>();
/** So many of them, those further inside last: an app may pass in all it has (`formContext`). */
const MAX_REMEMBERED = 1000;

/**
 * For a value of the app that is kept: {@link isEdited} finds out when the app edits it.
 *
 * @internal
 */
export function remember<T>(value: T): T {
  if (!isData(value) || cameWith.has(value)) return value;
  const inside = new Map<object, object>();
  cameWith.set(value, inside);
  // A `Set` goes on with what is added on the way.
  const open = new Set<unknown>([value]);
  for (const one of open) {
    if (!isData(one)) continue;
    if (inside.size === MAX_REMEMBERED) break;
    const data = dataOf(one);
    inside.set(one, data);
    for (const part of Object.values(data)) if (typeof part === "object") open.add(part);
  }
  return value;
}

/** Whether something in `value` is not what it was when the app passed it in. */
export function isEdited(value: unknown): boolean {
  for (const [one, before] of cameWith.get(value as object) ?? []) {
    if (!sameEntries(before, dataOf(one), Object.is)) return true;
  }
  return false;
}

/** What is in it, as another object. Without getters: the app may not expect one to be read now. */
function dataOf(value: object): object {
  if (Array.isArray(value)) return [...value];
  const own = Object.entries(Object.getOwnPropertyDescriptors(value));
  return Object.fromEntries(
    own.flatMap(([key, part]) => (part.enumerable && "value" in part ? [[key, part.value]] : [])),
  );
}

/**
 * Another object of the same content, for one that has to stay as it is whatever the app does.
 *
 * @internal
 */
export function copyOf<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyOf) as T;
  if (!isPlain(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, copyOf(part)])) as T;
}

const isData = (value: unknown): value is object => Array.isArray(value) || isPlain(value);

/**
 * `source` with each property read by itself: one that is the same as before changes nothing for
 * who reads it.
 *
 * @internal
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
 *
 * @internal
 */
export const useSame = <T>(value: T): T => useKept(value, remember);

/** {@link useSame} for the definition of a field, which no app edits. */
export const useSameField = <T extends FormFieldDef>(field: T): T => useKept(field);

function useKept<T>(value: T, onShown?: (value: T) => void): T {
  const [last] = useState(() => createLast(value));
  const kept = last.or(value);
  useLayoutEffect(() => {
    last.set(kept);
    onShown?.(kept);
  });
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
