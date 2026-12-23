import { useMemo, useState } from "react";
import { keep, sameParts } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import { computed, isRef, plainOf, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";

/** An object of the core with what its refs hold in their place. */
export type Plain<T> = {
  readonly [K in keyof T as K extends "start" ? never : K]: T[K] extends Ref<infer V, any>
    ? V
    : T[K];
};

/** The names of the refs in `T` that may be written. */
type ModelNames<T> = {
  [K in keyof T]: T[K] extends ComputedRef ? never : T[K] extends Ref<any, any> ? K : never;
}[keyof T];

/** What an object of the core lets be written, as plain values. */
export type PlainModels<T> = {
  -readonly [K in ModelNames<T>]?: (T[K] extends Ref<infer V, any> ? V : never) | undefined;
};

const views = new WeakMap<object, object>();

/**
 * `source` with getters for its refs: reads what is so now, and is followed like the refs. A list or
 * an object of the same parts as before is no change.
 */
export function plainView<T extends object>(source: T): Plain<T> {
  let view = views.get(source);
  if (!view) {
    view = {};
    for (const [key, { value }] of Object.entries(Object.getOwnPropertyDescriptors(source))) {
      if (key === "start") continue;
      if (value !== undefined && !isRef(value)) {
        Object.defineProperty(view, key, { enumerable: true, value });
        continue;
      }
      // A ref, or a getter that reads some.
      const read = () => (isRef(value) ? plainOf(value.value) : source[key as keyof T]);
      const part = computed((before) => keep(before, read(), sameParts));
      Object.defineProperty(view, key, { enumerable: true, get: () => part.value });
    }
    views.set(source, view);
  }
  return view as Plain<T>;
}

/** `more` with the properties of `source` that `names` has: each reads `source` when it is read. */
export function pick<T extends object, K extends PropertyKey, M extends object>(
  source: T,
  names: Readonly<Record<K, true>>,
  more: M,
): Pick<T, K & keyof T> & M {
  const target = { ...more };
  for (const name of Object.keys(names)) {
    Object.defineProperty(target, name, {
      enumerable: true,
      get: () => (source as Record<string, unknown>)[name],
    });
  }
  return target as Pick<T, K & keyof T> & M;
}

/** Writes refs of an object of the core; `undefined` leaves one as it is. */
export function setModels<T extends object>(target: T, values: PlainModels<T>): void {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    ((target as Record<string, unknown>)[key] as Ref<unknown>).value = value;
  }
}

/** A unit of the core as a component uses it: plain values, its functions, and `set`. */
export type UnitView<U> = Plain<U> & {
  /** Writes one or more of the values. */
  readonly set: (values: PlainModels<U>) => void;
};

/**
 * What `unit` says now; the component renders again when one of its values changes. `readers`: its
 * functions that tell something while rendering. They are others at each change: React and its
 * compiler take a function that is the same one to say the same. `says`: what they tell that its
 * values do not, such as the link for a row; another answer is a change too. The same function at
 * each render.
 */
export function useView<U extends object>(
  unit: U,
  readers?: readonly (keyof U)[],
  says?: (unit: U) => unknown,
): UnitView<U> {
  const [names] = useState(readers);
  const view = useMemo(() => {
    const set = (values: PlainModels<U>) => setModels(unit, values);
    const said = computed((before) => keep(before, says?.(unit), sameParts));
    return computed(() => ({
      ...plainView(unit),
      ...othersWhen(said.value, unit, names),
      set,
    }));
  }, [unit, names, says]);
  return useTracked(view) as UnitView<U>;
}

/** The functions `names` of `unit`, new at each call: for another `_reason`. */
function othersWhen(_reason: unknown, unit: object, names: readonly PropertyKey[] = []) {
  const source = unit as Record<PropertyKey, (...args: unknown[]) => unknown>;
  return Object.fromEntries(
    names.map((name) => [name, (...args: unknown[]) => source[name]!(...args)]),
  );
}
