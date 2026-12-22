import { computed, isProxy, toRaw, type ComputedRef } from "./reactivity";

const copies = new WeakMap<object, ComputedRef<unknown>>();

/**
 * Reactive data as plain data, for code that compares by identity: what changed inside `value`
 * is a new object, and so is everything around it; the rest is the same object as before. Read
 * it in a computed or a watch to follow the data. Data that is not reactive is returned as it is.
 */
export function plainOf<T>(value: T): T {
  if (!isProxy(value)) return value;
  const raw = toRaw(value) as object;
  let copy = copies.get(raw);
  if (!copy) copies.set(raw, (copy = computed(() => copyOf(value as object, raw))));
  return copy.value as T;
}

function copyOf(value: object, raw: object): unknown {
  if (Array.isArray(value)) return value.map(plainOf);
  const proto = Object.getPrototypeOf(raw) as unknown;
  // A `Map`, a class of the app: nothing a form or a table holds.
  if (proto !== Object.prototype && proto !== null) return raw;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainOf(item)]));
}
