import type { AskApp } from "../ask-app";
import type { DataAge } from "../network";
import type { QuickViewMap } from "./quick-view";
import type { CellStatusMap, UiStatusInfo } from "./status";
import type {
  HTMLAttributes,
  ShallowRef,
  Ref,
  ComputedRef,
  MaybeRefOrGetter,
  StyleValue,
} from "../reactivity";
import type {
  ClientError,
  PageResult,
  TDbActionInfo,
  TDbActionTargetSummary,
  TDbDeleteResult,
  TDbQueryTarget,
} from "@atscript/db-client";
import type { AggregateQuery, FilterExpr, Uniquery } from "@uniqu/core";

/** Column `path` and cell-type for the synthesised row-actions pseudo-column. */
export const ROW_ACTIONS_PATH = "__actions";
export const ROW_ACTIONS_TYPE = "__actions";

/**
 * Where a renderer places the synthesised row-actions column
 * (`rowActionsColumn` of `<AsTable>` / `<AsWindowTable>`).
 */
export type RowActionsColumnPlacement = "first" | "last" | "merge-select";

/** Per-call options for `state.actions.invoke`. */
export interface InvokeOpts {
  /**
   * Skip the post-success `state.query()` refresh for this call. Default:
   * what `refreshOnAction` of the table says.
   */
  suppressRefresh?: boolean;
  /** The user's event, which the table's `action` event passes on. */
  event?: KeyboardEvent | MouseEvent;
  /**
   * `@InputForm` payload for actions whose `inputForm` field is set. Wrapped
   * by the client into the request envelope's `input` field. Omit for
   * actions without a form.
   */
  input?: unknown;
  /**
   * The row the action was triggered from. Only consumed by client-only row
   * actions (`RowActionsConfig.extra`): `onInvoke(row, pk)` and `href(row)`
   * receive it.
   */
  row?: Record<string, unknown>;
  /**
   * Run a `'rows'` action on every row matching this query instead of on
   * `pk` (pass `pk` as `undefined`): `client.actionOnQuery`. The action's
   * `/meta` entry must carry `queryTarget`.
   */
  target?: ActionQueryTarget;
  /**
   * With `target`: the match count the user confirmed. The server answers
   * `TARGET_CHANGED` when the query matches a different number of rows by
   * the time it runs.
   */
  expectCount?: number;
  /**
   * With `target` + `expectCount`: asked once with the new count when the
   * server answers `TARGET_CHANGED`. Resolve `true` to run again on the new
   * count; `false` settles the action as that error.
   */
  confirmTargetChange?: (matched: number) => Promise<boolean>;
}

/**
 * "Every row matching this query, minus `exclude`" — the target of a
 * query-targeted action run (`InvokeOpts.target`). The `filter` / `search`
 * / `index` of the table's query, never its sorting or paging.
 */
export type ActionQueryTarget = Pick<
  TDbQueryTarget,
  "filter" | "search" | "index" | "exclude" | "maxRows"
>;

/**
 * A symbolic selection of every row matching the table's query (the "Select
 * all N matching" banner), held in `state.querySelection`.
 */
export interface QuerySelection {
  /** The filter / search / index the selection was made over. */
  query: SelectionQuery;
  /** `selectionSignature(query)` — a change of the live one drops the selection. */
  signature: string;
  /** `rowValueFn` values the user unticked after selecting all. */
  excluded: unknown[];
  /** Rows the query matched (`totalCount`), refreshed on same-scope refetches. */
  total: number;
}

/**
 * The selection as one value (`state.selection`): explicit row values, or
 * every row matching a query minus the excluded ones. `count` is what the
 * selection covers in both modes.
 */
export type TableSelection =
  | { mode: "ids"; ids: unknown[]; count: number }
  | {
      mode: "query";
      query: SelectionQuery;
      excluded: unknown[];
      total: number;
      count: number;
    };

/** Why the table dropped a selection on its own (`selection-reset`). */
export interface SelectionResetEvent {
  /** `"scope"` — the filter, search or index changed under a query selection. */
  reason: "scope";
}

/**
 * The row actions a surface renders for one row — see `resolveRowActions`.
 * The server-declared buckets come back gated and policy-applied (hidden
 * actions dropped, disabled ones as copies carrying `disabledReason`,
 * `overrides` applied); `extra` holds the policy's app-owned actions.
 */
export interface ResolvedRowActions {
  /** `state.actions.default.row`, if it survived the row's gate and the policy. */
  default: TTableActionInfo | undefined;
  /** `state.actions.others.row` (row-level, minus the default). */
  others: TTableActionInfo[];
  /** `state.actions.rows` — empty when resolved with `withRows: false`. */
  rows: TTableActionInfo[];
  /** `RowActionsConfig.extra`, gated by each one's `enabled(row)`. */
  extra: TTableActionInfo[];
}

/**
 * A query selection as an action target — "every row matching the query":
 * its filter / search / index, minus the excluded rows (their identifiers,
 * built from `identifierFields`). `<AsTableActions>` hands it to an app's
 * own controls as `target`.
 */
export type ActionSelectionTarget = SelectionQuery & { exclude: Record<string, unknown>[] };

/**
 * What `state.actions.trigger` and `state.actions.href` act on. Without
 * `row`, `ids` or `target`, a row or rows action acts on the current
 * selection (`state.selection`): a query selection's target, else the
 * selected rows.
 */
export interface ActionTriggerOpts {
  /**
   * The row the action is triggered from. Its identifier (built from
   * `identifierFields`) is the default `ids`; a client-only action's
   * `onInvoke(row, pk)` and `href(row)` receive it.
   */
  row?: Record<string, unknown>;
  /**
   * The targeted rows' identifiers — `extractIdentifier(row,
   * identifierFieldsOf(state.tableDef.value))` per row. Default: `row`'s.
   */
  ids?: Record<string, unknown>[];
  /**
   * Run a row or rows action that takes a query target on every row
   * matching a query selection instead of on `ids` (one without a query
   * target is refused; a table action ignores it): the rows are counted, the
   * count is confirmed, and a set that changed before the run is confirmed
   * again.
   */
  target?: ActionSelectionTarget;
  /** The originating event, handed on with the result of the action. */
  event?: KeyboardEvent | MouseEvent;
  /**
   * Open the action's link (`state.actions.href`) in a new tab once its
   * `promptText` is confirmed, instead of running it — a navigate action's
   * mod- or middle-click. Nothing happens when it has no link, or on a
   * query `target` (a link carries no query).
   */
  newTab?: boolean;
}

/** Discriminated result returned by `state.actions.invoke`. Never throws. */
export type ActionResult =
  | {
      ok: true;
      kind: "backend";
      data: unknown;
      message?: string;
      /**
       * A query-targeted run (`InvokeOpts.target`): how many rows the query
       * matched, and the handler's `TDbActionTargetSummary` when it returned
       * one (a delegated action always does).
       */
      target?: { matched: number; summary?: TDbActionTargetSummary };
    }
  | { ok: true; kind: "navigate" }
  | { ok: true; kind: "custom"; dispatched: true }
  | { ok: true; kind: "remove"; data: TDbDeleteResult }
  | { ok: false; kind: "error"; error: ClientError | Error };

