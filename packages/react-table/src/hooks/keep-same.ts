import { keep, remember, saysSame } from "@atscript/react-form/internal";
import { computed, shallowRef, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";
import { arraysEqual, type LocalRowAction, type RowActionsConfig } from "@atscript/ui-table";
import type { AsRow } from "./table-types";
import type { AsRowAttributes, AsRowView } from "./use-as-grid";

interface KeepOptions<T> {
  /** How properties are compared that are made anew each time; the others are by identity. */
  same?: { [K in keyof T]?: (before: T[K], next: T[K]) => boolean };
  /** What becomes of an item that says something else than before. */
  onNew?: (item: T) => T;
  /** `before` stays in the place of `next`. */
  onKept?: (before: T, next: T) => void;
}

/**
 * For a list made anew at each change: an item that says the same as before is the same object
 * again, and so is a list of the same items. A memoized component then skips what did not change.
 */
export function createKeepSame<T extends object>(
  keyOf: (item: T) => unknown,
  options?: KeepOptions<T>,
): (next: T[]) => T[] {
  let last: T[] = [];
  return (next) => (last = keepItems(last, next, keyOf, options));
}

function keepItems<T extends object>(
  last: T[],
  next: T[],
  keyOf: (item: T) => unknown,
  { same = {}, onNew = (item) => item, onKept }: KeepOptions<T> = {},
): T[] {
  let byKey: Map<unknown, T> | undefined;
  // Most items are where they were.
  function beforeOf(item: T, i: number): T | undefined {
    const key = keyOf(item);
    const there = last[i];
    if (there && keyOf(there) === key) return there;
    byKey ??= new Map(last.map((one) => [keyOf(one), one]));
    return byKey.get(key);
  }
  const kept = next.map((item, i) => {
    const before = beforeOf(item, i);
    if (before === item) return item;
    if (!before || !sameItem(before, item, same)) return onNew(item);
    onKept?.(before, item);
    return before;
  });
  return arraysEqual(kept, last) ? last : kept;
}

function sameItem<T extends object>(
  a: T,
  b: T,
  same: NonNullable<KeepOptions<T>["same"]>,
): boolean {
  const keys = Object.keys(b) as (keyof T)[];
  return (
    keys.length === Object.keys(a).length &&
    keys.every((key) => Object.is(a[key], b[key]) || !!same[key]?.(a[key], b[key]))
  );
}

/** What `source` says; the same object for as long as it says the same. For settings, not for rows. */
export const keptRef = <T>(source: Ref<T>): ComputedRef<T> =>
  computed((before) => keep(before, source.value));

type Attributes = Record<string, unknown>;
type Fn = (...args: unknown[]) => unknown;

const isHandler = (name: string, value: unknown): value is Fn =>
  typeof value === "function" && /^on[A-Z]/.test(name);

/** What the app gave last for the attributes of a view. Views that say the same share it. */
const given = new WeakMap<object, { current: Attributes }>();

const ROWS: KeepOptions<AsRowView> = {
  same: { attributes: sameAttributes },
  onKept({ attributes: before }, { attributes: next }) {
    if (!before || !next) return;
    const shared = given.get(next);
    if (shared) given.set(before, shared);
    else given.get(before)!.current = next as Attributes;
  },
};
const placeOf = (view: AsRowView) => view.slot ?? view.index;

/**
 * {@link createKeepSame} for the rows of a table. `rowAttrs` may make new handlers each time: they
 * change nothing in a row, and the last ones are called.
 */
export const createKeepRows = () =>
  createKeepSame(placeOf, {
    ...ROWS,
    onNew: (view) => ({ ...view, attributes: view.attributes && callingLast(view.attributes) }),
  });

/** Of rows made with {@link createKeepRows}: those a component has shown, while they say the same. */
export const keepRows = (before: AsRowView[] | undefined, next: AsRowView[]): AsRowView[] =>
  before ? keepItems(before, next, placeOf, ROWS) : next;

function sameAttributes(
  one: AsRowAttributes | undefined,
  other: AsRowAttributes | undefined,
): boolean {
  if (!one || !other) return one === other;
  const before = one as Attributes;
  const next = other as Attributes;
  const names = Object.keys(next);
  return (
    names.length === Object.keys(before).length &&
    names.every((name) =>
      isHandler(name, next[name])
        ? isHandler(name, before[name])
        : saysSame(before[name], next[name]),
    )
  );
}

function callingLast<T extends object>(attributes: T): T {
  const own = Object.entries(attributes).map(([name, value]) =>
    isHandler(name, value)
      ? [name, (...args: unknown[]) => (given.get(wrapped)!.current[name] as Fn)(...args)]
      : [name, value],
  );
  const wrapped = Object.fromEntries(own) as T;
  given.set(wrapped, { current: attributes as Attributes });
  return wrapped;
}

const FUNCTIONS = ["href", "onInvoke", "enabled"] as const;
type ExtraOf = (row: AsRow) => LocalRowAction[] | undefined;

/**
 * `rowActions` with functions that call those of the last one: `extra` with new functions, and
 * nothing else new, is the same object. What a function says is followed (`enabled`, `href`), and
 * asked of the `extra` of the row.
 */
export function createKeepRowActions(
  extraOf: ExtraOf,
): (next: RowActionsConfig | undefined) => RowActionsConfig | undefined {
  let last: { said: unknown; kept: RowActionsConfig; extra: Ref<LocalRowAction[]> } | undefined;
  return (next) => {
    if (!next?.extra) {
      last = undefined;
      return next;
    }
    const said = { ...next, extra: next.extra.map(withoutFunctions) };
    if (last && keep<unknown>(last.said, said) === last.said) {
      last.extra.value = next.extra;
      return last.kept;
    }
    const extra = shallowRef(next.extra);
    const kept = {
      ...next,
      extra: next.extra.map((action, i) => followed(action, extra, i, extraOf)),
    };
    last = { said: remember(said), kept, extra };
    return kept;
  };
}

const withoutFunctions = (action: LocalRowAction) => ({
  ...action,
  ...Object.fromEntries(FUNCTIONS.map((name) => [name, !!action[name]])),
});

function followed(
  action: LocalRowAction,
  last: Ref<LocalRowAction[]>,
  i: number,
  extraOf: ExtraOf,
): LocalRowAction {
  const { name, href, onInvoke, enabled } = action;
  function of(row: AsRow): LocalRowAction | undefined {
    void last.value; // Read to be followed.
    const extra = extraOf(row);
    return extra?.[i]?.name === name ? extra[i] : extra?.find((one) => one.name === name);
  }
  return {
    ...action,
    ...(href && { href: (row) => of(row)?.href?.(row) as string }),
    ...(onInvoke && { onInvoke: (row, pk) => last.value[i]!.onInvoke!(row, pk) }),
    ...(enabled && {
      enabled(row) {
        const own = of(row);
        // The render of the row has no such action.
        return !!own && (own.enabled?.(row) ?? true);
      },
    }),
  };
}
