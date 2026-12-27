import { computed, shallowRef, type ComputedRef, type ShallowRef, type Unit } from "../reactivity";
import type { ClientLike, TDbActionInfo, TDbActionTargetSummary } from "@atscript/db-client";
import { invalidateValueHelpCache, navigateHrefFor, type TableDef, type UiT } from "@atscript/ui";
import type {
  ActionQueryTarget,
  ActionResult,
  InvokeOpts,
  ReactiveTableState,
  RowDeleteOpt,
  TableActionsState,
} from "./types";
import {
  idsForAction,
  localActionOf,
  REMOVE_PROCESSOR,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { isOffline, isWithoutAnswer, learn, OfflineError } from "../network";
import { triggerAction } from "./trigger-action";
import { actionHref } from "./resolve-row-actions";
import { followLink } from "./follow-link";
import { createWatcher } from "../units";

const REMOVE_NAME = REMOVE_PROCESSOR;

interface CreateActionsOpts {
  /** The table state `trigger` / `href` run against — read when they are called. */
  state: () => ReactiveTableState;
  /** Source table definition (server-declared actions live here). */
  tableDef: ShallowRef<TableDef | null>;
  /** The table's UI texts (the built-in remove action's label and prompts). */
  t: UiT;
  /** Data-layer client used by `'backend'` / `'navigate'` / `'__remove'`. */
  client: () => ClientLike;
  /** The built-in remove action's icon, unless the row-delete options name one. */
  removeIcon: string | undefined;
  /** Row-delete opt-in: `false` (off, default), `true` (on with defaults), or an options object. */
  rowDelete: () => boolean | RowDeleteOpt;
  /**
   * Reads the rows again. Called inline after a settled `'backend'`
   * or `'__remove'` invoke when (a) the call did not pass `suppressRefresh`
   * and (b) `refreshOnAction()` did not return `false`.
   */
  refresh: () => void;
  /** Refetch policy reader; returning `false` suppresses the post-action refetch. */
  refreshOnAction: () => boolean | undefined;
  /**
   * Bridge for `<AsTableRoot>`'s `@action` emit. Called once per settled
   * `invoke` (success, error, custom). `ids` is derived from `pk` according
   * to `action.level`: `'row'` → `[pk]`, `'rows'` → `pk` if array else `[pk]`,
   * `'table'` → `[]`.
   */
  onResolved?: (
    action: TTableActionInfo,
    ids: unknown[],
    result: ActionResult,
    event?: KeyboardEvent | MouseEvent,
  ) => void;
  /** Called with the identifiers of the rows the built-in remove action has deleted. */
  onRemoved: (ids: Record<string, unknown>[]) => void;
  /** Called after a query-targeted run succeeded — the table clears its selection. */
  onTargetSettled?: () => void;
}

/** `true` for a {@link TDbActionTargetSummary}-shaped handler return. */
function isTargetSummary(data: unknown): data is TDbActionTargetSummary {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.matched === "number" &&
    typeof d.processed === "number" &&
    Array.isArray(d.skipped) &&
    Array.isArray(d.failed)
  );
}

/** The new match count of a 409 `TARGET_CHANGED` refusal, else `undefined`. */
function targetChangedCount(err: unknown): number | undefined {
  // Duck-typed, not `instanceof ActionTargetError`: a client from another
  // `@atscript/db-client` copy (or a custom `clientFactory`) throws its own class.
  const e = err as { name?: unknown; code?: unknown; matched?: unknown } | null;
  return e?.name === "ActionTargetError" &&
    e.code === "TARGET_CHANGED" &&
    typeof e.matched === "number"
    ? e.matched
    : undefined;
}

