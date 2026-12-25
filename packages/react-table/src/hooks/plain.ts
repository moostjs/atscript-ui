import { useMemo, useState } from "react";
import { keep, sameParts, saysSame } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import {
  computed,
  isRef,
  plainOf,
  shallowReactive,
  toRaw,
  type ComputedRef,
  type Ref,
} from "@atscript/ui-core/reactivity";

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

/** `more`, getters too, with the properties of `source` that `names` has: each reads `source` when it is read. */
export function pick<T extends object, K extends PropertyKey, M extends object>(
  source: T,
  names: Readonly<Record<K, true>>,
  more: M,
): Pick<T, K & keyof T> & M {
  const target = Object.defineProperties({} as M, Object.getOwnPropertyDescriptors(more));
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
 * functions that tell something of these values. They are others at each change: React and its
 * compiler take a function that is the same one to say the same.
 *
 * `asked`: those that read more than the values say, such as the link of an action, of its first
 * argument alone. The component renders again when one of the answers it got is another. Nothing
 * else is asked: a function of the app behind it is called when the component calls it.
 */
export function useView<U extends object>(
  unit: U,
  readers?: readonly (keyof U)[],
  asked?: readonly (keyof U)[],
): UnitView<U> {
  const [names] = useState({ readers, asked });
  return useTracked(useMemo(() => createView(unit, names), [unit, names]));
}

type Fn = (...args: unknown[]) => unknown;

function createView<U extends object>(
  unit: U,
  { readers = [], asked = [] }: Record<"readers" | "asked", readonly (keyof U)[] | undefined>,
): ComputedRef<UnitView<U>> {
  const set = (values: PlainModels<U>) => setModels(unit, values);
  const values = computed((before: Plain<U> | undefined) =>
    keep(before, { ...plainView(unit) }, sameParts),
  );
  const show = () => {
    const follow = asked.map((name) => [name, createAsked(unit[name] as Fn)] as const);
    const functions = [
      ...readers.map((name) => [name, (...args: unknown[]) => (unit[name] as Fn)(...args)]),
      ...follow.map(([name, { ask }]) => [name, ask]),
    ];
    return {
      values: values.value,
      view: { ...values.value, ...Object.fromEntries(functions), set } as UnitView<U>,
      isOutdated: () => follow.some(([, { isOutdated }]) => isOutdated()),
    };
  };
  const shown = computed((before: ReturnType<typeof show> | undefined) => {
    if (before?.values === values.value && !before.isOutdated()) return before;
    const next = show();
    // Nobody has asked yet: from here on this one hears of the answers.
    next.isOutdated();
    return next;
  });
  return computed(() => shown.value.view);
}

type Answer = { value: unknown } | { error: unknown };

/** `read`, and whether it says something else by now for what it was asked. */
function createAsked(read: Fn) {
  const answers = shallowReactive(new Map<unknown, { said: Answer; now: ComputedRef<Answer> }>());
  return {
    ask: (of: unknown, ...more: unknown[]): unknown => {
      if (more.some((one) => one !== undefined)) return read(of, ...more);
      // Asked again it is read again, and only what it read then makes it read once more.
      const now = computed(() => answerOf(read, of));
      const said = now.value;
      // `{ ...action }` is another object at each render: the last one stands for those before.
      if (!answers.has(of)) {
        for (const one of toRaw(answers).keys()) if (saysSame(one, of)) answers.delete(one);
      }
      answers.set(of, { said, now });
      if ("error" in said) throw said.error;
      return said.value;
    },
    isOutdated: () => [...answers.values()].some(({ said, now }) => !isSame(said, now.value)),
  };
}

/** A throw is an answer too: it is for who asks, not for who follows. */
function answerOf(read: Fn, of: unknown): Answer {
  try {
    return { value: read(of) };
  } catch (error) {
    return { error };
  }
}

const isSame = (a: Answer, b: Answer) =>
  "value" in a ? "value" in b && Object.is(a.value, b.value) : "error" in b;