/** Reactive table-actions namespace exposed under `state.actions`. */
export interface TableActionsState {
  table: TTableActionInfo[];
  /** Includes the synthesised `__remove` when `rowDelete` is on. */
  row: TTableActionInfo[];
  rows: TTableActionInfo[];
  default: {
    table?: TTableActionInfo;
    /** Never the synthesised `__remove`. */
    row?: TTableActionInfo;
    rows?: TTableActionInfo;
  };
  /**
   * Per-level lists with the declared default removed. Pre-computed once per
   * `tableDef`/`rowDelete` change so per-row / per-render consumers don't
   * re-filter against the same default action on every read.
   */
  others: {
    table: TTableActionInfo[];
    row: TTableActionInfo[];
    rows: TTableActionInfo[];
  };
  /**
   * Flattened action list rendered by the per-row `<AsRowActions>` cell:
   * `[default?, ...others.row, ...rows]`. Same for every row — pre-built on
   * the state so per-row cells don't re-derive it.
   */
  cellRow: TTableActionInfo[];
  /**
   * Invoke an action. `pk` is an identifier object (or array for `'rows'`)
   * built from `preferredId`. Per `@atscript/db-client` invariant #11 the
   * server rejects bare scalars — even single-field PK tables send
   * `{ id: '...' }`.
   */
  invoke: (
    action: TTableActionInfo,
    pk?: Record<string, unknown> | Record<string, unknown>[],
    opts?: InvokeOpts,
  ) => Promise<ActionResult>;
  /**
   * Run `action` the way the stock action surfaces do — what a custom action
   * button calls (`invoke` asks nothing); the sequence: "Custom action
   * triggers" in the tables guide. Resolves with the run's result, or
   * `undefined` when nothing ran.
   */
  trigger: (
    action: TTableActionInfo,
    opts?: ActionTriggerOpts,
  ) => Promise<ActionResult | undefined>;
  /**
   * The link of `action` for `opts.row` / `opts.ids[0]` (default: the
   * selection), mapped through `state.resolveHref`: a navigate action
   * without an input form, or a client-only action's `href(row)`;
   * `undefined` otherwise and when disabled.
   */
  href: (
    action: TTableActionInfo,
    opts?: Pick<ActionTriggerOpts, "row" | "ids">,
  ) => string | undefined;
  /**
   * How many rows a query-targeted run of `action` would cover right now
   * (`client.countActionTarget` — a dry run, the handler does not run).
   * Resolves `undefined` when the count failed; that failure is settled as
   * the action's error result (`lastResult`, and the table's `action` event), as
   * when the action runs.
   */
  countTarget: (
    action: TTableActionInfo,
    target: ActionQueryTarget,
    event?: KeyboardEvent | MouseEvent,
  ) => Promise<number | undefined>;
  /** Set of action names with an in-flight invoke. */
  invoking: ShallowRef<Set<string>>;
  /** Latest result keyed by action name. */
  lastResult: ShallowRef<Map<string, ActionResult>>;
}

/** How rows are deleted: `rowDelete` of `<AsTable>` and `<AsWindowTable>`. */
export interface RowDeleteOpt {
  label?: string;
  icon?: string;
  /**
   * Confirmation prompt shown by the in-app `AsConfirmDialog` (driven by
   * `state.prompt()`) before invoking. Pass `""` to skip the prompt.
   */
  confirm?: string;
  intent?: TDbActionInfo["intent"];
}

/** What Enter does when the keyboard-nav handler sees it. */
export type EnterAction = "main-action" | "toggle-select" | "passthrough";

/**
 * Per-call options for the keyboard-nav handler / bridge. `mode` is the `select`
 * mode of the renderer, which its caller knows.
 */
export interface NavKeyOptions {
  enterAction?: EnterAction;
  mode?: SelectionMode;
  /**
   * With `"control"` Space selects the active row and Enter runs its main action
   * (it selects when there is none). Default `"row"`: both select.
   */
  selectOn?: SelectOn;
}

/** Pending request to run the main action, written by handleNavKey and click handlers. */
export interface MainActionRequest {
  row: Record<string, unknown>;
  absIndex: number;
  event: KeyboardEvent | MouseEvent;
}

/**
 * Options for `state.prompt()`. Title is fixed (`"Confirmation"`); only the
 * body text and the two button labels are tunable. `scope` styles the
 * confirm button — destructive prompts pass `"error"`, etc.
 */
export interface ConfirmOptions {
  /** Override the confirm button label. Default: `"Confirm"`. */
  confirmButton?: string;
  /** Override the cancel button label. Default: `"Cancel"`. */
  cancelButton?: string;
  /** Vunor scope applied to the confirm button. Default: `"primary"`. */
  scope?: ConfirmScope;
}

/**
 * A question the table has asked (`prompt`), in `confirmRequest` while it is open:
 * the confirm dialog shows it, and answers with `acceptPrompt` / `dismissPrompt`.
 */
export interface ConfirmRequest extends ConfirmOptions {
  message: string;
  /** Internal — the dialog never calls this directly; use accept/dismiss. */
  resolve: (ok: boolean) => void;
}

/** Internal pending-request shape held in `state.actionFormRequest`. */
export interface ActionFormRequest {
  action: TTableActionInfo;
  /** Identifier objects for the targeted rows (used by `$1`/`$N` substitution in dialog copy). */
  identifiers: Record<string, unknown>[];
  preferredId: readonly string[];
  /**
   * A query-targeted run: how many rows it covers (`identifiers` is empty
   * then). The dialog shows it in the title.
   */
  count?: number;
  /** Runs the action with the submitted input. Internal — `acceptActionForm` calls it. */
  run?: (input: unknown) => Promise<ActionResult | undefined>;
  /** Internal — the dialog never calls this directly; use accept/dismiss. */
  resolve: (input: unknown) => void;
}

/**
 * The action-form dialog's content (`state.actionForm`): the input form of
 * the request on show, loaded by the table.
 */
export interface ActionFormState {
  /** The request on show — `state.actionFormDisplay`, kept while the dialog leaves. */
  request: ActionFormRequest;
  /**
   * The targeted rows as the dialog names them, in `request.identifiers`
   * order: the key (`preferredId`'s values), shown with the label the table's
   * rows declare (`@ui.dict.label`, `TableDef.label`, arranged) when the
   * loaded row holds one — `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`.
   */
  identifierTexts: string[];
  /** `true` while the form loads. */
  loading: boolean;
  /** Why the form did not load, or `null`. */
  error: string | null;
  /** The form (`createFormDef` of the action's input type), once loaded. */
  def: FormDef | null;
  /** The form's reactive data container (`{ value }`) — `AsForm`'s `form-data`. */
  data: { value: Record<string, unknown> } | null;
  /** `true` while the submitted action runs — `AsForm`'s `loading`. */
  busy: boolean;
  /**
   * Why the last submit was refused — `AsForm`'s `errors`: the server's field errors by path,
   * else its message at form level (`__form`). The form stays open with what was typed.
   */
  errors: Record<string, string> | undefined;
  /**
   * The form's label (`@meta.label`), else the action's label; a
   * query-targeted run adds its row count (`"Approve · 120 rows"`).
   */
  title: string;
  /** The form's `@ui.form.submit.text`, else "Proceed". */
  submitText: string;
  /** The action's intent as a scope (`negative` → `"error"`, …) — for the submit button. */
  scope: ConfirmScope | undefined;
}

/**
 * Public bridge object exposed by `state.navBridge` (and by the slot prop
 * on `<AsTableRoot>`). Lets external `<input>`s drive table nav without
 * losing focus. Space, unmodified Home/End, and printable keys pass
 * through; modifier-arrow combinations are consumed.
 */
export interface TableNavBridge {
  onKeydown: (event: KeyboardEvent, opts?: NavKeyOptions) => void;
  activeIndex: Ref<number>;
  setActive: (absIndex: number) => void;
  clearActive: () => void;
}
import type {
  ClientFactory,
  ColumnDef,
  DistinctPager,
  FormDef,
  PaginationControl,
  SortControl,
  TableDef,
  ValueHelpInfo,
  ValueHelpTextOptions,
  ValuePickerMode,
  ValueText,
} from "@atscript/ui";
import type { PresetSource } from "./presets";
import type {
  FilterCondition,
  AspectMask,
  AsPresetEntryRow,
  CellTextOptions,
  ColumnWidthsMap,
  ConfigTab,
  ConfirmScope,
  DroppedFields,
  FieldFilters,
  GroupingTotal,
  PeriodClock,
  PresetAspect,
  PresetCapabilities,
  PresetSnapshot,
  RowActionsConfig,
  RowActionsPolicy,
  SelectionMode,
  SelectionQuery,
  SystemPreset,
  SystemPresetInput,
  TableGrouping,
  TableGroupingInput,
  TableCharts,
  TableStateMethods,
  TTableActionInfo,
} from "@atscript/ui-table";

/**
 * Turns on the presets of a table: `preset` of `<AsTableRoot>` or `useTable`. Without it there are
 * none.
 */
export type PresetConfig = PresetOptions & PresetSource;

