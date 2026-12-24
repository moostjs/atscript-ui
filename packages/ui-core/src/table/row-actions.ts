import { computed, type ComputedRef, type Unit } from "../reactivity";
import {
  extractIdentifier,
  identifierFieldsOf,
  triggerBindings,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { createWatcher } from "../units";
import { isDeadLink, isDeadMenu, resolveRowActions } from "./resolve-row-actions";
import { createNavigateGestures, type NavigateGestures } from "./trigger-action";
import type { ReactiveTableState } from "./types";

type Row = Record<string, unknown>;

export interface RowActionsOptions {
  row: () => Row | undefined;
  /** The row's identifier. Default: built from the row. */
  pk: () => Row | undefined;
  /** Exactly these actions, without the row's gate and the screen's policy. */
  actions: () => TTableActionInfo[] | undefined;
  /**
   * The cell shows another row now (a window table reuses its rows, a page was loaded again), so
   * an open menu must close. Not called when the same row was loaded again.
   */
  onRowChange: () => void;
}

/** What the actions cell of a row shows. */
export interface RowActionsView {
  total: number;
  /** The default action, marked in the menu. */
  default: TTableActionInfo | undefined;
  /** The only action: it gets a button instead of a menu. */
  single: TTableActionInfo | undefined;
  singleHref: string | undefined;
  /** Element and attributes of that button. */
  trigger: ReturnType<typeof triggerBindings> | undefined;
  menuGroups: TTableActionInfo[][];
}

export interface RowActions extends Unit, NavigateGestures {
  view: ComputedRef<RowActionsView>;
}

const NO_ACTIONS: RowActionsView = {
  total: 0,
  default: undefined,
  single: undefined,
  singleHref: undefined,
  trigger: undefined,
  menuGroups: [],
};

/** The actions of one row, in its cell; none when they are links alone and have none. */
export function createRowActions(state: ReactiveTableState, opts: RowActionsOptions): RowActions {
  const gestures = createNavigateGestures(state, () => {
    const pk = opts.pk();
    return { row: opts.row(), ids: pk === undefined ? undefined : [pk] };
  });

  function resolve(): RowActionsView {
    const explicit = opts.actions();
    const resolved = explicit
      ? { default: undefined, others: explicit, rows: [], extra: [] }
      : resolveRowActions(state, opts.row());
    const menuGroups = [
      resolved.default ? [resolved.default] : [],
      resolved.others,
      resolved.rows,
      resolved.extra,
    ];
    const total = menuGroups.reduce((sum, group) => sum + group.length, 0);
    if (total > 1 && isDeadMenu(state, menuGroups, gestures.hrefFor)) return NO_ACTIONS;
    const single = total === 1 ? menuGroups.find((group) => group.length > 0)![0] : undefined;
    const singleHref = single && gestures.hrefFor(single);
    if (single && isDeadLink(single, singleHref)) return NO_ACTIONS;
    return {
      total,
      default: resolved.default,
      single,
      singleHref,
      trigger: single && triggerBindings(single, singleHref),
      menuGroups,
    };
  }
  const view = computed(() => state.askApp("href", resolve, NO_ACTIONS));

  const rowChange = createWatcher<unknown>(() => {
    const pk = opts.pk();
    if (pk !== undefined) return JSON.stringify(pk);
    const row = opts.row();
    const id = row && extractIdentifier(row, identifierFieldsOf(state.tableDef.value));
    return id ? JSON.stringify(Object.values(id)) : row;
  }, opts.onRowChange);

  return { ...gestures, view, start: () => rowChange.start() };
}
