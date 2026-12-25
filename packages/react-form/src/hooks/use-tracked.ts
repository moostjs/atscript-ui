import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DEV } from "@atscript/ui";
import {
  computed,
  effect,
  isRef,
  ref,
  shallowReactive,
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
  const [{ shown }, setHeld] = useState(() => ({ shown: createShown<T>() }));
  const { get, subscribe, onPage } = useMemo(
    () => tracked(source, shown, () => setHeld({ shown })),
    [source, shown],
  );
  const value = useSyncExternalStore(subscribe, get, get);
  useLayoutEffect(() => onPage(value));
  return value;
}

/**
 * `source` for React. It may call a function of the app that throws. In the first render of the
 * component that is an error of the page. Later the page keeps the last value, whatever the cause:
 *
 * 1. The read throws. What is on the page stays, and the component renders once more, before the
 *    browser paints: the function may have a new lookup already, and the form gets the new record
 *    right after that render (`data` of `useAsFormDef`).
 * 2. It says something: that shows, and nothing is reported. Or it throws again: the error is
 *    reported, once for the component.
 *
 * Only the part that throws is kept. A computed of Vue throws once, and then says what it said
 * before: so another read has what is new in all the others. For that, `source` reads such parts
 * itself, not through a computed that has them all: this would say what it said before, too.
 */
function tracked<T>(source: WatchSource<T>, shown: Shown<T>, again: () => void) {
  const read = isRef(source) ? () => source.value : source;
  // Another `source` at every render goes on from what the page shows.
  const compute = (hasThrown = false) =>
    computed<T>((before = shown.value()) => {
      const next = read();
      // A computed of Vue that threw at its first read says `undefined` at the next one.
      const isNone = hasThrown && next === undefined;
      hasThrown = false;
      return isNone ? (before as T) : keep(before, next, sameParts);
    });
  let value = compute();
  /** What it says until something it reads is another; none while nobody follows it. */
  let held: { said: T } | undefined;

  function ask(): T {
    let failure: { error: unknown } | undefined;
    for (let run = 0; run < MAX_RUNS; run++) {
      try {
        const said = value.value;
        if (failure) shown.failed(failure.error, false);
        else shown.answered();
        return failure ? hold(said) : said;
      } catch (error) {
        // This one follows only what it had read when it threw, and says what it said before that
        // for all that comes behind.
        value = compute(true);
        if (!shown.isOnPage()) throw error;
        failure ??= { error };
      }
    }
    // It is `read` itself that throws, not a computed in it.
    shown.failed(failure!.error, true);
    return hold(shown.value() as T);
  }
  function hold(said: T): T {
    held = { said };
    return said;
  }
  return {
    get: (): T => (held ? held.said : ask()),
    onPage(this: void, said: T) {
      if (shown.set(said)) again();
    },
    subscribe: (changed: () => void) => {
      const look = effect(() => void (held = { said: ask() }), {
        // At once: React has to hear of a change inside the event that made it. Told later, it has
        // already put the old text back into a controlled input, and the caret jumps to the end.
        scheduler: () => void (written ? written.add(follow) : follow()),
      });
      if (shown.isUnreported()) again();
      function follow() {
        const before = held?.said;
        look();
        if (!Object.is(before, held?.said)) void (untold ? untold.add(changed) : changed());
        if (shown.isUnreported()) again();
      }
      return () => {
        held = undefined;
        written?.delete(follow);
        look.effect.stop();
      };
    },
  };
}

/** More than the functions of one field or form that may throw at once. */
const MAX_RUNS = 20;

/** As React does with the error of an event handler: what comes after goes on. */
export function report(error: unknown): void {
  if (typeof reportError === "function") reportError(error);
  else console.error("[atscript-ui] A function of the app threw.", error);
}

/** Those that follow what {@link writeAtOnce} has written so far. */
let written: Set<() => void> | undefined;

/**
 * Writes several values that belong together, such as the data of a form and its context: the
 * functions of the app run when all are there, not with a new one and an old one.
 */
export function writeAtOnce<T>(write: () => T): T {
  if (written) return write();
  const all = (written = new Set());
  try {
    return write();
  } finally {
    try {
      for (const follow of all) {
        // First: what changes meanwhile puts it in again, behind the others.
        all.delete(follow);
        follow();
      }
    } finally {
      written = undefined;
    }
  }
}

type Shown<T> = ReturnType<typeof createShown<T>>;

/** So many changes with nothing in between that comes from outside are a loop. React gives up after 50. */
const LOOP = 40;

/**
 * What the user does. Keys that come without a pause leave no time for a timer in between, and each
 * of them may change what a component shows.
 */
const USER_EVENTS = ["keydown", "input", "pointerdown", "pointermove", "click", "wheel"];
let userEvents = 0;
let isCounting = false;

/** How many there were since the first call. */
function countUserEvents(): number {
  if (!isCounting) {
    isCounting = true;
    for (const type of USER_EVENTS) {
      window.addEventListener(type, () => userEvents++, { capture: true, passive: true });
    }
  }
  return userEvents;
}

/** What the last render on the page had, and what a function of the app threw since. */
function createShown<T>() {
  let last: T | undefined;
  let isOnPage = false;
  let changes = 0;
  let eventsBefore = 0;
  // `repeats`: it throws at each read. Else an answer may be what it said before (see `tracked`).
  let failure: { error: unknown; repeats: boolean } | undefined;
  let isRetried = false;
  const reported = new Set<string>();
  const isUnreported = () => !!failure && !reported.has(String(failure.error));
  return {
    value: () => last,
    isOnPage: () => isOnPage,
    isUnreported,
    failed(error: unknown, repeats: boolean) {
      failure = { error, repeats };
    },
    /** It says something: also what threw, when that repeats, or when the app has written anew. */
    answered() {
      if (!failure || !(failure.repeats || written)) return;
      failure = undefined;
      isRetried = false;
    },
    /** Returns whether to render once more, before an error is reported. */
    set(next: T): boolean {
      if (DEV && !Object.is(next, last)) {
        const events = countUserEvents();
        if (events !== eventsBefore) changes = 0;
        eventsBefore = events;
        changes++;
        // Answers of a server come in tasks of their own.
        if (changes === 5) setTimeout(() => (changes = 0));
        if (changes === LOOP) sayLoop(differenceOf(last, next));
      }
      last = next;
      isOnPage = true;
      if (!failure || !isUnreported()) return false;
      isRetried = !isRetried;
      if (isRetried) return true;
      reported.add(String(failure.error));
      report(failure.error);
      return false;
    },
  };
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
 *
 * @internal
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
 *
 * @internal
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
 *
 * @internal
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
 *
 * @internal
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