/** What `preset` says beside the place of the presets. */
export interface PresetOptions {
  /** Per-table identifier — scopes preset rows under `(app, tableKey)`. */
  tableKey: string;
  /** The name of the app the presets belong to. Default: the one the app provides. */
  app?: string;
  /** Presets the app itself brings along (`sys:*`); they are not stored. */
  systemPresets?: SystemPresetInput[];
  /**
   * App-declared aspect set — render gate for picker checkboxes / dialog
   * badges + capture filter. Default `['columns','filters','filterOps','sorters']`, on a table
   * that starts with a `grouping` `'grouping'` too.
   * Add `'itemsPerPage'` for paginated tables; drop any aspect this app doesn't use.
   */
  aspects?: PresetAspect[];
  /**
   * Aspects a SYSTEM preset owns. Intersected with `aspects`; defaults to all
   * of them. Narrow it to e.g. `['filterOps']` when system presets are
   * filter-only views that must not reset the user's columns, displayed
   * filters, sorters or page size.
   */
  systemAspects?: PresetAspect[];
  /**
   * Opt-in localStorage overlay for the user's in-flight tweaks (default
   * `false`). Persists `columns` / `filters` / `sorters` / opt-in
   * `itemsPerPage`; `filterOps` / `searchTerm` / pagination are NOT persisted.
   */
  persistDrafts?: boolean;
  /**
   * Identity the draft is stored under — pass the signed-in user's id
   * whenever `persistDrafts` is on, so a shared browser never restores the
   * previous user's draft. Omitted: one unscoped key, shared by every user of
   * the browser.
   */
  draftScope?: MaybeRefOrGetter<string | undefined>;
}

/**
 * Which request for rows failed: the first one, a query, one for more rows (`"queryNext"`, or
 * `"loadRange"` in a window table), or a silent refresh (`"refresh"`), which leaves the rows shown.
 */
export type QueryErrorKind = "initial" | "query" | "queryNext" | "loadRange" | "refresh";

/** What failed: a request for rows, or `"dialog"`, the loading of a dialog's code. */
export type AsTableErrorKind = QueryErrorKind | "dialog";

/**
 * Tri-state for the multi-select header checkbox, measured against the rows
 * the header acts on: the loaded rows in `<AsTable>`, every row in
 * `<AsWindowTable>` (which shows the control only once all rows are loaded).
 */
export type SelectAllState = "none" | "some" | "all";

/**
 * What toggles a row's selection by pointer (`selectOn` of `<AsTable>` /
 * `<AsWindowTable>`): `"row"` — a click anywhere on the row (the default);
 * `"control"` — only the row's checkbox, a row click just moves the active
 * row. By keyboard Space toggles the active row in both; Enter does too with
 * `"row"`, and runs the row's main action with `"control"`.
 */
export type SelectOn = "row" | "control";

/**
 * Context handed to the per-row hooks of `<AsTable>` (`rowSelectable`,
 * `rowClass`, `rowAttrs`).
 */
export interface RowHookContext {
  /** Position of the row in the rows the renderer is currently rendering. */
  index: number;
  /**
   * Whether the row's pk is in `state.selectedRows` right now. A getter —
   * reading it subscribes that hook call to the selection, so predicates
   * that ignore it are not re-run when the selection changes.
   */
  readonly selected: boolean;
}

/**
 * Per-row selectability predicate. Return `false` — or a string, which is
 * surfaced as the disabled reason on the selection control — to make the row
 * not selectable; `true` (or omitting the prop) keeps it selectable.
 */
export type RowSelectableHook = (
  row: Record<string, unknown>,
  ctx: RowHookContext,
) => boolean | string | undefined | void;

/** Extra classes for the row element. */
export type RowClassHook = (
  row: Record<string, unknown>,
  ctx: RowHookContext,
) => string | string[] | Record<string, boolean> | undefined;

/**
 * Extra attributes for the row element. The framework's own `id`, `role`,
 * `aria-*`, `data-*`, `class` and `style` always win.
 */
export type RowAttrsHook = (
  row: Record<string, unknown>,
  ctx: RowHookContext,
) => Record<string, unknown> | undefined;

/** Normalised {@link RowSelectableHook} verdict. */
export interface RowSelectableVerdict {
  ok: boolean;
  /** Disabled reason, when the predicate returned a string. */
  reason?: string;
}

/** Controls which sections appear in the column header dropdown menu. */
export interface ColumnMenuConfig {
  sort?: boolean;
  filters?: boolean;
  hide?: boolean;
  /**
   * Show the entries of the width: "Fit width" where columns can be resized, and "Reset width" when
   * the column's `w !== d`.
   */
  resetWidth?: boolean;
}

/**
 * What the table left out because it names a field outside the columns this
 * caller can use — a field hidden from their role, or gone from the schema.
 * The table reports it (`onFieldsDropped`, the `fields-dropped` event) once per
 * apply, only when something was dropped. `fields` lists the unavailable paths; the other
 * lists hold the dropped entries themselves.
 *
 * - `"preset"` — a preset applied (picker switch, reset, raw snapshot, and
 *   the bootstrap default with the local draft laid over it).
 * - `"url"` — a restored URL (deep link, shared link, Back/Forward). Its
 *   dropped filter pieces are listed in `residual`, as whole expressions.
 * - `"model"` — the `grouping` the app gave the table, or the levels and totals it
 *   gave a part of it.
 *
 * Other state written straight to the model is not reported: the query leaves such
 * fields out (a dev-mode warning names them once).
 */
export interface DroppedFieldsReport extends DroppedFields {
  source: "preset" | "url" | "model";
  /** The preset whose apply dropped the entries (`"preset"`). */
  presetId?: string;
}

/** The totals a table can show. */
export interface OfferedTotals {
  /** The first one of each field, and the number of rows. */
  defaults: GroupingTotal[];
  /** These, then all the others. */
  all: GroupingTotal[];
}

/**
 * What the parts of a table with groups and totals (`createTableGroups`, `createTableTotals`) read
 * of it. They send their queries themselves, also while the rows are not asked for (`queryRows`).
 *
 * @internal
 */
export interface GroupedSource {
  /** The app gave the table a grouping, and there is a server. */
  isOn: ComputedRef<boolean>;
  /** The rows come from a server, which may be able to total them. */
  hasServer: boolean;
  /** Tells a developer, once, why a table without groups has none. */
  explain: () => void;
  /**
   * Asks for the definition of the table again, if that could not be loaded: `true`. What is shown
   * then loads by itself.
   */
  reload: () => boolean;
  offered: ComputedRef<OfferedTotals>;
  /** There is a grouping, and nothing the first query of the rows waits for is missing. */
  ready: ComputedRef<boolean>;
  /** `blockQuery`: nothing is asked for, and what there is stays. */
  isHeld: ComputedRef<boolean>;
  /** The rows are searched, and the server has no totals for that: nothing is asked for. */
  hasNoTotals: ComputedRef<boolean>;
  /** Something of it is on its way. */
  waiting: ComputedRef<boolean>;
  /**
   * The filter, search and index of the rows; `without` the user's filter on this field, or with
   * `instead` in its place. What the address has on the field and no condition can say counts then.
   */
  scope: (without?: string, instead?: readonly FilterCondition[]) => SelectionQuery;
  /** All rows of the page: those of `forceFilters`, without anything the user has chosen. */
  base: () => SelectionQuery;
  clock: ComputedRef<PeriodClock>;
  /** The models a user changes by typing: such a change waits for the next one. */
  typed: () => readonly unknown[];
  /**
   * Says that the change of a filter or of the grouping just made is a finished decision, such as a
   * click: the rows and all parts load for it at once, with a change that still waits. Writes
   * nothing and, without a change, asks for nothing.
   */
  settle: () => void;
  /** Counts the calls of {@link settle}. */
  settled: ShallowRef<number>;
  /** A URL is being restored: its changes do not wait. */
  isRestoring: () => boolean;
  /**
   * Counts the refreshes, and those that show it. `since`: the last one is only for what is missing
   * or was read before this time; with `DEVICE_ONLY` for what is from the device.
   */
  refreshes: ShallowRef<{ all: number; loud: number; since?: number }>;
  resolve: (input: TableGroupingInput) => TableGrouping;
  /** Reports what this table does not have of `input`, once. */
  report: (input: TableGroupingInput) => void;
  /** How many charts on the page have which `name`. */
  chartNames: ShallowRef<ReadonlyMap<string, number>>;
  aggregate: (
    query: AggregateQuery,
    options: { signal: AbortSignal },
  ) => Promise<Record<string, unknown>[]>;
  reportError: (error: Error, kind: QueryErrorKind) => void;
  /** Goes to an address of the app or of the web, as an action of the table does. */
  goTo: (address: string) => void;
}

