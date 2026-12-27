import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { UiT } from "@atscript/ui";
import {
  applyGate,
  applyRowsGate,
  ariaLabelFor,
  queryTargetGate,
  triggerBindings,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { createWatcher } from "../units";
import { isDeadLink, isDeadMenu, resolveRowActions } from "./resolve-row-actions";
import {
  createNavigateGestures,
  selectionTarget,
  targetIdentifiers,
  type NavigateGestures,
} from "./trigger-action";
import type { ActionSelectionTarget, ReactiveTableState } from "./types";

/** What the toolbar acts on: the table, the selected rows, or one row. */
export type ActionsLevel = "table" | "rows" | "row";

export interface ActionsToolbarOptions {
  /** `"auto"` follows the selection: none → table, one row → row, more → rows. */
  level: () => ActionsLevel | "auto";
  t: UiT;
}

/** The actions a toolbar offers now, and what they run on. */
export interface ToolbarActions {
  /** The one with its own button. */
  defaultAction: TTableActionInfo | undefined;
  /** The ones behind the `…` menu. */
  otherActions: TTableActionInfo[];
  /** Rows actions for a single selected row, after a separator in that menu. */
  trailingRowActions: TTableActionInfo[];
  level: ActionsLevel;
  ids: Record<string, unknown>[];
  /** A query selection's target (`ids` is empty then). */
  target?: ActionSelectionTarget;
  /** Rows a query selection covers. */
  count?: number;
  /** The row of the `"row"` level: a client-only action's `onInvoke` and `href` get it. */
  row?: Record<string, unknown>;
}

export interface ResolvedToolbar extends ToolbarActions {
  defaultHref: string | undefined;
  /** Element and attributes of the default action's button. */
  defaultTrigger: ReturnType<typeof triggerBindings> | undefined;
}

/**
 * The actions toolbar of a table. While started, `liveMessage` says for screen readers when an
 * action starts and how it ended.
 */
export interface ActionsToolbar extends Unit, NavigateGestures {
  resolved: ComputedRef<ResolvedToolbar>;
  hasAny: ComputedRef<boolean>;
  isRunning: (action: TTableActionInfo | undefined) => boolean;
  /** Accessible name of an action's button: it says when the action is running. */
  triggerLabel: (action: TTableActionInfo) => string;
  /** An action of the menu is running. */
  menuBusy: ComputedRef<boolean>;
  liveMessage: Ref<string>;
}

export function createActionsToolbar(
  state: ReactiveTableState,
  opts: ActionsToolbarOptions,
): ActionsToolbar {
  const { t } = opts;

  const resolved = computed<ResolvedToolbar>(() => {
    const actions = promoteOnly(resolveActions(state, opts));
    const { defaultAction: action, ids, row } = actions;
    // Without its button when the link throws or is empty.
    const none = { defaultAction: undefined, defaultHref: undefined, defaultTrigger: undefined };
    const link = () => {
      const defaultHref = action && state.actions.href(action, { ids, row });
      if (action && isDeadLink(action, defaultHref)) return none;
      return {
        defaultHref,
        defaultTrigger: action && triggerBindings(action, defaultHref),
      };
    };
    const groups = [actions.otherActions, actions.trailingRowActions];
    const hrefFor = (one: TTableActionInfo) => state.actions.href(one, { ids, row });
    const isEmpty = groups.flat().length > 0 && isDeadMenu(state, groups, hrefFor);
    return {
      ...actions,
      ...(isEmpty && { otherActions: [], trailingRowActions: [] }),
      ...state.askApp<Partial<ResolvedToolbar>>("href", link, none),
    } as ResolvedToolbar;
  });
  const inMenu = computed(() => [
    ...resolved.value.otherActions,
    ...resolved.value.trailingRowActions,
  ]);

  const running = state.actions.invoking;
  const isRunning = (action: TTableActionInfo | undefined) =>
    action !== undefined && running.value.has(action.name);

  const liveMessage = ref("");
  // Taken when an action starts: by its end the toolbar may offer others (a bulk action clears
  // the selection).
  const startedLabels = new Map<string, string>();
  function labelOf(name: string): string {
    const started = startedLabels.get(name);
    if (started !== undefined) return started;
    // As the buttons name it (`overrides`, `extra`); an action the screen leaves out as the server does.
    const { default: first, others, rows, extra } = resolveRowActions(state, undefined);
    const { table, row: allRow, rows: allRows } = state.actions;
    const shown = [...table, ...(first ? [first] : []), ...others, ...rows, ...extra];
    const action = [...shown, ...allRow, ...allRows].find((a) => a.name === name);
    return action ? ariaLabelFor(action) : name;
  }
  const announcer = createWatcher(running, (now, before) => {
    for (const name of now) {
      if (before.has(name)) continue;
      const action = labelOf(name);
      startedLabels.set(name, action);
      liveMessage.value = t("UI_ACTION_RUNNING", { action });
    }
    for (const name of before) {
      if (now.has(name)) continue;
      const action = labelOf(name);
      startedLabels.delete(name);
      const ok = state.actions.lastResult.value.get(name)?.ok;
      liveMessage.value = t(ok ? "UI_ACTION_FINISHED" : "UI_ACTION_FAILED", { action });
    }
  });

  return {
    ...createNavigateGestures(state, () => {
      const { ids, row, target } = resolved.value;
      return { ids, row, target };
    }),
    resolved,
    hasAny: computed(() => !!resolved.value.defaultAction || inMenu.value.length > 0),
    isRunning,
    triggerLabel(action) {
      const label = ariaLabelFor(action);
      return isRunning(action) ? t("UI_ACTION_RUNNING", { action: label }) : label;
    },
    menuBusy: computed(() => inMenu.value.some(isRunning)),
    liveMessage,
    start: () => announcer.start(),
  };
}

/** An only action gets the button instead of a menu of one. */
function promoteOnly(actions: ToolbarActions): ToolbarActions {
  if (actions.defaultAction) return actions;
  const all = [...actions.otherActions, ...actions.trailingRowActions];
  if (all.length !== 1) return actions;
  return { ...actions, defaultAction: all[0], otherActions: [], trailingRowActions: [] };
}

function resolveLevel(level: ActionsLevel | "auto", selected: number, query: boolean) {
  if (level !== "auto") return level;
  if (selected === 0) return "table";
  return selected === 1 && !query ? "row" : "rows";
}

function resolveActions(state: ReactiveTableState, opts: ActionsToolbarOptions): ToolbarActions {
  const { actions } = state;
  const selected = state.selectedCount.value;
  const query = state.querySelection.value !== null;
  const level = resolveLevel(opts.level(), selected, query);

  if (level === "table") {
    return {
      defaultAction: actions.default.table,
      otherActions: actions.others.table,
      trailingRowActions: [],
      level,
      ids: [],
    };
  }

  if (level === "row") {
    // The selected row, or in a toolbar that is always for a row the active one.
    const fromSelection = opts.level() === "auto" && selected === 1;
    const active = fromSelection ? undefined : state.getActiveRow();
    const { row, ids = [] } = fromSelection
      ? selectionTarget(state)
      : { row: active, ids: targetIdentifiers(state, { row: active }) };
    // As the row's own actions cell: the row's `$actions` and the screen's policy apply.
    const own = resolveRowActions(state, row, { withRows: fromSelection });
    return {
      defaultAction: own.default,
      // The same array when there is nothing to add: consumers compare its identity.
      otherActions: own.extra.length > 0 ? [...own.others, ...own.extra] : own.others,
      trailingRowActions: own.rows,
      level,
      ids,
      row,
    };
  }

  const buckets = { default: actions.default.rows, others: actions.others.rows, rows: [] };
  // A query selection is not gated by the loaded rows: a sample does not speak for the rest. Else
  // an action is enabled when at least one loaded selected row allows it (`rowsActionGate`); a
  // selected value whose row is not loaded has no say. The server checks every row in both.
  const gated = query
    ? applyGate(buckets, queryTargetGate(selected, opts.t, state.textOptions.value.locale))
    : applyRowsGate(buckets, state.selectedRowObjects.value);
  // The screen's policy last, as for one row: it cannot bring an action back.
  const own = state.rowActionsPolicy.value.apply(gated);
  const { ids, target } = selectionTarget(state);
  return {
    defaultAction: own.default,
    otherActions: own.others,
    trailingRowActions: [],
    level,
    ...(query ? { ids: [], target, count: selected } : { ids: ids ?? [] }),
  };
}
