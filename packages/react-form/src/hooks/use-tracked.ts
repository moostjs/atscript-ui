import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  computed,
  isRef,
  shallowReactive,
  watch,
  type Unit,
  type WatchSource,
} from "@atscript/ui-core/reactivity";

/**
 * What reactive state of the core says now. The component renders again when that changes, and
 * only then.
 *
 * `source` is a ref of the core, or a function that reads the state: `useTracked(() => a.value +
 * b.value)`. Reactive state read while rendering, outside this hook, is not followed: the
 * component keeps showing what it was.
 *
 * Return a value or a new object, never a reactive array or object of the core itself: changed in
 * place, it is still the same one, so nothing renders. `plainOf` of `@atscript/ui-core/reactivity`
 * makes a copy.
 */
export function useTracked<T>(source: WatchSource<T>): T {
  const { get, subscribe } = useMemo(() => tracked(source), [source]);
  return useSyncExternalStore(subscribe, get, get);
}

function tracked<T>(source: WatchSource<T>) {
  const value = isRef(source) ? source : computed(source);
  return {
    get: () => value.value,
    // `sync`: React has to hear of a change inside the event that made it. Told later, it has
    // already put the old text back into a controlled input, and the caret jumps to the end.
    subscribe: (changed: () => void) => watch(value, () => changed(), { flush: "sync" }),
  };
}

/**
 * A unit of the core that lives as long as the component. `create` must neither subscribe nor
 * write, as no `createX` of the core does: React may call it and drop the result. The unit is
 * started in a layout effect and stopped by its cleanup (an unmount, a hidden `<Activity>`), and
 * is started again when the component comes back.
 *
 * Another `key` (compared with `Object.is`) makes a new unit in place of the old one.
 */
export function useUnit<U extends Unit>(create: () => U, key?: unknown): U {
  const [held, setHeld] = useState(() => ({ key, unit: create() }));
  let { unit } = held;
  if (!Object.is(held.key, key)) {
    unit = create();
    setHeld({ key, unit });
  }
  useLayoutEffect(() => unit.start(), [unit]);
  return unit;
}

/**
 * Starts `unit` before everything that follows in the tree. React runs the effects of children
 * before those of their parent, so a component whose unit has to start before those of its
 * children renders this as its first child, instead of {@link useUnit}.
 */
export function Start({ unit }: { unit: Unit }): null {
  useLayoutEffect(() => unit.start(), [unit]);
  return null;
}

/**
 * The props of the last render as a reactive object, for the getters a unit of the core takes. A
 * unit sees new props after the render that brought them, never while it runs. Call it before
 * the {@link useUnit} that reads it.
 */
export function useLive<T extends object>(props: T): T {
  const [live] = useState(() => createLive(props));
  useLayoutEffect(() => live.set(props));
  return live.props;
}

/** What {@link useLive} keeps. `fixed` is part of the object and never replaced. */
export function createLive<T extends object, F extends object = object>(
  initial: T,
  fixed?: (props: T) => F,
): { props: T & F; set: (next: T) => void } {
  const props = shallowReactive({ ...initial }) as T;
  const own = fixed?.(props);
  if (own) Object.assign(props, own);
  return {
    props: props as T & F,
    set(next) {
      for (const key of Object.keys(props) as (keyof T)[]) {
        if (!(key in next) && !(own && key in own)) delete props[key];
      }
      Object.assign(props, next, own);
    },
  };
}