/**
 * How `applyUrlQuery` treats filters and sorters the URL does not mention.
 */
export interface ApplyUrlQueryOptions {
  /**
   * Overrides what the URL itself decides (see `applyUrlQuery`): `"merge"`
   * falls back to the table's starting values, `"replace"` clears them.
   */
  mode?: "merge" | "replace";
}

/**
 * The value pickers of a table's filters (`state.valuePickers`) — what every
 * filter UI, stock or custom, reads to offer a column's picker: which picker,
 * the dictionaries this table's server declined, the distinct values' pager
 * and the column a picker works with. What it learns
 * (declines, cached pages, loaded options) is dropped when the table's
 * definition reloads.
 */
export interface TableValuePickers {
  /**
   * The picker `column` offers (`valuePickerMode` of its {@link boundColumn},
   * with the dictionaries this table's server declined): `"dictionary"`,
   * `"options"`, `"distinct"`, or `undefined` — typed conditions only. A
   * `select`-typed dictionary column turns to `"options"` once its values
   * load. Reactive.
   */
  mode: (column: ColumnDef) => ValuePickerMode | undefined;
  /**
   * A read of `info`'s dictionary failed with `err`: a 4xx (not readable for
   * this caller) declines its picker in this table — `mode` turns to the
   * next one or none — until the table reloads. Anything else is no verdict.
   */
  decline: (info: ValueHelpInfo, err: unknown) => void;
  /**
   * The pager over `column.distinct`'s values (`createDistinctPager`) in this
   * table's `forceFilters`, through its client factory — one per column, so
   * every picker of the column shares its cached first page.
   */
  distinctPager: (column: ColumnDef) => DistinctPager;
  /**
   * The column a picker of `column` works with: a column that lists its
   * dictionary (`listsDictionary` — bound, typed `select`, no options of its
   * own) with the dictionary's values (in the binding's scope) as `options`
   * and no binding, once they load; `column` itself while they load, when
   * the read fails or when there are more than `VALUE_HELP_OPTIONS_CAP`.
   * Reactive: the first read starts the load (in the browser only). Word
   * chips with `column`, as the cells do.
   */
  boundColumn: (column: ColumnDef) => ColumnDef;
  /**
   * `column` as its filter reads and words values. Another one only for an
   * amount stored in the smallest unit whose currency stands in another field
   * (`@db.amount.minor.ref`): with the digits (`minorDigits`) of the currencies
   * the table shows, when these have the same — the currency field allows no
   * others, or the table is filtered by one. Without them no amount can be
   * typed (`columnFilterConditions`: "is empty" and "is not empty" alone, and no
   * picker). Pass it to `parseColumnFilterInput` and `formatColumnCondition`.
   * Reactive.
   */
  filterColumn: (column: ColumnDef) => ColumnDef;
  /**
   * Which of `values` the dictionary of `info` has, as text (`"7"` for `7`). Rejects when it cannot
   * be read.
   */
  knownCodes: (info: ValueHelpInfo, values: readonly unknown[]) => Promise<Set<string>>;
}

/**
 * A cell's `@ui.table.classes` / `@ui.table.styles` / `@ui.table.attr`
 * (static or `@ui.table.fn.*`) as attributes of its element: `class`, `style` and every
 * other. (`class` is typed as `HTMLAttributes["class"]`, which every Vue 3
 * exports; `ClassValue` needs Vue 3.5.29.)
 */
export type CellBindings = {
  class?: HTMLAttributes["class"];
  style?: StyleValue;
} & Record<string, unknown>;

/**
 * The state of a table and what changes it. Arrays and objects are replaced as a whole: write a
 * new one, a change inside one is not seen.
 */
