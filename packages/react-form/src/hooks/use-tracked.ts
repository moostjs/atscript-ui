import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  computed,
  isRef,
  ref,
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
 * place, it is still the same one, so nothing renders. `plainOf` of `@atscript/react-form/reactivity`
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
    subscribe: (changed: () => void) =>
      watch(value, () => void (untold ? untold.add(changed) : changed()), { flush: "sync" }),
  };
}

/**
 * `true` while the component takes over the HTML of a server: it has to say then what it said
 * there. State that other components share may have moved on, as a `<Suspense>` boundary hydrates
 * later than what is around it; this tells to show what was so at first. The component renders
 * again at once with `false`.
 */
export const useHydrating = (): boolean => useSyncExternalStore(neverChanges, no, yes);
const neverChanges = () => () => {};
const no = () => false;
const yes = () => true;

let untold: Set<() => void> | undefined;

/**
 * Writes state in a layout effect that the components on the page show already: they had it from
 * the render itself. React compares what a component shows with the state only after its layout
 * effects, and would render each of them again. So it hears of the change a moment later, before
 * the browser paints, and renders those that show something else.
 */
export function writeShown(write: () => void): void {
  const told = (untold = new Set());
  try {
    write();
  } finally {
    untold = undefined;
    queueMicrotask(() => {
      for (const changed of told) changed();
    });
  }
}

/**
 * A unit of the core that lives as long as the component. `create` gets `props` as a reactive
 * object, for the getters a unit takes: it has those of this render at first, then those of the
 * last one, never new ones while the unit runs.
 *
 * ```tsx
 * const section = useUnit((live) => createSection(live, sections), { path, level }, [sections]);
 * ```
 *
 * `create` must neither subscribe nor write, as no `createX` of the core does: React may call it
 * and drop the result. The unit is started in a layout effect and stopped by its cleanup (an
 * unmount, a hidden `<Activity>`), and is started again when the component comes back.
 *
 * `deps`: what else `create` uses. When one is another (`Object.is`), a new unit replaces the old,
 * which `create` gets as `before`.
 */
export function useUnit<U extends Unit, P extends object = object>(
  create: (live: P, before?: U) => U,
  props?: P,
  deps?: readonly unknown[],
): U {
  return useUnitOf(createLive, create, props ?? (NO_PROPS as P), deps);
}

const NO_PROPS = {};
const NO_DEPS: readonly unknown[] = [];

interface Held<U, P> {
  deps: readonly unknown[];
  unit: U;
  /** Each unit has its own: the one that is replaced never sees what its successor is made of. */
  set: (props: P) => void;
}

/** {@link useUnit}, with the reactive object `makeLive` makes. */
export function useUnitOf<U extends Unit, P extends object, L>(
  makeLive: (props: P) => { props: L; set: (props: P) => void },
  create: (live: L, before?: U) => U,
  props: P,
  deps = NO_DEPS,
): U {
  function make(before?: U): Held<U, P> {
    const live = makeLive(props);
    return { deps, unit: create(live.props, before), set: live.set };
  }
  const [held, setHeld] = useState(() => make());
  let current = held;
  if (!sameDeps(held.deps, deps)) {
    current = make(held.unit);
    setHeld(current);
  }
  const { unit, set } = current;
  useLayoutEffect(() => set(props));
  useLayoutEffect(() => unit.start(), [unit]);
  return unit;
}

const sameDeps = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((dep, index) => Object.is(dep, b[index]));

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
 * The props of the last render as a reactive object, for state of the core that is made once and
 * handed to others (a provider). For a unit of the component itself {@link useUnit} does it.
 */
export function useLive<T extends object>(props: T): T {
  const [live] = useState(() => createLive(props));
  useLayoutEffect(() => live.set(props));
  return live.props;
}

/**
 * {@link useLive} for a provider: what is rendered below it in the same render has the new props
 * already. The object is another one when a prop is another. Each reads the props it was made for,
 * and the live ones once they are on the page, so one made for a render React dropped changes
 * nothing, and what was made with an older object goes on with it.
 */
export function useHandedDown<T extends object>(props: T): T {
  const [page] = useState(() => onThePage(props));
  const [held, setHeld] = useState(() => page.handDown(props, 0));
  let current = held;
  if (!sameProps(held.props, props)) {
    current = page.handDown(props, held.version + 1);
    setHeld(current);
  }
  useLayoutEffect(() => page.show(props, current.version));
  return current.view;
}

/** The props of the last render on the page, for {@link useHandedDown}. */
function onThePage<T extends object>(initial: T) {
  const live = createLive(initial);
  const shown = ref(0);
  return {
    show(props: T, version: number) {
      live.set(props);
      shown.value = version;
    },
    handDown(props: T, version: number) {
      const view = {} as T;
      for (const key of Object.keys(props) as (keyof T)[]) {
        Object.defineProperty(view, key, {
          enumerable: true,
          get: () => (shown.value >= version ? live.props[key] : props[key]),
        });
      }
      return { props, version, view };
    },
  };
}

const sameProps = <T extends object>(a: T, b: T) =>
  (Object.keys(b) as (keyof T)[]).every((key) => Object.is(a[key], b[key]));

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