/** `data.message` when the handler returned one. */
function messageOf(data: unknown): string | undefined {
  return typeof data === "object" && data !== null && "message" in data
    ? ((data as { message?: unknown }).message as string | undefined)
    : undefined;
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

interface GroupsValue {
  table: TTableActionInfo[];
  row: TTableActionInfo[];
  rows: TTableActionInfo[];
  default: TableActionsState["default"];
  /** Per-level lists with the declared default removed — pre-computed once per groups rebuild. */
  others: {
    table: TTableActionInfo[];
    row: TTableActionInfo[];
    rows: TTableActionInfo[];
  };
  /**
   * Flattened row-cell action list `[default?, ...otherRow, ...rows]`. Same
   * for every row in the table — pre-built here so per-row `<AsRowActions>`
   * cells don't re-derive it.
   */
  cellRow: TTableActionInfo[];
}

interface CreateActionsResult extends Unit {
  actions: TableActionsState;
  /** Computed source for `<AsTableRoot>` slot props. */
  groups: ComputedRef<GroupsValue>;
}

export function createActions(opts: CreateActionsOpts): CreateActionsResult {
  const invoking = shallowRef<Set<string>>(new Set());
  const lastResult = shallowRef<Map<string, ActionResult>>(new Map());

  const online = computed(() => buildGroups(opts.tableDef.value, opts.rowDelete(), opts));
  const groups = computed(() =>
    isOffline() ? withoutServer(online.value, opts.t("UI_OFFLINE_ACTION")) : online.value,
  );

  // Reset on tableDef swap so long sessions with rotating action sets don't
  // accumulate entries for actions no longer present.
  const defWatcher = createWatcher(opts.tableDef, () => {
    if (lastResult.value.size > 0) lastResult.value = new Map();
  });

  // Runs under way per name: the same action may run on two rows at once.
  const runs = new Map<string, number>();
  function setInvoking(name: string, on: boolean) {
    const count = (runs.get(name) ?? 0) + (on ? 1 : -1);
    if (count > 0) runs.set(name, count);
    else runs.delete(name);
    if (invoking.value.has(name) !== count > 0) invoking.value = new Set(runs.keys());
  }

  function setLastResult(name: string, result: ActionResult) {
    const next = new Map(lastResult.value);
    next.set(name, result);
    lastResult.value = next;
  }

  /** Without an answer nobody knows whether it was done. */
  const failureOf = (err: unknown): Error =>
    isWithoutAnswer(err)
      ? new OfflineError(opts.t("UI_OFFLINE_NOT_SENT"), { cause: err })
      : toError(err);

  const way = () => ({ client: opts.client(), resolveHref: opts.state().resolveHref });

  async function invoke(
    action: TTableActionInfo,
    pk?: Record<string, unknown> | Record<string, unknown>[],
    callOpts?: InvokeOpts,
  ): Promise<ActionResult> {
    const name = action.name;
    setInvoking(name, true);

    let result: ActionResult;
    try {
      switch (action.processor) {
        case "custom": {
          // A client-only row action (`RowActionsConfig.extra`) carries its
          // handler or its link on the descriptor; run it here so a rejection
          // settles as an error result like any other invoke, and the
          // `@action` emit still fires once. A link alone is a `navigate`.
          const local = localActionOf(action);
          if (local?.href && !local.onInvoke) {
            const href = callOpts?.row && local.href(callOpts.row);
            if (!href) throw new Error(`The action "${name}" has no link for this row.`);
            await followLink(href, way());
            result = { ok: true, kind: "navigate" };
            break;
          }
          if (local?.onInvoke) {
            await local.onInvoke(
              callOpts?.row ?? {},
              Array.isArray(pk) ? pk[0] : (pk as Record<string, unknown> | undefined),
            );
          }
          result = { ok: true, kind: "custom", dispatched: true };
          break;
        }
        case "navigate": {
          const run = () => opts.client().action(name, pk);
          const preferredId = opts.tableDef.value?.preferredId ?? [];
          const id = Array.isArray(pk) ? pk[0] : pk;
          const href = navigateHrefFor(action as TDbActionInfo, id, preferredId);
          await (href ? followLink(href, { ...way(), run }) : run());
          result = { ok: true, kind: "navigate" };
          break;
        }
        case REMOVE_PROCESSOR: {
          const data = await learn(opts.client().remove(pk as never));
          result = { ok: true, kind: "remove", data };
          break;
        }
        case "backend":
        default: {
          if (callOpts?.target) {
            result = await invokeOnTarget(action, callOpts.target, callOpts);
            break;
          }
          const data = await learn(opts.client().action(action.name, pk, callOpts?.input));
          result = { ok: true, kind: "backend", data, message: messageOf(data) };
          break;
        }
      }
    } catch (err) {
      result = { ok: false, kind: "error", error: failureOf(err) };
    }

    setLastResult(name, result);
    setInvoking(name, false);

    // A backend action or delete may have written any table (a failed one
    // possibly in part) — drop shared value-help searches so pickers refetch.
    if (action.processor !== "custom" && action.processor !== "navigate") {
      invalidateValueHelpCache();
    }

    if (result.ok && result.kind === "remove") opts.onRemoved(idsForAction(action.level, pk));

    // Refetch only for ops that mutated the dataset, gated by per-call
    // `suppressRefresh` and the root-prop `refreshOnAction`.
    if (
      callOpts?.suppressRefresh !== true &&
      opts.refreshOnAction() !== false &&
      result.ok &&
      (result.kind === "backend" || result.kind === "remove")
    ) {
      opts.refresh();
    }

    if (result.ok && result.kind === "backend" && result.target) opts.onTargetSettled?.();

    if (opts.onResolved) {
      opts.onResolved(action, idsForAction(action.level, pk), result, callOpts?.event);
    }

    return result;
  }

  /**
   * `client.actionOnQuery` with the confirmed `expectCount`; a 409
   * `TARGET_CHANGED` asks `confirmTargetChange` once with the new count and,
   * on yes, runs again expecting it. Throws what the client throws.
   */
  async function invokeOnTarget(
    action: TTableActionInfo,
    target: ActionQueryTarget,
    callOpts: InvokeOpts,
  ): Promise<ActionResult> {
    let expectCount = callOpts.expectCount;
    const run = () =>
      learn(
        opts
          .client()
          .actionOnQuery<unknown>(action.name, { ...target, expectCount }, callOpts.input),
      );
    let data: unknown;
    try {
      data = await run();
    } catch (err) {
      const now = targetChangedCount(err);
      if (now === undefined || !(await callOpts.confirmTargetChange?.(now))) throw err;
      expectCount = now;
      data = await run();
    }
    const summary = isTargetSummary(data) ? data : undefined;
    return {
      ok: true,
      kind: "backend",
      data,
      message: messageOf(data),
      target: { matched: summary?.matched ?? expectCount ?? 0, summary },
    };
  }

  async function countTarget(
    action: TTableActionInfo,
    target: ActionQueryTarget,
    event?: KeyboardEvent | MouseEvent,
  ): Promise<number | undefined> {
    // Not an invocation: `invoking` (and its "running / finished" live
    // announcements) starts when the confirmed run does.
    try {
      return (await learn(opts.client().countActionTarget(action.name, target))).matched;
    } catch (err) {
      const result: ActionResult = { ok: false, kind: "error", error: failureOf(err) };
      setLastResult(action.name, result);
      opts.onResolved?.(action, [], result, event);
      return undefined;
    }
  }

  const actions: TableActionsState = {
    get table() {
      return groups.value.table;
    },
    get row() {
      return groups.value.row;
    },
    get rows() {
      return groups.value.rows;
    },
    get default() {
      return groups.value.default;
    },
    get others() {
      return groups.value.others;
    },
    get cellRow() {
      return groups.value.cellRow;
    },
    invoke,
    trigger: (action, target) => triggerAction(opts.state(), action, target),
    href: (action, target) => actionHref(opts.state(), action, target),
    countTarget,
    invoking,
    lastResult,
  };

  return { actions, groups, start: () => defWatcher.start() };
}

const EMPTY_GROUPS: GroupsValue = Object.freeze({
  table: [],
  row: [],
  rows: [],
  default: {},
  others: { table: [], row: [], rows: [] },
  cellRow: [],
}) as GroupsValue;

function buildGroups(
  def: TableDef | null,
  rowDelete: boolean | RowDeleteOpt,
  defaults: Pick<CreateActionsOpts, "t" | "removeIcon">,
): GroupsValue {
  if (def === null) return EMPTY_GROUPS;

  const srcActions = def.actions ?? { table: [], row: [], rows: [], default: {} };
  const table = srcActions.table as TTableActionInfo[];
  const row = (srcActions.row as TTableActionInfo[]).slice();
  const rows = srcActions.rows as TTableActionInfo[];

  if (rowDelete && def.canRemove) {
    row.push(buildRemoveAction(rowDelete === true ? {} : rowDelete, defaults));
  }

  const defTable = srcActions.default.table as TTableActionInfo | undefined;
  const defRow = srcActions.default.row as TTableActionInfo | undefined;
  const defRows = srcActions.default.rows as TTableActionInfo | undefined;

  const othersTable = defTable ? table.filter((a) => a !== defTable) : table;
  const othersRow = defRow ? row.filter((a) => a !== defRow) : row;
  const othersRows = defRows ? rows.filter((a) => a !== defRows) : rows;

  // rows-level actions are appended to the per-row cell list — they accept
  // arrays, so a single row's PK still drives the bulk handler.
  const cellRow = defRow
    ? [defRow, ...othersRow, ...rows]
    : othersRow.length > 0 || rows.length > 0
      ? [...othersRow, ...rows]
      : [];

  return {
    table,
    row,
    rows,
    default: { table: defTable, row: defRow, rows: defRows },
    others: { table: othersTable, row: othersRow, rows: othersRows },
    cellRow,
  };
}

/** `all` as they are while the server cannot be reached: what needs it is off, and says why. */
function withoutServer(all: GroupsValue, disabledReason: string): GroupsValue {
  const copies = new Map<TTableActionInfo, TTableActionInfo>();
  const one = (action: TTableActionInfo): TTableActionInfo => {
    if (!needsServer(action)) return action;
    let copy = copies.get(action);
    // One for each, as a default is known by its identity.
    if (!copy) copies.set(action, (copy = { ...action, disabledReason }));
    return copy;
  };
  const { table, row, rows, others, cellRow } = all;
  const usual = Object.entries(all.default).map(([level, action]) => [
    level,
    action && one(action),
  ]);
  return {
    table: table.map(one),
    row: row.map(one),
    rows: rows.map(one),
    default: Object.fromEntries(usual),
    others: {
      table: others.table.map(one),
      row: others.row.map(one),
      rows: others.rows.map(one),
    },
    cellRow: cellRow.map(one),
  };
}

/** Not a link, nor an action of the app. */
export const needsServer = ({ processor }: TTableActionInfo): boolean =>
  processor !== "navigate" && processor !== "custom";

function buildRemoveAction(
  opts: RowDeleteOpt,
  { t, removeIcon }: Pick<CreateActionsOpts, "t" | "removeIcon">,
): TTableActionInfo {
  return {
    name: REMOVE_NAME,
    label: opts.label ?? t("UI_ACTION_DELETE"),
    level: "row",
    processor: REMOVE_PROCESSOR,
    value: "",
    icon: opts.icon ?? removeIcon,
    intent: opts.intent ?? "negative",
    promptText: opts.confirm ?? [t("UI_ACTION_DELETE_ONE"), t("UI_ACTION_DELETE_MANY")],
  };
}