export interface ReactiveTableState extends TableStateMethods {
  tableDef: ShallowRef<TableDef | null>;
  /** True while the table metadata (TableDef) is being loaded. */
  loadingMetadata: Ref<boolean>;
  columnNames: ShallowRef<string[]>;
  columns: ComputedRef<ColumnDef[]>;
  allColumns: ShallowRef<ColumnDef[]>;
  /**
   * Per-column widths keyed by column path; always populated for every column.
   * Each entry: `{ w: currentRenderedWidth, d: defaultWidth }`. Writers replace
   * the map (a new object), never an entry in place. Default is the
   * `@ui.table.width` annotation when present, otherwise derived from the type,
   * `@expect.maxLength` and the header label (see `computeDefaultColumnWidth`).
   * A renderer's own `columns` (of `<AsTable>` or `useTableRenderer`)
   * sets the default from its own `label` and `width` while it is shown.
   */
  columnWidths: Ref<ColumnWidthsMap>;
  /**
   * The app-authored `forceFilters` scope, read live. For chrome such as a
   * "scoped to ..." badge.
   */
  forceFilters: ComputedRef<FilterExpr | undefined>;
  /** The app-authored `forceSorters`, read live (empty when none). */
  forceSorters: ComputedRef<SortControl[]>;
  /**
   * The IANA time zone the table reads dates in (`undefined` = the browser's):
   * the `timeZone` option, else the cell locale's. The cells' dates, date
   * filters, their chips and their inputs all follow it.
   */
  timeZone: ComputedRef<string | undefined>;
  filterFields: ShallowRef<string[]>;
  filters: ShallowRef<FieldFilters>;
  /**
   * Residual filter conditions — AND-ed Uniquery conjuncts the field-filter
   * model cannot hold (a cross-field `$or`, a second range on one field, …).
   * AND'd after `filters` into every query, carried through the URL, shown
   * as "custom filter" chips by `<AsFilters>`. Replace wholesale (or use
   * `setResidualFilters` / `removeResidualFilter`); `resetFilters()`
   * clears them. Not saved in presets.
   */
  residualFilters: ShallowRef<FilterExpr[]>;
  sorters: ShallowRef<SortControl[]>;
  /**
   * The groups and totals of a table with totals: a model, replaced as a whole. `null` while the
   * table has none, and until its definition is loaded. It is always whole and names only what this
   * user and the database have. A change of it asks for new totals by itself; the rows stay.
   */
  grouping: Ref<TableGrouping | null>;
  /**
   * What the user has chosen in the charts with a `name`: a model, replaced as a whole. A chart that
   * is as at its start has no entry, and one that does not offer an entry leaves it alone. It is
   * part of the address and of saved views; a change asks for no rows.
   */
  charts: ShallowRef<TableCharts>;
  /** The columns the table can be grouped by; empty on a table without a grouping. */
  dimensions: ComputedRef<ColumnDef[]>;
  /** The columns that can have a total (`totalFnsOf`: which); empty on a table without a grouping. */
  measures: ComputedRef<ColumnDef[]>;
  /** @internal What the parts with groups and totals read of the table. */
  grouped: GroupedSource;
  results: ShallowRef<Record<string, unknown>[]>;
  /**
   * `results` in the order a paginated renderer shows them — `applyLocalSort`
   * applied. `getActiveRow()` reads it, so a paginated renderer renders it
   * for its row indexes to match.
   */
  renderedResults: ComputedRef<Record<string, unknown>[]>;
  /** Absolute index where `results[0]` sits. */
  resultsStart: Ref<number>;
  /** Universal cache of every loaded row keyed by absolute index. */
  windowCache: ShallowRef<Map<number, Record<string, unknown>>>;
  /** Block firstIndex values currently being fetched by `loadRange`. */
  windowLoading: ShallowRef<Set<number>>;
  /** Absolute index at the top of a windowed renderer's viewport. */
  topIndex: Ref<number>;
  /** Number of fixed-pool rows a windowed renderer is displaying. */
  viewportRowCount: Ref<number>;
  /**
   * Nav-only viewport row count (standalone `<AsTable>` writes this so
   * PageUp/PageDown step by the visible row count). Window mode keeps
   * writing `viewportRowCount`; `pageStep()` reads `max(viewportRowCount,
   * navViewportRowCount, 10) - 1`.
   */
  navViewportRowCount: Ref<number>;
  querying: Ref<boolean>;
  /**
   * `true` while there is nothing to say about the rows: a query runs, or the first one
   * waits for the table definition, the URL or the presets. Show it as loading, not as an
   * empty table.
   */
  loading: ComputedRef<boolean>;
  queryingNext: Ref<boolean>;
  /** Rows the query matches. While `totalCountKnown` is `false`: at least that many. */
  totalCount: Ref<number>;
  /**
   * `false` when the source reports no total (`/meta` `crud` without `pages`) and rows
   * follow the loaded ones: `totalCount` then counts the loaded ones and one more, so paging
   * goes on. `true` again once the last row is reached.
   */
  totalCountKnown: Ref<boolean>;
  loadedCount: ComputedRef<number>;
  pagination: Ref<PaginationControl>;
  queryError: Ref<Error | null>;
  metadataError: Ref<Error | null>;
  /**
   * The last failed request, with its `kind`, for a message to the user: a new
   * object for each failure, also when the error is the same one. A later success
   * does NOT clear it. Of silent refreshes that fail one after the other only the first is here,
   * until rows load again or a query that is not silent runs.
   */
  lastError: Ref<{ error: Error; kind: QueryErrorKind } | null>;
  /**
   * When the loaded rows were read (`at`, in milliseconds), and whether they could not be read again
   * without a connection or come from the device (`isOld`). `undefined` without rows.
   */
  rowsAge: ComputedRef<DataAge | undefined>;
  mustRefresh: Ref<boolean>;
  searchTerm: Ref<string>;
  /**
   * Runtime "preserve search relevance" flag (a model — read/write). While
   * `true` AND `searchTerm` is non-empty, user `sorters` are omitted from the
   * query so the backend's relevance ranking survives; `forceSorters` still
   * apply and `sorters` itself is never mutated (suppression is query-time
   * only). Any write to `sorters` during an active search flips this to
   * `false` for the current search session; a new session (empty →
   * non-empty `searchTerm`) resets it to the configured default.
   */
  ignoreSortersWhenSearched: Ref<boolean>;
  configDialogOpen: Ref<boolean>;
  configTab: Ref<ConfigTab>;
  /**
   * The tabs of the settings, in order. `showConfigDialog` writes them; without the tab that is open
   * they are those that go with it.
   */
  configTabs: Ref<readonly ConfigTab[]>;
  /**
   * The selected rows, each as `rowValueFn` gives it: the row itself without one. A refresh of the
   * rows puts the new ones in, unless the selection persists.
   */
  selectedRows: ShallowRef<unknown[]>;
  selectedCount: ComputedRef<number>;
  /** The value a selected row is held as: the row itself, or what the app's function gives. */
  rowValueFn: (row: Record<string, unknown>) => unknown;
  /**
   * Every loaded row (`windowCache`) keyed by its `rowValueFn` value.
   * Computed lazily and memoised per cache instance, so resolving scalar
   * selections costs one map build per fetch, not one per read.
   */
  rowByValue: ComputedRef<ReadonlyMap<unknown, Record<string, unknown>>>;
  /**
   * The row behind a selection value: for an object, the loaded row with the
   * same key, else the object itself; a scalar (a `rowValueFn` returning the
   * PK) is looked up in {@link rowByValue} — `undefined` when that row is not
   * loaded.
   */
  rowOf: (value: unknown) => Record<string, unknown> | undefined;
  /**
   * The loaded rows of the current selection, in selection order — selected
   * values whose row is not loaded are left out. The toolbar's bulk action
   * gate reads the rows' `$actions` / `$disabledReasons` from here.
   */
  selectedRowObjects: ComputedRef<Record<string, unknown>[]>;
  /**
   * The factory the table builds its dictionaries' clients with (the
   * `clientFactory` option; `undefined` for the app-wide one): its texts
   * (`valueText`) and its filter pickers read through it, and the context's
   * `clientFactory` is this one.
   */
  clientFactory?: ClientFactory;
  /**
   * The dictionary text of a code in `column`, to show with it
   * (`arrangeText(code, text, arrangement)`): on a column bound to a
   * dictionary (`@db.rel.FK` or `@ui.valueHelp`) whose binding declares a
   * label (`@ui.valueHelp.label`, else the dictionary's `@ui.dict.label`), the
   * dictionary row's — read by key, one batched request per dictionary, and
   * cached (`valueHelpText`). `undefined` while it loads or when there is
   * none: the code shows alone. `opts.peek`: only a text already read, asking
   * nothing — the filter dialog's draft chips. Reactive: a render reading it
   * updates when the text arrives. The cells read it (where a
   * `@ui.valueLabel` sibling in the row wins — `formatCellText`).
   */
  valueText: (
    column: Pick<ColumnDef, "valueHelpInfo">,
    value: unknown,
    opts?: Pick<ValueHelpTextOptions, "peek">,
  ) => ValueText | undefined;
  /**
   * Loads the dictionary texts {@link valueText} reads for the codes of
   * `rows` in `columns` — batched; resolves once they are known, never
   * rejects unless `isStrict`: then with the error of a read that failed. The
   * export awaits it so, per page. The table runs it for every page
   * or range that lands: on the stock cells' columns, and on a
   * `@ui.table.component` column once its cell has read a text
   * ({@link valueText} but a `peek`, {@link cellText}, {@link cellItems}; not
   * {@link textOptions}).
   */
  loadValueTexts: (
    columns: readonly ColumnDef[],
    rows: readonly Record<string, unknown>[],
    options?: { isStrict: boolean },
  ) => Promise<void>;
  /**
   * How the table words its values (`CellTextOptions`): the cell locale's
   * language, the table's {@link timeZone}, the app's UI texts (`t`) and the
   * dictionary texts {@link valueText} reads — what the filter chips, the date
   * pills and the export (`resolveExportValue`) read, and the cells
   * ({@link cellText}) word alike. A custom filter or export passes it the
   * same way. Reactive.
   */
  textOptions: ComputedRef<CellTextOptions>;
  /**
   * The text the stock cells show for `column` of `row` (`formatCellText`):
   * the value's words (`displayValue`: option labels, `Yes` / `No`, the code
   * with its `@ui.valueLabel` sibling's or {@link valueText}), numbers with
   * their currency / scale / unit and dates in the cell locale and the
   * table's {@link timeZone} — with {@link textOptions}. Reactive.
   */
  cellText: (row: Record<string, unknown>, column: ColumnDef) => string;
  /**
   * The texts of an array cell's items, as the stock array and union cells
   * show them as chips (`formatCellItems`); `undefined` unless the value is a
   * non-empty array of strings, numbers and booleans. Reactive.
   */
  cellItems: (row: Record<string, unknown>, column: ColumnDef) => string[] | undefined;
  /**
   * The attributes for the element of `column`'s cell in `row`: its `@ui.table.classes` / `@ui.table.styles` / `@ui.table.attr`,
   * a `@ui.table.fn.*` one called with `{ row, ctx: { searchTerm, filters,
   * sorters, rowIndex }, t }` (`index` is `rowIndex`: the row's position as
   * the renderer renders it). A frozen empty object for a column without
   * any. Reactive.
   */
  cellBindings: (row: Record<string, unknown>, column: ColumnDef, index: number) => CellBindings;
  /**
   * The status of the cells, a function per column path: `cellStatus` of
   * `<AsTable>` / `<AsWindowTable>`, which write it.
   */
  cellStatusMap: Ref<CellStatusMap | undefined>;
  /**
   * What the table's `cellStatus` says of `column` in `row`: the status the stock
   * cells show, for a cell of your own. `undefined` without one, and when the
   * function throws. Reactive.
   */
  cellStatus: (
    row: Record<string, unknown>,
    column: Pick<ColumnDef, "path">,
  ) => UiStatusInfo | undefined;
  /**
   * The columns whose cells open a quick view of the record they name: `quickView` of `<AsTable>` /
   * `<AsWindowTable>`, which write it.
   */
  quickViewMap: Ref<QuickViewMap | undefined>;
  /** The value pickers of the table's filters — see {@link TableValuePickers}. */
  valuePickers: TableValuePickers;
  /**
   * Whether a request with `conditions` on the field at `path`, and all else as it is, is short
   * enough: a query travels in the address of the request.
   */
  fitsRequest: (path: string, conditions: FilterCondition[]) => boolean;
  /**
   * The fields whose filters are too long for the address of the page. They filter the table, and
   * a link to it lacks them.
   */
  urlLeftOut: ShallowRef<string[]>;
  /**
   * Map a navigate action's interpolated href before it is used as an
   * anchor's `href` attribute or a mod/middle-click `window.open` target —
   * e.g. `router.resolve(url).href` for apps served under a base path.
   * Identity when not configured, and for an address that is no path of the app
   * (`https://…`, `//…`, `mailto:`). A plain click goes there, too, when the
   * browser loads the page; the Client's `navigate` hook gets the raw path.
   */
  resolveHref: (url: string) => string;
  /**
   * Whether rows can be deleted. The renderer writes it: `rowDelete` of
   * `<AsTable>` / `<AsWindowTable>`. While it is on, the row actions have a
   * `__remove` one.
   */
  rowDelete: Ref<boolean | RowDeleteOpt>;
  /**
   * Which actions the rows of this screen offer: `rowActions` of
   * `<AsTableRoot>`, which writes it. `<AsRowActions>` goes by it wherever it
   * stands in the table; its own `actions` win.
   */
  rowActions: Ref<RowActionsConfig | undefined>;
  /**
   * Whether requests ask which actions each row allows (`?$actions=true`).
   * `<AsTable>` / `<AsWindowTable>` turn it on while they show the actions of the
   * rows (`rowActionsColumn`) and the table has at least one. Then the server
   * sends per-row
   * `$actions: string[]` (plus `$disabledReasons` from servers that give
   * reasons) so the action surfaces hide server-disabled actions — or show
   * them disabled with the reason, when the server gave one.
   */
  includeActions: Ref<boolean>;
  /**
   * Whether `pk` is selected, in any mode: the renderer keeps `selectedRows`
   * empty with `select="none"`.
   */
  isPkSelected: (pk: unknown) => boolean;
  /**
   * Which rows can be selected: `rowSelectable` of `<AsTable>` /
   * `<AsWindowTable>`, which write it. Whatever selects rows goes by it.
   */
  rowSelectable: Ref<RowSelectableHook | undefined>;
  /**
   * Normalised `rowSelectable` verdict for one row. `index` is the row's
   * position in what the renderer renders (absolute in window mode).
   */
  isRowSelectable: (row: Record<string, unknown>, index: number) => RowSelectableVerdict;
  /** The subset of `rows` the `rowSelectable` predicate lets through. */
  selectableRows: (rows: readonly Record<string, unknown>[]) => Record<string, unknown>[];
  /** How many of `rows` the `rowSelectable` predicate lets through. */
  selectableCount: (rows: readonly Record<string, unknown>[]) => number;
  /**
   * Add every eligible row in `rows` to the selection. Nothing already
   * selected is dropped — rows outside `rows`, and an ineligible row that is
   * already picked, stay. `indexOf` maps a position in `rows` to the index
   * the `rowSelectable` predicate sees — windowed callers pass it because
   * their rows come from a cache keyed by absolute index.
   */
  selectAll: (
    rows: readonly Record<string, unknown>[],
    indexOf?: (position: number) => number,
  ) => void;
  /**
   * Remove every eligible row in `rows` from the selection. Selections
   * outside `rows` stay, and so does a picked row the `rowSelectable`
   * predicate rejects.
   */
  deselectAll: (rows: readonly Record<string, unknown>[]) => void;
  /**
   * The header checkbox's action over `rows`: deselect them when every
   * eligible one is selected, otherwise select them. In a query selection
   * a fully selected `rows` ends it. `indexOf` as in `selectAll`.
   */
  toggleAll: (
    rows?: readonly Record<string, unknown>[],
    indexOf?: (position: number) => number,
  ) => void;
  /**
   * The header checkbox's tri-state over `rows` — the rows `toggleAll` acts
   * on, with the same `indexOf`: `"all"` once every eligible one is
   * selected, `"none"` while none is (never in a query selection, which
   * also covers unloaded rows), else `"some"`. Ineligible rows and picks
   * outside `rows` do not count. Without `rows` — `toggleAll()` too — the
   * loaded rows: the window cache by absolute index in window mode, else
   * {@link renderedResults}; that count is memoised (`loadedEligiblePks`,
   * `loadedSelectedCount`).
   */
  selectAllState: (
    rows?: readonly Record<string, unknown>[],
    indexOf?: (position: number) => number,
  ) => SelectAllState;
  /**
   * Empty the selection — every pk, whether or not its row is loaded or
   * eligible. The header checkbox only ever acts on loaded rows; this is the
   * real clear. Ends a query selection too.
   */
  clearSelection: () => void;
  /**
   * The symbolic "every row matching the query" selection, or `null` while
   * the selection is the explicit `selectedRows`. A model of
   * `<AsTableRoot>`. While set, `selectedRows` is empty, row toggles edit `excluded`, `isPkSelected` is "not excluded"
   * and `selectedCount` is `total − excluded.length`. Dropped (with a
   * `selection-reset` `{ reason: "scope" }`) as soon as the filter, search
   * or index changes — sorting, columns, paging and scrolling keep it. A
   * successful query-targeted action clears it.
   */
  querySelection: Ref<QuerySelection | null>;
  /** The selection as one value, in either mode — see {@link TableSelection}. */
  selection: ComputedRef<TableSelection>;
  /**
   * Whether every row that matches the query can be selected at once:
   * `selectAllMatching` of `<AsTableRoot>`, which writes it (default `false`).
   */
  allowSelectAllMatching: Ref<boolean>;
  /**
   * The `select` mode of the renderer (`<AsTable>` / `<AsWindowTable>`), which
   * writes it. Default `"none"`.
   */
  selectMode: Ref<SelectionMode>;
  /**
   * `rowValueFn` values of the LOADED rows the `rowSelectable` predicate
   * lets through — the set "all rows on this page" covers (every cached row
   * in window mode), in the order shown.
   */
  loadedEligiblePks: ComputedRef<unknown[]>;
  /** How many of `loadedEligiblePks` are selected. */
  loadedSelectedCount: ComputedRef<number>;
  /**
   * Whether "Select all N matching" can be offered: `allowSelectAllMatching`
   * ∧ `selectMode === "multi"` ∧ a server-backed table (no custom query
   * function, not local mode) ∧ more matching rows than loaded ones
   * ∧ at least one `'rows'` action that takes a query target and that
   * `rowActions` does not leave out.
   */
  canSelectAllMatching: ComputedRef<boolean>;
  /**
   * Whether to offer "Select all N matching" now: {@link canSelectAllMatching},
   * no query selection held, and every loaded eligible row selected. The
   * stock selection banner shows its offer exactly then.
   */
  selectAllOffer: ComputedRef<boolean>;
  /**
   * Select every row matching the current query (filter, search, index —
   * force filters and custom filter conditions included). A no-op unless
   * {@link canSelectAllMatching}.
   */
  selectAllMatching: () => void;
  /** Column currently open in the filter dialog (null when closed). */
  filterDialogColumn: Ref<ColumnDef | null>;

