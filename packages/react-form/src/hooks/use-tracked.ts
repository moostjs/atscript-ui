import {
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { DEV } from "@atscript/ui";
import {
  computed,
  isRef,
  ref,
  shallowReactive,
  watch,
  type Unit,
  type WatchSource,
} from "@atscript/ui-core/reactivity";
import { differenceOf, keep, sameParts } from "./same";

/**
 * What reactive state of the core says now. The component renders again when that changes, and
 * only then.
 *
 * `source` is a ref of the core, or a function that reads the state: `useTracked(() => a.value +
 * b.value)`. Reactive state read while rendering, outside this hook, is not followed: the
 * component keeps showing what it was.
 *
 * Return a value or a new object, never a reactive array or object of the core itself, nor one inside
 * of a new object: changed in place, it is still the same one, so nothing renders. `plainOf` of `@atscript/react-form/reactivity`
 * makes a copy. A new object or array with the same parts as the last one is that one again.
 */
export function useTracked<T>(source: WatchSource<T>): T {
  const [shown] = useState(createShown<T>);
  const now = useMemo(() => tracked(source, shown), [source, shown]);
  const value = useSyncExternalStore(now.subscribe, now.get, now.get);
  useInsertionEffect(() => {
    shown.set(value, now);
    return () => shown.leave();
  });
  return value;
}

function tracked<T>(source: WatchSource<T>, shown: Shown<T>) {
  const read = isRef(source) ? () => source.value : source;
  // Another `source` at every render goes on from what the page shows.
  const said = computed<T>((before) => {
    const { by } = shown;
    // React follows the source of the last render for a moment longer, also of a component that is
    // gone. It is not asked any more: a function of the app may not get what came after it.
    if (self.wasShown && by !== self) return by ? by.get() : before!;
    return keep(before ?? shown.value(), read(), sameParts);
  });
  const self: Tracked<T> = {
    wasShown: false,
    get: () => said.value,
    // `sync`: React has to hear of a change inside the event that made it. Told later, it has
    // already put the old text back into a controlled input, and the caret jumps to the end.
    subscribe: (changed: () => void) =>
      watch(said, () => void (untold ? untold.add(changed) : changed()), { flush: "sync" }),
  };
  return self;
}

interface Tracked<T> {
  /** A render with it has been on the page. */
  wasShown: boolean;
  get: () => T;
  subscribe: (changed: () => void) => () => void;
}

type Shown<T> = ReturnType<typeof createShown<T>>;

/** So many changes in one task are a loop. React gives up after 50. */
const LOOP = 40;

/** What the last render on the page had. */
function createShown<T>() {
  let last: T | undefined;
  let changes = 0;
  const shown = {
    value: () => last,
    /** What says it; none while the component is not on the page. */
    by: undefined as Tracked<T> | undefined,
    leave() {
      shown.by = undefined;
    },
    set(next: T, by: Tracked<T>) {
      shown.by = by;
      by.wasShown = true;
      if (DEV && !Object.is(next, last)) {
        changes++;
        // Events and answers of a server come in tasks of their own.
        if (changes === 5) setTimeout(() => (changes = 0));
        if (changes === LOOP) sayLoop(differenceOf(last, next));
      }
      last = next;
    },
  };
  return shown;
}

let isSaid = false;

function sayLoop(place: string): void {
  // Those below the component render with it, and React does it all once more before it gives up.
  if (isSaid) return;
  isSaid = true;
  setTimeout(() => (isSaid = false));
  console.error(
    "[atscript-ui] A component renders again and again, for each of its own renders: it reads " +
      `something${place && ` (\`${place}\`)`} that is made of what it passes in, and that is new each ` +
      "time. Make it with `useMemo`, from the data it depends on, or outside of the component: " +
      "rows, options, or a context with functions or elements in them.",
  );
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