  /** Absolute index of the keyboard-active row. -1 = nothing active. */
  activeIndex: Ref<number>;
  /**
   * Whether the active renderer caps `activeIndex` by the loaded row count
   * (`"pagination"`, default — only DOM-rendered rows are navigable) or by
   * the backend total (`"window"`, set by `<AsWindowTableBase>` on mount —
   * unloaded rows still navigable, the windowed renderer fetches them in).
   */
  navMode: Ref<"pagination" | "window">;
  /**
   * The currently-active row, resolved correctly for the current nav mode
   * (page-relative into {@link renderedResults} in pagination — the order
   * the page shows, a local sort applied — absolute via `dataAt` in window).
   * `undefined` when no row is active (`activeIndex < 0`).
   */
  getActiveRow: () => Record<string, unknown> | undefined;
  /** True when at least one of `<AsTableRoot>` / `<AsTable>` / `<AsWindowTable>` has a `main-action` listener bound. */
  hasMainActionListener: Ref<boolean>;
  /** Build a deterministic DOM `id` for the row at `absIndex` (per-state UID). */
  rowId: (absIndex: number) => string;

  /** Set the active-row index (clamped to `[-1, totalCount - 1]`). */
  setActive: (absIndex: number) => void;
  /** Reset the active-row index to `-1`. */
  clearActive: () => void;
  /**
   * Toggle selection of the active row's PK in `selectedRows`. No-op in
   * `select="none"` and on a row the `rowSelectable` predicate rejects.
   */
  toggleActiveSelection: (mode: SelectionMode) => void;
  /**
   * Toggle `row`'s selection in `mode` — a click on a row or its checkbox.
   * `index` is the row's position in what the renderer renders (absolute in
   * window mode), as the `rowSelectable` predicate sees it. No-op in
   * `"none"` and on a row the predicate rejects; in a query selection it
   * edits `excluded`.
   */
  toggleRow: (row: Record<string, unknown>, index: number, mode: SelectionMode) => void;
  /** Ask for the main action of the active row, as Enter and a double click do. */
  requestMainAction: (event: KeyboardEvent | MouseEvent) => void;
  /** Translate a keyboard event into the appropriate downstream mutations. */
  handleNavKey: (event: KeyboardEvent, opts?: NavKeyOptions) => void;
  /** Register a main-action callback; returns a one-shot disposer. */
  registerMainActionListener: (cb: (req: MainActionRequest) => void) => () => void;

  /** Server-declared actions + UI-side `__remove`, with `invoke`/`invoking`/`lastResult`. */
  actions: TableActionsState;

  /**
   * The question the confirm dialog asks now; `null` while there is none.
   * `prompt()`, `acceptPrompt()` and `dismissPrompt()` write it, nothing else
   * should.
   */
  confirmRequest: Ref<ConfirmRequest | null>;
  /**
   * The prompt request the dialog SURFACE renders: the last non-null
   * `confirmRequest`, retained after it is answered so the copy survives the
   * exit animation. Internal — used by the dialog.
   */
  confirmDisplay: Ref<ConfirmRequest | null>;
  /**
   * Open the in-app confirm dialog with `message` as the body. Resolves
   * `true` on accept, `false` on cancel/dismiss. Public — consumers can
   * reuse this for their own confirmation flows; the dialog is rendered
   * once by `<AsTableRoot>` (or a swap-in via `controls.confirmDialog`).
   * Without a dialog (nothing reads `confirmRequest`) it resolves `false`.
   *
   * ```ts
   * const ok = await state.prompt("Discard changes?", { scope: "error" });
   * if (ok) discard();
   * ```
   */
  prompt: (message: string, opts?: ConfirmOptions) => Promise<boolean>;
  /** Resolve the active prompt with `true`. Internal — used by the dialog. */
  acceptPrompt: () => void;
  /** Resolve the active prompt with `false`. Internal — used by the dialog. */
  dismissPrompt: () => void;
  /**
   * Clear `confirmDisplay` once the dialog surface has left (bound to the
   * content's `after-leave`). A no-op while a prompt is pending. Internal.
   */
  releaseConfirm: () => void;

  /**
   * Currently pending action-form request — `null` when no form is open.
   * Writes are owned by `requestActionInput()` / `acceptActionForm()` /
   * `dismissActionForm()`; consumers should not mutate directly.
   */
  actionFormRequest: Ref<ActionFormRequest | null>;
  /**
   * The form request the dialog SURFACE renders: the last non-null
   * `actionFormRequest`, retained after it is answered so the title, id chips
   * and form survive the exit animation. Internal.
   */
  actionFormDisplay: Ref<ActionFormRequest | null>;
  /**
   * The action-form dialog's content: the request on show
   * ({@link actionFormDisplay}) with its input form, loaded by the table —
   * `loading`, `error`, `def`, `data`, `title`, `submitText`, `scope`. A
   * request superseded while its form loads never shows it. `null` while no
   * form is on show. A `controls.actionFormDialog` renders it and answers
   * with `acceptActionForm(input)` / `dismissActionForm()`.
   */
  actionForm: ComputedRef<ActionFormState | null>;
  /**
   * The text an action names a targeted row by — the action dialog's chips
   * and a prompt's `$1`: the key (`formatIdentifier` over `preferredId`),
   * arranged with the label the table's rows declare (`TableDef.label`,
   * `@ui.dict.label`) when the loaded row holds a text —
   * `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`.
   */
  identifierText: (id: Record<string, unknown>) => string;
  /**
   * Open the action-form dialog. Resolves with the submitted form payload
   * on accept, or `null` on cancel/dismiss.
   */
  requestActionInput: (
    action: TTableActionInfo,
    ctx: {
      identifiers: Record<string, unknown>[];
      preferredId: readonly string[];
      /** A query-targeted run's row count. */
      count?: number;
    },
    /**
     * Runs the action with the submitted input while the form is open: it closes when the
     * run succeeds, and shows why (`actionForm.errors`) when it is refused.
     */
    run?: (input: unknown) => Promise<ActionResult | undefined>,
  ) => Promise<unknown>;
  /** Submit the active form request with `input`. Internal — used by the dialog. */
  acceptActionForm: (input: unknown) => void;
  /** Resolve the active form request with `null`. Internal — used by the dialog. */
  dismissActionForm: () => void;
  /**
   * Clear `actionFormDisplay` (and the loaded schema/draft) once the dialog
   * surface has left. A no-op while a request is pending. Internal.
   */
  releaseActionForm: () => void;
  /**
   * Hydrate state from a URL query string produced by `stateToUrlQueryString`.
   * Writes filters / sorters / search / pagination decoded from the URL and
   * unions decoded filter fields into `filterFields`. A URL the table has just
   * written itself changes nothing. The table asks for the rows by itself: do
   * not call `query()`.
   *
   * The URL decides what happens to filters and sorters it does NOT mention,
   * within whatever the `urlQuerySync` gates serialize (search and pagination
   * always take the URL's value; what a complete URL does not say of the
   * grouping stays; columns and other presentation state are never touched):
   * - A URL carrying the `$snapshot` marker (`URL_SNAPSHOT_KEY` — every URL
   *   the table writes) replaces: they are cleared, an empty `$sort`
   *   included, so a reload or a shared link reproduces the table exactly.
   * - Any other URL (an app deep link) merges: they fall back to the table's
   *   boot baseline — the owned filters and sorters it had before the first
   *   URL was applied (preset, persisted drafts, props). Every merge starts
   *   from that baseline, not from the current state, so Back to a deep link
   *   restores it as first opened. A preset switched to later does not move
   *   the baseline.
   *
   * `opts.mode` overrides the marker either way.
   *
   * Filter pieces the field-filter model cannot hold are restored as
   * `residualFilters`. A URL owns every path it mentions —
   * in a field filter or inside such a condition — so on merge the
   * baseline's filters and residual conditions on those paths give way.
   */
  applyUrlQuery: (urlString: string, opts?: ApplyUrlQueryOptions) => void;

  /**
   * Build the Uniquery the table's own fetch would send right now — same
   * filters, sorters, search, force-filters and `$select` projection. Used by
   * `useTableExport` so an export never drifts from what is on screen.
   */
  buildQuery: (opts?: {
    columnPaths?: string[];
    withoutTexts?: readonly string[];
    includeActions?: boolean;
  }) => Uniquery;
  /**
   * Run one page through the table's configured query function (or its
   * client). The single fetch path — a custom `queryFn` is honoured here too.
   * `signal` cancels the request.
   */
  fetchPage: (
    query: Uniquery,
    page: number,
    size: number,
    options?: { signal: AbortSignal },
  ) => Promise<PageResult<Record<string, unknown>> & { more?: boolean }>;
  /**
   * Paths of the client-owned (`local`) columns — the ones no server field
   * backs, so they never enter `$select`, `$sort` or filters.
   */
  localColumnPaths: ComputedRef<Set<string>>;
  /**
   * Re-order already-loaded rows so a sorter on a client-owned column takes
   * effect: the page is sorted by the FULL sorter list, which leaves the
   * server's own ordering intact and puts the local sorter in at its real
   * priority. Page-local by definition — it can only order what is loaded —
   * and a no-op (returns the input reference) without a local sorter, in
   * window mode, or when the rows arrive pre-sorted.
   */
  applyLocalSort: <T extends Record<string, unknown>>(rows: T[]) => T[];
  /**
   * Whether a sorter on a client-owned column currently does anything
   * ({@link sortableColumns} applies it). `false` only in window mode behind a
   * server fetcher, where rows are cached by absolute index and dropped as
   * the viewport moves; an in-memory provider orders the whole dataset before
   * it slices, so the sort holds there.
   */
  localSortAvailable: ComputedRef<boolean>;
  /**
   * The columns a sorter can go on — `sortable` ones, minus client-owned
   * ones while {@link localSortAvailable} is `false`. The one rule the
   * header's sort affordance and the config dialog's sorters tab read.
   */
  sortableColumns: ComputedRef<ColumnDef[]>;
  /**
   * The row-action policy from {@link rowActions}, compiled once per config
   * change. Every surface that renders row actions reads it — the row-actions
   * cell and the selection toolbar — so they cannot show different sets.
   */
  rowActionsPolicy: ComputedRef<RowActionsPolicy>;
  /** @internal Asks a function of the app about one row. */
  askApp: AskApp;

  /**
   * Preset feature surface. Always present; inert (`available=false`,
   * mutators throw) when `useTable({ preset })` was not configured.
   */
  preset: PresetSurface;
}

/**
 * The presets of a table: what a picker shows, and the functions that apply and
 * store them. An applied preset asks for the rows by itself: do not call `query()`.
 */
export interface PresetSurface {
  /** Owned + public preset rows for this `(app, tableKey)`. `[]` when feature off. */
  presets: ShallowRef<AsPresetEntryRow[]>;
  /** Lookup table for stored presets — O(1) by id. */
  presetsById: ComputedRef<Map<string, AsPresetEntryRow>>;
  /** This user's userConf row (`type='userConf'`), or null. */
  userConf: ShallowRef<AsPresetEntryRow | null>;
  /** The favourite preset ids (`userConf.favPresetIds`), stale ones included. */
  favoriteIds: ComputedRef<ReadonlySet<string>>;
  /**
   * The preset id pinned as default (`userConf.defaultPresetId`) as stored —
   * possibly stale, which {@link resolveDefaultId} falls back from — or
   * `null`.
   */
  defaultId: ComputedRef<string | null>;
  /**
   * Server-issued capabilities (`canPublish`, `presetLimit`); null while they load and when the
   * server refused them: publishing is not offered then.
   */
  capabilities: Ref<PresetCapabilities | null>;
  /** Standard always at index 0; consumer-supplied named presets follow. */
  systemPresets: ComputedRef<SystemPreset[]>;
  /** Lookup table for system presets — O(1) by id. */
  systemPresetsById: ComputedRef<Map<string, SystemPreset>>;
  /**
   * The aspects the app's presets can hold: which checkboxes and badges show,
   * and what is captured. Read once; default
   * `['columns', 'filters', 'filterOps', 'sorters']`, on a table with a grouping `'grouping'` too.
   */
  availableAspects: PresetAspect[];
  /**
   * Aspects a SYSTEM preset owns — subset of `availableAspects`, equal to it
   * unless `preset.systemAspects` narrowed it. Drives apply/reset, the dirty
   * baseline, the picker/dialog badges and the Save-As defaults for system
   * presets.
   */
  systemAspects: PresetAspect[];
  /**
   * Aspects the preset `id` owns — the ones applying it writes. System →
   * `systemAspects`, stored → what its snapshot claims, `null` (or an id
   * with no row) → `availableAspects`.
   */
  ownedAspects: (id: string | null) => PresetAspect[];
  /**
   * False when `preset` config is absent OR the initial load returned
   * 401/403/404 OR any other error. The picker / dialog should hide their UI.
   */
  available: ComputedRef<boolean>;
  /** Currently active preset id (system `'sys:*'` or stored). null = no active. */
  activeId: Ref<string | null>;
  /**
   * Active preset's snapshot (system presets are aspect-expanded), pruned of
   * fields this caller cannot use — what applying it wrote. The stored row
   * is never rewritten. It is canonical, spelled the way
   * `captureSnapshot()` spells table state: no width equal to its column's
   * default, no filter field with nothing filled.
   */
  activeSnapshot: ComputedRef<PresetSnapshot>;
  /**
   * What the active preset names that this caller cannot use — left out
   * when it was applied — or `null`. Derived from the stored preset, so it
   * follows the active id. `<AsPresetPicker>` shows a quiet note while set.
   */
  droppedFields: ComputedRef<DroppedFieldsReport | null>;
  /** True when the current snapshot ≠ active preset's claimed aspects. */
  isDirty: ComputedRef<boolean>;
  /** True iff the active preset is owned by the current user (gates Save). */
  canSaveActive: ComputedRef<boolean>;
  /** Owner-aware: returns the user id resolved from capabilities or any private row. */
  currentUser: ComputedRef<string | null>;
  /** Open state for `<AsPresetDialog>` — picker's "Manage…" item flips this. */
  dialogOpen: Ref<boolean>;
  /** Whether the current user owns stored preset `id` (`false` for system and unknown ids). */
  isOwned: (id: string) => boolean;
  /**
   * `true` once the default preset is applied at bootstrap, or always when
   * the feature is not configured — the URL bridge waits for it.
   */
  ready: ComputedRef<boolean>;

  /** Capture a snapshot of the current state, gated by `availableAspects`. */
  captureSnapshot: (mask?: AspectMask) => PresetSnapshot;
  /**
   * Apply a preset by id (system `sys:*` or stored) or by raw snapshot.
   * The table asks for the rows by itself.
   */
  apply: (idOrSnapshot: string | PresetSnapshot) => void;
  /** Re-apply the active preset's content; drops local edits to its claimed aspects. */
  resetActive: () => void;
  /** Drop the persisted localStorage draft (no-op when persistence is off). */
  clearLocalDraft: () => void;
  /**
   * Resolve the bootstrap default preset id: pinned `userConf.defaultPresetId`
   * if it still references a known preset, else `STANDARD_PRESET_ID`.
   */
  resolveDefaultId: () => string;

  // Persistence — only meaningful when feature is configured.
  /**
   * Re-capture the active preset's existing aspect mask. Never widens.
   * Entries on fields this caller cannot use (`droppedFields`) are appended
   * back after the visible ones, and aspects this table does not have stay as
   * they are stored, so they survive the overwrite.
   */
  saveActive: () => Promise<void>;
  /** Create a new preset and switch the active id to it. */
  saveAs: (label: string, opts?: { aspects?: AspectMask; public?: boolean }) => Promise<string>;
  rename: (id: string, label: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePublic: (id: string) => Promise<void>;
  /** Pin a preset as default for `(user, app, tableKey)`. */
  setDefault: (id: string | null) => Promise<void>;
  /** Toggle a preset's pinned-as-favorite state. */
  toggleFav: (id: string) => Promise<void>;
  /**
   * Replace the full favorites list in one upsert. Use when a UI batches
   * several toggles (manage dialog) so one round-trip applies the new set.
   */
  setFavorites: (ids: string[]) => Promise<void>;
  /**
   * Run `fn` with the trailing reload of every mutator deferred until `fn`
   * resolves; one coalesced reload fires at the end. Use for batched flows
   * (e.g. dialog Save with N renames + M public flips + K deletes) to
   * collapse N+M+K reload round-trips into 1. Pass-through when the preset
   * feature is off.
   */
  batch: <T>(fn: () => Promise<T>) => Promise<T>;
  /**
   * Error thrown by the most recent mutator, or null — the SINGLE channel
   * for preset write failures. Cleared when an OUTERMOST mutator starts, so
   * a `batch()` counts as one user action: a failure early in a batch is not
   * wiped by a later write inside it, and the batch's last failure wins.
   * Mutators rethrow as well, so a caller can handle a single call; this is
   * for UI that only needs to render the failure.
   */
  lastError: Ref<Error | null>;
}
