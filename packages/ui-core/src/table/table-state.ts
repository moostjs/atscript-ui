import {
  computed,
  customRef,
  nextTick,
  ref,
  shallowRef,
  toRaw,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
  type Unit,
} from "../reactivity";
import {
  arrangeText,
  stableValueKey,
  type ClientFactory,
  type ColumnDef,
  type PaginationControl,
  type SortControl,
  type TableDef,
  type UiTexts,
  type ValueHelpInfo,
} from "@atscript/ui";
import { createValueHelpTexts } from "../locale/value-help-texts";
import { formatIdentifier, type ClientLike, type PageResult } from "@atscript/db-client";
import {
  buildTableQuery,
  encodedLength,
  MAX_QUERY_LENGTH,
  fitsBody,
  queryLength,
  urlQueryThatFits,
  cellAsString,
  columnFilterKind,
  createColumnValueEncoder,
  isTemporalKind,
  debounce,
  DEV,
  arraysEqual,
  blockStartFor,
  cellCodes,
  cellMainUnit,
  createCellTexts,
  getCellValue,
  compactFieldFilters,
  filterExprFields,
  filterExprKey,
  isFilled,
  mergeDisplayColumns,
  mergeSorters,
  normalizeResidualFilters,
  pageAlignedBlocksFor,
  prunePresetSnapshot,
  pruneResidualFilters,
  reconcileColumnWidthDefaults,
  selectionQueryOf,
  selectionSignature,
  gateOwns,
  residualGateOwns,
  resolveAspectGate,
  sameColumnSet,
  sameUrlQuery,
  sortRowsLocally,
  sortersEqual,
  tableSpelling,
  tableUrlPart,
  urlQueryStringToState,
  type BuildTableQueryOptions,
  type CellTextOptions,
  type ColumnWidthsMap,
  type DisplayColumnDef,
  type FieldFilters,
  type FilterCondition,
  type KnownFields,
  type QueryOptions,
  type SelectionMode,
  type TableCharts,
  type TableGrouping,
  type TableGroupingInput,
  type UnsupportedFilter,
  type UrlQuerySync,
  compileRowActionsConfig,
  extractIdentifier,
  weekStartOf,
  type ConfigTab,
  type RowActionsConfig,
  type TTableActionInfo,
  type PresetAspect,
  type SystemPreset,
} from "@atscript/ui-table";
import type { FilterExpr, Uniquery } from "@uniqu/core";
import type {
  ActionFormRequest,
  ActionResult,
  ApplyUrlQueryOptions,
  ConfirmOptions,
  ConfirmRequest,
  DroppedFieldsReport,
  GroupedSource,
  QueryErrorKind,
  ReactiveTableState,
  RowDeleteOpt,
  SelectionResetEvent,
} from "./types";
import {
  ageOf,
  createNetworkWatch,
  isCut,
  DEVICE_ONLY,
  isByLoss,
  isSince,
  lostAt,
  renewals,
  learn,
  oldestOf,
  passAge,
  shownError,
  type AskServer,
  type DataAge,
} from "../network";
import { createActions } from "./actions";
import { createSelectionApi, type SelectionApiOptions } from "./selection";
import { followLink } from "./follow-link";
import { createMainActionRegistry } from "./main-action-registry";
import { joinRowsHost, rowsHostOf, type RowsHost } from "./rows-host";
import { createNavController } from "./nav-controller";
import { firstClicks } from "./row-clicks";
import { createGroupingModel } from "./grouping/model";
import { createPresetState, defaultAspects } from "./preset-state";
import { linkKindOf } from "../link-kind";
import { createWatcher, startUnits } from "../units";
import { createWindowFetcher, type LoadedPage } from "./window-fetcher";
import { resolveRowActions } from "./resolve-row-actions";
import { actionRefusal, createActionForm, type ActionFormRun } from "./action-form";
import { collectIdentifiers, type PromptCtx } from "./trigger-action";
import type { CellLocaleRefs } from "../locale/cell-locale";
import { createAskApp, type AskApp } from "../ask-app";
import { createCellBindings } from "./cell-bindings";
import type { QuickViewMap } from "./quick-view";
import { createCellStatus, type CellStatusMap } from "./status";
import { createValuePickers } from "./value-pickers";
import { writeAs } from "./url-query-owner";
import type { UseLocalDraftReturn } from "./local-draft";
import type { UsePresetsReturn } from "./presets";

export const FILTER_DEBOUNCE_MS = 500;

/** The tabs of the settings for the rows of a table, and those for its groups. */
export const CONFIG_TABS: readonly ConfigTab[] = ["columns", "filters", "sorters"];
const GROUPING_TABS: readonly ConfigTab[] = ["groups", "filters"];
const DEFAULT_BLOCK_SIZE = 100;
const DEFAULT_DRAG_RELEASE_DEBOUNCE_MS = 300;
export const DEFAULT_ITEMS_PER_PAGE = 25;

let _tblUid = 0;

/** Shared empty sorter list — keeps `splitSorters` identity-stable. */
const EMPTY_SORTERS: SortControl[] = Object.freeze([]) as unknown as SortControl[];

/**
 * Build the value reader used for in-memory sorting: a display column's
 * `sortValue(row)` wins for its own key, everything else reads the row by
 * path. Returns `getCellValue` itself when no display column defines one.
 * A row `sortValue` throws for is sorted as one without a value.
 */
function createSortValueReader(
  display: readonly DisplayColumnDef[] | undefined,
  ask: AskApp,
): (row: Record<string, unknown>, field: string) => unknown {
  const map = new Map<string, (row: Record<string, unknown>) => unknown>();
  for (const d of display ?? []) if (d.sortValue) map.set(d.key, d.sortValue);
  if (map.size === 0) return getCellValue;
  return (row, field) => {
    const fn = map.get(field);
    return fn ? ask("sortValue", () => fn(row), undefined) : getCellValue(row, field);
  };
}

/** The columns holding exact numbers as text (`decimal`, `long`): a local sort compares them by value. */
function exactFieldsOf(columns: readonly ColumnDef[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const c of columns) if (c.valueKind === "decimal" || c.valueKind === "long") out.add(c.path);
  return out;
}

export type QueryFn = (
  query: Uniquery,
  page: number,
  size: number,
  /** There when the request can be cancelled, as that of an export with a `signal`. */
  options?: { signal: AbortSignal },
) => Promise<PageResult<Record<string, unknown>>>;

/** The last argument of a {@link QueryFn}, which is not passed when there is none. */
type RequestOptions = [options?: { signal: AbortSignal }];

/** Per-call overrides for `state.buildQuery()`. */
export interface BuildQueryOptions {
  /**
   * Column paths to project instead of the visible ones. Client-owned
   * (`local`) columns are dropped from the result either way. The
   * `selectWith` fields of these columns come along, not the visible ones'.
   */
  columnPaths?: string[];
  /** Columns whose code is asked for alone: the row's text of it (`@ui.valueLabel`) stays out. */
  withoutTexts?: readonly string[];
  /** Override the `$actions` opt-in (default: whatever the renderer asked for). */
  includeActions?: boolean;
  /** Conditions of some fields, instead of the applied ones. */
  filters?: FieldFilters;
}

/** Whether the rows of `loaded` answer `query`, too: the same ones, with all of its fields. */
function hasRowsOf(loaded: Uniquery, query: Uniquery): boolean {
  const rest = ({ controls, ...others }: Uniquery) => {
    const { $select: _, ...own } = controls ?? {};
    return JSON.stringify([others, own]);
  };
  if (rest(loaded) !== rest(query)) return false;
  const [has, wants] = [loaded.controls?.$select, query.controls?.$select];
  if (!Array.isArray(has) || !Array.isArray(wants)) {
    return JSON.stringify(has) === JSON.stringify(wants);
  }
  return wants.every((field) => has.includes(field));
}

/** The server, or a proxy before it, refused the length of the address (414) or the headers (431). */
const isTooLong = (error: Error): boolean =>
  [414, 431].includes((error as { status?: number }).status ?? 0);

/** External refs the consumer wires up via `defineModel` (or otherwise). */
export interface TableModelRefs {
  filterFields?: Ref<string[]>;
  columnNames?: Ref<string[]>;
  columnWidths?: Ref<ColumnWidthsMap>;
  sorters?: Ref<SortControl[]>;
  filters?: Ref<FieldFilters>;
  searchTerm?: Ref<string>;
  /** Its `itemsPerPage` wins over `limit` as the first page size. */
  pagination?: Ref<PaginationControl>;
  /**
   * Runtime "preserve search relevance" flag (see
   * `ReactiveTableState.ignoreSortersWhenSearched`). Its initial value is the
   * configured default the flag resets to on every new search session.
   */
  ignoreSortersWhenSearched?: Ref<boolean>;
  /** See `TableOptions.grouping`. */
  grouping?: Ref<TableGroupingInput | null | undefined>;
}

export interface TableSelectionOptions extends SelectionApiOptions {
  /**
   * Called when the table drops a query selection on its own — the filter,
   * search or index changed under it (`<AsTableRoot>`'s `selection-reset`).
   */
  onSelectionReset?: (event: SelectionResetEvent) => void;
}

export interface TableQueryOptions {
  /** Override the default query function. */
  fn?: QueryFn;
  /**
   * Always-applied Uniquery filter expression (AND'd with user filters).
   * App-authored, so never pruned of fields the caller cannot see — keep it
   * to fields every role reads, or the query is rejected.
   */
  forceFilters?: MaybeRefOrGetter<FilterExpr | undefined>;
  /** Always-applied sorters (prepended before user sorters). Never pruned, like `forceFilters`. */
  forceSorters?: MaybeRefOrGetter<SortControl[] | undefined>;
  /**
   * Leaf field paths always added to `$select` (deduped, gated by available
   * meta), regardless of which columns are visible. Additive only.
   */
  alwaysSelected?: MaybeRefOrGetter<string[] | undefined>;
  /**
   * The IANA time zone dates are read in and shown in — where "today" starts,
   * which instant a day filter means, the cells' and the chips' dates. Read
   * live: a change re-queries when a date filter is set. Default: the cell
   * locale's zone (`provideCellLocale`), else the browser's.
   */
  timeZone?: MaybeRefOrGetter<string | undefined>;
  /**
   * First day of the week for `week` filters (`1` Monday … `7` Sunday).
   * Default: from the cell locale's language, else `1`.
   */
  weekStart?: MaybeRefOrGetter<number | undefined>;
  /**
   * How long the address of a request may be, with that of the page: a paste that would make it
   * longer is refused. `Infinity` for a query function that sends the query another way.
   * Default: 13,000 characters.
   */
  maxQueryLength?: number;
  /**
   * When true, nothing is asked for, neither rows nor totals: all triggers
   * (query/queryNext/loadRange) early-return. Pass a
   * getter (or a ref) to keep it reactive: when it flips back to `false` the
   * table runs the query it was holding back, once.
   */
  blockQuery?: boolean | (() => boolean);
  /**
   * `false`: the rows are never asked for, for a page that shows totals alone.
   * These load as ever, also with `query()` and after an action. A getter keeps
   * it reactive: with `true` the rows load. Default `true`.
   */
  queryRows?: boolean | (() => boolean);
  /**
   * Configured default for the runtime `ignoreSortersWhenSearched` flag
   * (default `false`). Opt-in for relevance-ranked backends: while the
   * runtime flag is true AND a search term is active, user `sorters` are
   * omitted from the query (`forceSorters` still apply). Ignored when a
   * `model.ignoreSortersWhenSearched` ref is wired — the ref's initial
   * value is the default then.
   */
  ignoreSortersWhenSearched?: boolean;
  /** Auto-query when metadata loads (default: true). */
  queryOnMount?: boolean;
  /**
   * The query function already returns its rows ordered by every active
   * sorter, so `applyLocalSort` must not re-order the page on top of it. Set
   * by the in-memory (`createStaticTableState`) path.
   */
  preSorted?: boolean;
  /**
   * Gate the initial `scheduleQuery("initial")` until this ref flips to
   * `true`. Used by `<AsTableRoot>` when `v-model:urlQuery` is bound, to
   * defer the first fetch until URL hydration has run so the table fires one
   * composed query on mount instead of two. Implicitly open when omitted.
   */
  urlQueryReady?: Ref<boolean>;
  /**
   * Called when a state mutation produces a new URL query string. Self-emits
   * are echo-suppressed by `lastEmittedUrl` so `applyUrlQuery(s)` followed
   * by mutations that re-encode to the same `s` will not re-fire this
   * callback. Opt-in: omitting disables the URL emitter entirely.
   */
  onUrlQueryChange?: (urlString: string) => void;
  /**
   * Per-aspect opt-in/out for the URL bridge. Defaults to full sync (current
   * behaviour). Static — captured at setup; to change sync, re-mount.
   */
  urlQuerySync?: UrlQuerySync;
  /**
   * Receives each piece of a restored URL's filter that field filters cannot
   * express (a cross-field OR, an unknown operator, …) and that was left out
   * of the restored state — the table then shows a broader result than the
   * link described. When omitted, each one is reported with a dev-mode
   * `console.warn`.
   *
   * Such pieces are carried as `residualFilters` instead whenever every
   * field they reference is a server-backed column (and
   * `urlQuerySync.residual` is not `false`); only the rest are reported.
   * It also receives each URL segment that does not parse (reason
   * `"syntax"`, the segment in `issue.raw`) — the rest of the URL still
   * applies.
   */
  onUnsupportedFilter?: (issue: UnsupportedFilter) => void;
  /**
   * Receives what the table left out because it names a field outside the
   * columns this caller can use — a column hidden from their role, or gone
   * from the schema. Presets (with the local draft) and restored URLs are
   * pruned instead of failing the query; one report per apply, only when
   * something was dropped. Anything else the query leaves out without a
   * report. When omitted, each report is a dev-mode `console.warn`.
   */
  onFieldsDropped?: (report: DroppedFieldsReport) => void;
}

export interface TableWindowOptions {
  /** Page-alignment unit for `loadRange` and the `queryNext` extension. */
  blockSize?: number;
  /** Debounce window for the topIndex/viewportRowCount watcher. */
  dragReleaseDebounceMs?: number;
}

export interface TableActionsOptions {
  /** Refetch policy: when `true` (default), successful backend / __remove invocations call `state.query()`. */
  refreshOnAction?: () => boolean;
  /**
   * Maps a navigate action's href before it lands in an anchor's `href` /
   * a mod-click `window.open` target (e.g. router base-path resolution).
   * Plain function passthrough — see `ReactiveTableState.resolveHref`.
   */
  resolveHref?: (url: string) => string;
  /**
   * Bridge for `<AsTableRoot>`'s `@action` emit. Called once per settled
   * `invoke` (success, error, custom). `ids` is the level-derived list:
   * `'row'` → `[pk]`, `'rows'` → `pk` if array else `[pk]`, `'table'` → `[]`.
   */
  onResolved?: (
    action: TTableActionInfo,
    ids: unknown[],
    result: ActionResult,
    event?: KeyboardEvent | MouseEvent,
  ) => void;
}

export interface TablePresetOptions {
  /** `usePresets` handle. When omitted, the preset surface degrades to a
   * permanently-unavailable shape (`state.preset.available=false`). */
  presetsHandle?: UsePresetsReturn | null;
  /** `useLocalDraft` handle for opt-in localStorage persistence. */
  draftHandle?: UseLocalDraftReturn | null;
  /**
   * App-declared aspect set; default `['columns','filters','filterOps','sorters']`, on a table
   * with a grouping `'grouping'` too.
   */
  availableAspects?: PresetAspect[];
  /** Aspects a system preset owns; intersected with `availableAspects`, default all. */
  systemAspects?: PresetAspect[];
  /** Static fallback for system presets when no `presetsHandle` is wired. */
  fallbackSystemPresets?: SystemPreset[];
  /** Whether localStorage drafts should be hydrated + persisted on bootstrap. */
  persistDrafts?: boolean;
}

export interface TableCoreOptions {
  /** Data-layer client used for `client.pages` calls; asked for with the first request. */
  client: () => ClientLike;
  /**
   * The UI locale `client` asks the server in (`TableContext.locale`) — what
   * it serves belongs to it. An action form's served texts are merged into
   * the app's while the app shows this locale.
   */
  locale?: string;
  /**
   * The factory the dictionaries' clients are built with — `state.clientFactory`:
   * `valueText` reads the texts of codes through it, the filter pickers search
   * with it. Default: the app-wide one.
   */
  clientFactory?: ClientFactory;
  /** Default page size (`pagination.itemsPerPage`). */
  limit?: number;
  /** External refs from `defineModel`. */
  model?: TableModelRefs;
  /** Selection settings. */
  selection?: TableSelectionOptions;
  /** Query/fetch settings. */
  query?: TableQueryOptions;
  /** Windowed-mode (virtualized) settings. */
  window?: TableWindowOptions;
  /** Action settings (built-in row delete + refetch policy). */
  actions?: TableActionsOptions;
  /** Preset settings. */
  preset?: TablePresetOptions;
  /**
   * Client-owned columns merged into the server's column list. Captured once
   * at setup — to change the set, re-mount.
   */
  displayColumns?: readonly DisplayColumnDef[];
  /** How to find out that the server can be reached again; see `createNetworkWatch`. */
  askServer?: AskServer;
  /** The server can be reached again; the rows and totals are about to be read anew. */
  onNetworkBack?: () => void;
  /** The user asks for a table again whose definition could not be loaded. */
  reload?: () => void;
  /**
   * The table with groups whose rows this one has: its main action, its `rowActions` and its
   * listeners count here, and an action here refreshes it.
   */
  rowsOf?: ReactiveTableState;
}

/** What a table takes from the app around it. */
export interface TableEnv {
  /**
   * The app's UI texts: the built-in labels this state makes (remove action, default
   * preset) are worded with them.
   */
  texts: UiTexts;
  /** The cell locale the table's zone and week start fall back to. */
  cellLocale?: CellLocaleRefs;
  /** The icon class of the built-in remove action. */
  removeIcon?: string;
  /**
   * Hears what a function of the app threw for a row (`rowClass`, `enabled` of an action, a
   * `@ui.table.fn.*`, `sortValue`), each message once. Default: the console.
   */
  onFunctionError?: (error: unknown, name: string) => void;
}

/** A table: `start()` runs its queries and reactions, and its stop dismisses an open dialog. */
export interface TableCore extends Unit {
  state: ReactiveTableState;
  internals: TableStateInternals;
}

/** A table over rows in memory. */
export interface StaticTableCore extends TableCore {
  /** The rows of `all` the table lists, all pages of them: searched, and in the order of the sorters. */
  matching: (all: Record<string, unknown>[]) => Record<string, unknown>[];
}

/** Internal handles returned alongside the public state. */
export interface TableStateInternals {
  /** Initialize state from a loaded table definition; {@link prepare} comes first. */
  init(def: TableDef): void;
  /** Loads the code only a table with a grouping needs; `undefined`: there is nothing to load. */
  prepare(): Promise<void> | undefined;
  /** Reset pagination to page 1 (suppresses the pagination watcher). */
  resetPagination(): void;
  /**
   * Shows `list`, all rows that match, in the place of the loaded ones: at once, without a query, a
   * sign of loading or a jump of the scroll position. `data`: those of its {@link partOf}. Not
   * before {@link hasRows}.
   */
  replaceRows(list: Row[], data: Row[]): void;
  /**
   * The part of `count` rows the table has loaded: its page, in a window table the blocks in view.
   * `top`: where that one is scrolled to then.
   */
  partOf(count: number): { page: number; start: number; end: number; top: number };
  /** Whether a query has brought rows, or that there are none. */
  hasRows(): boolean;
  /** The part of `count` rows the pagination names; past the end, the last page. */
  pageOf(count: number): { page: number; start: number; end: number };
}

type Row = Record<string, unknown>;

interface RequestSlot<TBody, TResolved> {
  ref: Ref<(TBody & { resolve: (value: TResolved) => void }) | null>;
  /**
   * The request a dialog SURFACE renders: the last non-null `ref` value, kept
   * alive after `ref` is nulled. `ref` empties the instant the user answers,
   * but the dialog stays mounted until its exit animation ends — rendering
   * `ref` there blanks the copy while the dialog is still visibly fading out.
   */
  display: Ref<(TBody & { resolve: (value: TResolved) => void }) | null>;
  request: (body: TBody) => Promise<TResolved>;
  accept: (value: TResolved) => void;
  dismiss: () => void;
  /**
   * Drop the retained `display` once the surface has left. A no-op while a
   * request is pending, so a late release from a previous exit cycle can
   * never wipe a request raised while the old surface was still leaving.
   */
  release: () => void;
  /** Something can answer: a dialog has read the request, or an answer came. */
  seen: () => void;
  /** `source` for a dialog, which is `seen` by reading it. */
  shown: <T extends Ref<unknown>>(source: T) => T;
}

const UNSEEN_MS = 1000;

/**
 * Promise-based dialog slot. A second `request()` while one is open
 * auto-resolves the prior one with `cancelValue` (the user couldn't have
 * answered both). `dismiss()` is the same path; `accept(v)` resolves with `v`.
 *
 * A dialog has to read the request to open. When nobody ever has, `UNSEEN_MS` after it was raised,
 * nothing can answer it: it is dismissed, and `unseen` is told.
 */
function createRequestSlot<TBody, TResolved>(
  cancelValue: TResolved,
  unseen: (body: TBody) => void,
): RequestSlot<TBody, TResolved> {
  type Req = TBody & { resolve: (value: TResolved) => void };
  // `shallowRef`: every writer replaces the value wholesale and the slot can
  // hold large `identifiers[]` arrays for `rows`-level actions — deep-tracking
  // each identifier object would be wasted reactive overhead.
  const r = shallowRef<Req | null>(null) as Ref<Req | null>;
  const display = shallowRef<Req | null>(null) as Ref<Req | null>;
  let isSeen = false;
  const seen = () => {
    isSeen = true;
  };
  const shown = <T extends Ref<unknown>>(source: T) =>
    customRef(() => ({
      get() {
        seen();
        return source.value;
      },
      set(value) {
        source.value = value;
      },
    })) as T;
  function request(body: TBody): Promise<TResolved> {
    if (r.value) {
      r.value.resolve(cancelValue);
      r.value = null;
    }
    const promise = new Promise<TResolved>((resolve) => {
      r.value = { ...body, resolve } as Req;
    });
    const raised = r.value;
    display.value = raised;
    if (!isSeen) {
      // A dialog may be mounted, or loaded, for this very request.
      setTimeout(() => {
        if (isSeen || r.value !== raised) return;
        settle(cancelValue);
        release();
        unseen(body);
      }, UNSEEN_MS);
    }
    return promise;
  }
  function settle(value: TResolved) {
    const req = r.value;
    if (!req) return;
    r.value = null;
    req.resolve(value);
  }
  function accept(value: TResolved) {
    if (r.value) seen();
    settle(value);
  }
  const dismiss = () => accept(cancelValue);
  function release() {
    if (r.value === null) display.value = null;
  }
  return { ref: r, display, request, accept, dismiss, release, seen, shown };
}

function warnUnseen(what: string, name: string, hook: string): void {
  if (!DEV) return;
  console.warn(
    `[atscript-ui] ${what} is not shown, so it counts as cancelled: nothing reads \`${name}\` of ` +
      `the table. <AsTableRoot> has a dialog for it; one of your own reads \`${name}\`, in React ` +
      `with \`${hook}()\`.`,
  );
}

// The URL baseline is copied in and out, so a caller that edits a model entry
// in place cannot reach it.
const cloneConditions = (conds: FilterCondition[]): FilterCondition[] =>
  conds.map((c) => ({ type: c.type, value: [...c.value] }));
const cloneSorter = (s: SortControl): SortControl => ({ field: s.field, direction: s.direction });

/** Notes the value of the address `key` as the latest one, and forgets the oldest beyond 50. */
function keepLatest<T>(map: Map<string, T>, key: string, value: T | undefined): void {
  map.delete(key);
  if (value !== undefined) map.set(key, value);
  if (map.size > 50) map.delete(map.keys().next().value!);
}

/** Same residual conditions, in the same (canonical) order. */
function sameResidualFilters(a: FilterExpr[], b: FilterExpr[]): boolean {
  return arraysEqual(a.map(filterExprKey), b.map(filterExprKey));
}

/**
 * The report for a restored URL's filter piece when nobody handles it
 * (`onUnsupportedFilter` / `@unsupported-filter`): a dev-mode warning.
 */
export function warnUnsupportedFilter(issue: UnsupportedFilter): void {
  if (!DEV) return;
  const why = issue.reason === "syntax" ? "It does not parse" : "Field filters cannot express it";
  console.warn(
    `[atscript-ui] URL filter left out (${issue.reason}): ${issue.raw ?? JSON.stringify(issue.expr)}. ` +
      `${why}, so the table shows more rows than the URL described.`,
  );
}

/**
 * The report for fields the table left out when nobody handles it
 * (`onFieldsDropped` / `@fields-dropped`): a dev-mode warning.
 */
export function warnFieldsDropped(report: DroppedFieldsReport): void {
  if (!DEV) return;
  const from = report.presetId ? `${report.source} "${report.presetId}"` : report.source;
  // The server answers for a hidden field as for one that does not exist.
  const why =
    report.source === "model"
      ? " In `grouping`, `by` or `total` the name is misspelled, or its field has no mark for this, or " +
        "this user may not see it."
      : "";
  console.warn(
    `[atscript-ui] Left out fields this table cannot use (${from}): ${report.fields.join(", ")}.${why}`,
  );
}

export function createTableCore(opts: TableCoreOptions, env: TableEnv): TableCore {
  const { client } = opts;
  const { texts, cellLocale } = env;
  const host = rowsHostOf(opts.rowsOf);
  const { t } = texts;
  const modelOpts = opts.model;
  const selectionOpts = opts.selection;
  const windowOpts = opts.window;
  const queryOpts = opts.query;
  const blockSize = windowOpts?.blockSize ?? DEFAULT_BLOCK_SIZE;
  const dragReleaseDebounceMs =
    windowOpts?.dragReleaseDebounceMs ?? DEFAULT_DRAG_RELEASE_DEBOUNCE_MS;

  /** What `start()` starts, in this order: it decides which reaction to a change runs first. */
  const units: Unit[] = [firstClicks];
  // Rows of the app need no network.
  if (!opts.query?.preSorted) units.push(createNetworkWatch(opts.askServer));
  /** Runs a handler on a change while started — and in the start, on one made before it. */
  const onChange = ((...args: Parameters<typeof createWatcher>) => {
    const watcher = createWatcher(...args);
    units.push(watcher);
    return watcher;
  }) as typeof createWatcher;

  // ── Reactive state owned by the orchestrator ────────────────────────────
  const tableDef = shallowRef<TableDef | null>(null);
  const loadingMetadata = ref(true);
  const allColumns = shallowRef<ColumnDef[]>([]);

  const filterFields = modelOpts?.filterFields ?? shallowRef<string[]>([]);
  const columnNames = modelOpts?.columnNames ?? shallowRef<string[]>([]);
  const columnWidths = modelOpts?.columnWidths ?? ref<ColumnWidthsMap>({});
  const sorters = modelOpts?.sorters ?? shallowRef<SortControl[]>([]);

  // columns is DERIVED from columnNames + allColumns
  const columns = computed<ColumnDef[]>(() => {
    const all = allColumns.value;
    if (all.length === 0 || columnNames.value.length === 0) return [];
    const map = new Map(all.map((c) => [c.path, c]));
    const result: ColumnDef[] = [];
    for (const name of columnNames.value) {
      const col = map.get(name);
      if (col) result.push(col);
    }
    return result;
  });

  const askApp = createAskApp(env.onFunctionError);

  // Renderer-owned: pushed in by `<AsTable>` / `<AsWindowTable>` watchers.
  const cellStatusMap = shallowRef<CellStatusMap>();
  const quickViewMap = shallowRef<QuickViewMap>();
  const cellStatus = createCellStatus(() => cellStatusMap.value, askApp);
  const rowDelete = ref<boolean | RowDeleteOpt>(false);
  const includeActions = ref(false);
  const selectMode = ref<SelectionMode>("none");
  const allowSelectAllMatching = ref(false);
  const rowActions = ref<RowActionsConfig | undefined>(undefined);
  /**
   * The per-screen row-action policy, compiled once per config change instead
   * of once per row per render — and read by every surface that renders row
   * actions, so the cell and the selection toolbar can't drift apart.
   */
  const rowActionsPolicy = computed(() =>
    compileRowActionsConfig(rowActions.value ?? host?.rowActions(), askApp),
  );

  const filters = modelOpts?.filters ?? shallowRef<FieldFilters>({});
  const residualFilters = shallowRef<FilterExpr[]>([]);
  const results = shallowRef<Row[]>([]);
  const resultsStart = ref(0);
  const querying = ref(false);
  const queryingNext = ref(false);
  const totalCount = ref(0);
  const totalCountKnown = ref(true);
  const loadedCount = computed(() => results.value.length);
  const pagination =
    modelOpts?.pagination ??
    ref<PaginationControl>({ page: 1, itemsPerPage: opts.limit ?? DEFAULT_ITEMS_PER_PAGE });
  const queryError = ref<Error | null>(null);
  const metadataError = ref<Error | null>(null);
  // Wrapped in a fresh `{ error, kind }` object on every assignment so deep-equal
  // consecutive failures still fire watchers; a successful retry does NOT clear it.
  const lastError = ref<{ error: Error; kind: QueryErrorKind } | null>(null);

  /** How old the loaded rows are. */
  const rowsAge = shallowRef<DataAge>();

  function reportError(error: Error, kind: QueryErrorKind) {
    lastError.value = { error, kind };
  }
  const mustRefresh = ref(false);
  const searchTerm = modelOpts?.searchTerm ?? ref("");

  // Runtime "preserve search relevance" flag — a model like `sorters`.
  // Suppression is query-time only: `sorters` itself is never mutated, so
  // preset-dirty comparisons and restore-on-clear stay untouched.
  const ignoreSortersDefault =
    modelOpts?.ignoreSortersWhenSearched?.value ?? queryOpts?.ignoreSortersWhenSearched ?? false;
  const ignoreSortersWhenSearched =
    modelOpts?.ignoreSortersWhenSearched ?? ref(ignoreSortersDefault);
  // Rule-driven flips happen inside watchers/appliers whose triggering
  // mutation already schedules the query, so the flag watcher must not
  // double-fire for them. A tick-scoped boolean, NOT a counter: Vue coalesces
  // ref writes per flush, so two internal writes that net out (e.g. rule-4
  // reset followed by a URL-carried `$relevance` in `applyUrlQuery`) fire the
  // watcher zero or one time — a counter would strand increments and silently
  // eat later external v-model writes.
  let internalIgnoreSortersWrite = false;
  function setIgnoreSortersInternal(v: boolean) {
    if (ignoreSortersWhenSearched.value === v) return;
    if (!internalIgnoreSortersWrite) {
      internalIgnoreSortersWrite = true;
      // Clear after the watcher flush this write triggers.
      void nextTick(() => {
        internalIgnoreSortersWrite = false;
      });
    }
    ignoreSortersWhenSearched.value = v;
  }

  /** `queryRows`: without it only the parts with totals ask the server. */
  function areRowsAsked(): boolean {
    const wanted = queryOpts?.queryRows ?? true;
    return typeof wanted === "function" ? wanted() : wanted;
  }
  const configDialogOpen = ref(false);
  const configTab = ref<ConfigTab>("columns");
  const ownConfigTabs = shallowRef<readonly ConfigTab[]>([]);
  /** The tabs that go with one of them. */
  function tabsAround(tab: ConfigTab | undefined): readonly ConfigTab[] {
    const isOfRows = tab === "columns" || tab === "sorters";
    const isGrouped = tab === "groups" || (!isOfRows && !areRowsAsked());
    return isGrouped && grouping.value ? GROUPING_TABS : CONFIG_TABS;
  }
  const configTabs = computed<readonly ConfigTab[]>({
    get() {
      const tabs = ownConfigTabs.value.filter((tab) => tab !== "groups" || grouping.value);
      // Opened by its models alone, the dialog has a tab nobody has given it others for.
      return tabs.includes(configTab.value) ? tabs : tabsAround(configTab.value);
    },
    set: (tabs) => (ownConfigTabs.value = tabs),
  });
  const filterDialogColumn = ref<ColumnDef | null>(null);

  /**
   * The paths the table can use, from its column list: every column, and the
   * server-backed ones. `null` until the table definition loads. Presets,
   * drafts, URLs and the query itself are all pruned against it.
   */
  const knownFields = computed<KnownFields | null>(() => {
    const all = allColumns.value;
    if (all.length === 0) return null;
    const columns = new Set<string>();
    const server = new Set<string>();
    for (const c of all) {
      columns.add(c.path);
      if (!c.local) server.add(c.path);
    }
    const resolveGrouping = groupingModel.resolve.value;
    return resolveGrouping ? { columns, server, resolveGrouping } : { columns, server };
  });

  function reportFieldsDropped(report: DroppedFieldsReport): void {
    (queryOpts?.onFieldsDropped ?? warnFieldsDropped)(report);
  }

  const groupingModel = createGroupingModel({
    model: modelOpts?.grouping,
    hasServer: !queryOpts?.fn,
    tableDef,
    knownFields: () => knownFields.value,
    onFieldsDropped: reportFieldsDropped,
  });
  const { grouping } = groupingModel;
  const charts = shallowRef<TableCharts>({});
  const chartNames = shallowRef<ReadonlyMap<string, number>>(new Map());
  units.push(groupingModel);

  const { slice: presetSlice, internals: presetInternals } = createPresetState({
    columnNames,
    columnWidths,
    filterFields,
    filters,
    residualFilters,
    sorters,
    pagination,
    grouping,
    initialGrouping: groupingModel.initial,
    charts,
    hasCharts: () => chartNames.value.size > 0,
    allColumns,
    presetsHandle: opts.preset?.presetsHandle,
    draftHandle: opts.preset?.draftHandle,
    availableAspects: opts.preset?.availableAspects ?? defaultAspects(groupingModel.isOn.value),
    systemAspects: opts.preset?.systemAspects,
    persistDrafts: opts.preset?.persistDrafts,
    fallbackSystemPresets: opts.preset?.fallbackSystemPresets,
    t,
    knownFields,
    onFieldsDropped: reportFieldsDropped,
  });
  units.push(presetInternals);

  // ── Request slots: prompt + action-form dialogs ─────────────────────────
  const promptSlot = createRequestSlot<Omit<ConfirmRequest, "resolve">, boolean>(
    false,
    ({ message }) => warnUnseen(`The question "${message}"`, "confirmRequest", "useAsConfirm"),
  );
  const confirmRequest = promptSlot.ref;
  function promptFn(message: string, opts: ConfirmOptions = {}): Promise<boolean> {
    return promptSlot.request({ ...opts, message });
  }
  const confirmDisplay = promptSlot.display;
  const acceptPrompt = () => promptSlot.accept(true);
  const dismissPrompt = promptSlot.dismiss;
  const releaseConfirm = promptSlot.release;

  const formSlot = createRequestSlot<Omit<ActionFormRequest, "resolve">, unknown>(
    null,
    ({ action }) =>
      warnUnseen(`The form of the action "${action.name}"`, "actionForm", "useAsActionForm"),
  );
  const actionFormRequest = formSlot.ref;
  const actionFormRun = shallowRef<ActionFormRun | null>(null);
  function requestActionInput(
    action: TTableActionInfo,
    ctx: PromptCtx,
    run?: (input: unknown) => Promise<ActionResult | undefined>,
  ): Promise<unknown> {
    return formSlot.request({
      action,
      identifiers: ctx.identifiers,
      preferredId: ctx.preferredId,
      count: ctx.count,
      run,
    });
  }
  const actionFormDisplay = formSlot.display;
  // A request that runs the action itself is answered once the run succeeds: a refused one
  // leaves the form open, with what the user typed and why it was refused.
  function acceptActionForm(input: unknown): void {
    const request = actionFormRequest.value;
    if (!request?.run) return formSlot.accept(input);
    formSlot.seen();
    if (actionFormRun.value?.request === request && actionFormRun.value.busy) return;
    actionFormRun.value = { request, busy: true };
    // The run never rejects: a failure is a result (`ok: false`).
    void request.run(input).then((result) => {
      if (actionFormRequest.value !== request) return;
      if (result && !result.ok) {
        const type = actionForm.actionForm.value?.def?.type;
        const of = type && { type, data: input, t: texts.t, locale: texts.locale() };
        actionFormRun.value = { request, busy: false, errors: actionRefusal(result.error, of) };
      } else {
        formSlot.accept(input);
      }
    });
  }
  const dismissActionForm = formSlot.dismiss;
  const releaseActionForm = formSlot.release;

  // Stable per-state UID so deterministic row IDs survive remount of consuming
  // components without colliding across multi-table pages.
  const stateUid = `tbl-${++_tblUid}`;
  function rowId(absIndex: number): string {
    return `${stateUid}-row-${absIndex}`;
  }

  // ── Query lifecycle (orchestrator-owned) ───────────────────────────────
  let generation = 0;
  // Queries run, silent ones aside. Not `generation`, which `invalidate()` bumps too.
  let queryRuns = 0;
  let queryDetected = false;
  let skipPaginationWatch = 0;

  /**
   * Paths of client-owned columns — they have no server field behind them, so
   * they are stripped from `$select` and from `$sort`. Recomputed only when
   * the column set changes.
   */
  const localColumnPaths = computed(() => {
    const out = new Set<string>();
    const known = knownFields.value;
    if (known) for (const p of known.columns) if (!known.server.has(p)) out.add(p);
    return out;
  });

  /**
   * The active sorters split by who applies them: `server` goes into `$sort`,
   * `local` targets a client-owned column and is applied in memory. One pass,
   * one dependency — the two halves are complements.
   */
  const splitSorters = computed<{ local: SortControl[]; server: SortControl[] }>(() => {
    const paths = localColumnPaths.value;
    if (paths.size === 0) return { local: EMPTY_SORTERS, server: sorters.value };
    const local: SortControl[] = [];
    const server: SortControl[] = [];
    for (const s of sorters.value) (paths.has(s.field) ? local : server).push(s);
    return { local, server };
  });

  /** `true` while the query deliberately drops user sorters to keep search relevance. */
  function sortersIgnored(): boolean {
    return ignoreSortersWhenSearched.value && !!searchTerm.value;
  }

  /** Reads the value a sorter orders by — a display column's `sortValue` wins. */
  const sortValueOf = createSortValueReader(opts.displayColumns, askApp);

  /** The app-authored scope, read live — the query, local sort and chrome all go through these. */
  const forceFilters = computed(() => toValue(queryOpts?.forceFilters));
  // The one fallback to the cell locale: the zone the cells, the chips and the date filters
  // all read.
  const timeZone = computed(() => toValue(queryOpts?.timeZone) ?? cellLocale?.timezone.value);
  const weekStart = computed(
    () => toValue(queryOpts?.weekStart) ?? weekStartOf(cellLocale?.locale.value),
  );
  /**
   * Turns a typed filter value into what the server accepts (date periods in
   * `timeZone`, boolean text → boolean). Rebuilt when the columns, the zone or
   * the week start change; "today" is read at each query build.
   */
  const encodeCondition = computed(() =>
    createColumnValueEncoder(allColumns.value, {
      timeZone: timeZone.value,
      weekStart: weekStart.value,
    }),
  );
  /** Filters the page address is too short for. */
  const urlLeftOut = shallowRef<string[]>([]);
  /** A server may take fewer operators on a column (`filterOps`), such as an OData service. */
  const takesList: BuildTableQueryOptions["takesList"] = (path, op) => {
    const ops = allColumns.value.find((c) => c.path === path)?.filterOps;
    return !ops || ops.includes(op);
  };
  const forceSorters = computed(() => toValue(queryOpts?.forceSorters) ?? []);

  /** Whether a date filter is set — the only filters a zone or week-start change affects. */
  function hasFilledTemporalFilter(): boolean {
    for (const c of allColumns.value) {
      if (!c.valueKind || !isTemporalKind(columnFilterKind(c))) continue;
      if (filters.value[c.path]?.some(isFilled)) return true;
    }
    return false;
  }

  function applyLocalSort<T extends Record<string, unknown>>(rows: T[]): T[] {
    // A query function that owns its ordering (static/local mode) has already
    // sorted the whole dataset by every sorter — re-sorting the page here
    // would repeat the work and, past page 1, contradict it.
    if (queryOpts?.preSorted) return rows;
    if (splitSorters.value.local.length === 0 || sortersIgnored()) return rows;
    // Sort by the FULL sorter list, in the same merge order the query uses:
    // the server already ordered the page by its own fields, so those are a
    // no-op tiebreak here, and a local sorter slots in at its real priority
    // instead of overriding everything before it.
    const forced = forceSorters.value;
    const merged = forced.length ? mergeSorters(forced, sorters.value) : sorters.value;
    return sortRowsLocally(rows, merged, sortValueOf, exactFieldsOf(allColumns.value));
  }

  /**
   * The query's view of the model, gated to the fields this caller can use.
   * This is the guarantee that no table state sends a field the server does
   * not expose: presets and URLs are pruned on apply, but `setFieldFilter`,
   * `addFilterField`, `v-model` writes, `setResidualFilters` and the like
   * write straight to the model. `$select` is gated by the column list
   * (`knownFields.columns`, then client-owned columns are stripped); filters
   * and residual conditions by the server-backed columns. `forceFilters` /
   * `forceSorters` are app-authored and never gated. Memoized: pages,
   * window blocks and exports reuse it.
   */
  const queryModel = computed(() => {
    const model = {
      columnNames: columnNames.value,
      filters: filters.value,
      sorters: splitSorters.value.server,
      residual: residualFilters.value,
      stripped: [] as string[],
    };
    const known = knownFields.value;
    if (!known) return model;
    const { snapshot, dropped } = prunePresetSnapshot(
      {
        columns: { columnNames: model.columnNames },
        filterOps: model.filters,
        sorters: model.sorters,
      },
      known,
    );
    const residual = pruneResidualFilters(model.residual, known.server);
    return {
      // Gated in `buildCurrentQuery` with any `columnPaths` override, and
      // never widened to every column the way a preset's names are.
      columnNames: model.columnNames,
      filters: snapshot.filterOps!,
      sorters: snapshot.sorters!,
      residual: residual.kept,
      stripped: [...new Set([...(dropped?.fields ?? []), ...(residual.dropped?.fields ?? [])])],
    };
  });

  /** Stripped path sets already warned about — one dev warning per set. */
  const warnedStripped = new Set<string>();
  function warnStripped(): void {
    const key = queryModel.value.stripped.join(", ");
    if (!DEV || !key || warnedStripped.has(key)) return;
    warnedStripped.add(key);
    console.warn(`[atscript-ui] Query leaves out fields this table cannot use: ${key}.`);
  }

  function buildCurrentQuery(buildOpts?: BuildQueryOptions): Uniquery {
    // narrowed-meta gate over the server-returnable field set (`fetchableFields`,
    // includes `@ui.table.exclude` fields that are never columns). Falls back to
    // the column paths when a synthetic def carries no `fetchableFields`.
    const available: ReadonlySet<string> =
      tableDef.value?.fetchableFields ?? knownFields.value?.columns ?? new Set<string>();
    const extra = new Set<string>();
    // selectWith: the columns the query is for — the visible ones, or an export's own list
    // (a `@ui.valueLabel` text travels this way)
    const asked = buildOpts?.columnPaths
      ? allColumns.value.filter((c) => buildOpts.columnPaths!.includes(c.path))
      : columns.value;
    for (const c of asked) {
      const text = buildOpts?.withoutTexts?.includes(c.path) ? c.valueLabel?.path : undefined;
      for (const p of c.selectWith ?? []) if (p !== text && available.has(p)) extra.add(p);
    }
    // alwaysSelected: same gate
    for (const p of toValue(queryOpts?.alwaysSelected) ?? []) if (available.has(p)) extra.add(p);
    // The columns a delegated action's `idMap` reads (beyond `preferredId`,
    // which the server adds itself): its identifiers are built from them.
    const def = tableDef.value;
    if (def?.identifierFields && def.identifierFields !== def.preferredId)
      for (const p of def.identifierFields)
        if (available.has(p) && !def.preferredId.includes(p)) extra.add(p);
    // The label an action names a row by (`identifierText`), kept when its column is hidden.
    if (def?.label && available.has(def.label.field)) extra.add(def.label.field);
    const model = queryModel.value;
    warnStripped();
    const known = knownFields.value;
    const localPaths = localColumnPaths.value;
    const requested = buildOpts?.columnPaths ?? model.columnNames;
    const visibleColumnPaths = requested.filter(
      (p) => !localPaths.has(p) && (!known || known.columns.has(p)),
    );
    return buildTableQuery({
      visibleColumnPaths,
      extraSelect: extra.size ? [...extra] : undefined,
      sorters: model.sorters,
      forceSorters: forceSorters.value,
      filters: buildOpts?.filters ? { ...model.filters, ...buildOpts.filters } : model.filters,
      encodeCondition: encodeCondition.value,
      takesList,
      residualFilters: model.residual,
      forceFilters: forceFilters.value,
      search: searchTerm.value || undefined,
      ignoreSorters: sortersIgnored(),
      includeActions: buildOpts?.includeActions ?? includeActions.value,
    });
  }

  function dispatchPages(
    query: Uniquery,
    page: number,
    size: number,
    ...options: RequestOptions
  ): Promise<LoadedPage> {
    // It may read from anywhere.
    if (queryOpts?.fn) {
      return learn(Promise.resolve(queryOpts.fn(query, page, size, ...options)), {
        isOther: true,
        signal: options[0]?.signal,
      });
    }
    const crud = tableDef.value?.crud;
    if (crud && "query" in crud && !("pages" in crud)) {
      return queryPage(query, page, size, ...options);
    }
    return learn(
      client().pages(query as Parameters<ClientLike["pages"]>[0], page, size, ...options),
      options[0],
    );
  }

  /**
   * A page of a source that lists rows but reports no total (`/meta` `crud` without
   * `pages`): one row more is asked for, to know whether another page follows.
   */
  async function queryPage(
    query: Uniquery,
    page: number,
    size: number,
    ...options: RequestOptions
  ): Promise<LoadedPage> {
    const skip = (page - 1) * size;
    const part = {
      ...query,
      controls: { ...query.controls, $skip: skip, $limit: size + 1 },
    } as Parameters<ClientLike["query"]>[0];
    const rows = (await learn(client().query(part, ...options), options[0])) as Row[];
    const more = rows.length > size;
    const count = skip + rows.length;
    const data = more ? rows.slice(0, size) : rows;
    const pages = Math.ceil(count / size);
    return passAge(rows, { data, count, page, itemsPerPage: size, pages, more });
  }

  // ── Texts of codes and cells ─────────────────────────────
  const valueHelpTexts = createValueHelpTexts(texts, opts.clientFactory);
  const { text: readText } = valueHelpTexts;
  // The dictionary bindings a cell has read a text of (`valueText` but a `peek`,
  // `cellText`, `cellItems` — not `textOptions`, the chips' and the export's): a
  // `@ui.table.component` column preloads its texts once its cell has read one.
  const textsRead = new WeakSet<ValueHelpInfo>();
  const valueText: typeof readText = (column, value, o) => {
    if (column.valueHelpInfo && !o?.peek) textsRead.add(column.valueHelpInfo);
    return readText(column, value, o);
  };

  async function loadValueTexts(
    columns: readonly ColumnDef[],
    rows: readonly Record<string, unknown>[],
    options?: { isStrict: boolean },
  ): Promise<void> {
    const load = options?.isStrict ? valueHelpTexts.read : valueHelpTexts.load;
    await Promise.all(
      columns.flatMap((c) => (c.valueHelpInfo ? [load(c.valueHelpInfo, cellCodes(c, rows))] : [])),
    );
  }

  // How the table words its values — the cells, the filter chips and pills, the export.
  const textOptions = computed<CellTextOptions>(() => ({
    locale: cellLocale?.locale.value,
    timeZone: timeZone.value,
    // "1,082 rows" beside the numbers of the cells.
    t: (id, params) => texts.t(id, params, cellLocale?.locale.value),
    valueText: readText,
  }));
  const cellTextOptions = computed<CellTextOptions>(() => ({ ...textOptions.value, valueText }));
  const cellTexts = createCellTexts(() => cellTextOptions.value);
  // The app's `translate` words some of them.
  const cellText: typeof cellTexts.cellText = (row, column) =>
    askApp("cellText", () => cellTexts.cellText(row, column), "");
  const cellItems: typeof cellTexts.cellItems = (row, column) =>
    askApp("cellItems", () => cellTexts.cellItems(row, column), undefined);
  // A cell's `@ui.table.classes` / `styles` / `attr` and the filters' value pickers.
  const cellBindings = createCellBindings({
    tableDef,
    searchTerm,
    filters,
    sorters,
    t,
    ask: askApp,
  });
  const valuePickers = createValuePickers({
    tableDef,
    forceFilters,
    filters,
    residualFilters,
    source: { texts, clientFactory: opts.clientFactory },
  });

  /**
   * A page of the table's rows (the query's, a window range's): as it lands,
   * its codes read their dictionary texts — one batched request per labelled
   * column (a `@ui.table.component` one once its cell has read a text) — so
   * the cells rendering it find them. A page a newer query superseded never
   * lands: it reads nothing.
   */
  async function fetchRows(query: Uniquery, page: number, size: number) {
    const gen = generation;
    const result = await dispatchPages(query, page, size);
    if (gen === generation) preloadTexts((result.data ?? []) as Row[]);
    return result;
  }
  function preloadTexts(rows: Row[]): void {
    const shown = columns.value.filter(
      (c) => !c.component || (c.valueHelpInfo !== undefined && textsRead.has(c.valueHelpInfo)),
    );
    void loadValueTexts(shown, rows);
  }

  function resetPagination() {
    if (pagination.value.page !== 1) {
      skipPaginationWatch++;
      pagination.value = { ...pagination.value, page: 1 };
    }
  }

  // ── Shared cursor: orchestrator owns activeIndex so all four factories
  // read/write the same ref ───────────────────────────────────────────────
  /** -1 == nothing active. */
  const activeIndex = ref(-1);
  // Owned here too (not inside the nav controller) so `getActiveRow` below can
  // read it: the nav mode is what tells `activeIndex` apart as an absolute
  // (window) vs page-relative (pagination) index. Renderers flip it on mount.
  const navMode = ref<"pagination" | "window">("pagination");

  /**
   * Whether a sorter on a client-owned column does anything right now — the
   * one rule every surface that renders a sort affordance reads, so the
   * header and the config dialog cannot disagree about it.
   *
   * Sorting a client-owned column happens in memory over the loaded page.
   * Window mode has no page: it caches rows by absolute index and drops them
   * as the viewport moves, so behind a server fetcher the order would shift
   * under the user as they scrolled. `preSorted` is the case where it would
   * not — the in-memory provider orders the whole dataset before it slices,
   * so every absolute index arrives already in place.
   */
  const localSortAvailable = computed(() => navMode.value !== "window" || !!queryOpts?.preSorted);
  // The one sortable-column rule: every sort affordance reads it.
  const sortableColumns = computed(() => {
    const localOk = localSortAvailable.value;
    return allColumns.value.filter((c) => c.sortable && (localOk || !c.local));
  });

  // ── Sub-factories (constructed in dependency order) ─────────────────────
  // `blockQuery` and `queryRows` are reactive — a table mounted while blocked
  // must run its first query as soon as the host unblocks it.
  const isHeld = computed(() => {
    const blocked = queryOpts?.blockQuery;
    return typeof blocked === "function" ? !!blocked() : !!blocked;
  });
  /** No query for rows is sent. */
  const isQueryBlocked = computed(() => isHeld.value || !areRowsAsked());

  // 1. Window fetcher: independent of selection/nav/main-action.
  const windowFetcher = createWindowFetcher({
    blockSize,
    dragReleaseDebounceMs,
    tableDef,
    totalCount,
    totalCountKnown,
    results,
    resultsStart,
    queryingNext,
    getGeneration: () => generation,
    isQueryBlocked: () => isQueryBlocked.value,
    buildCurrentQuery,
    dispatchPages: fetchRows,
    reportError,
    onLoaded: (page) => {
      refreshFailed = false;
      rowsAge.value = oldestOf([rowsAge.value, ageOf(page)]);
    },
    shownError: (error) => shownError(error, t),
  });
  const {
    windowCache,
    windowLoading,
    errors,
    topIndex,
    viewportRowCount,
    dataAt,
    loadingAt,
    errorAt,
    loadRange,
    queryNext,
    clearSettlements,
    resetWindow,
    forgetRequested,
  } = windowFetcher;
  units.push(windowFetcher);

  // 2. Shared accessor used by selection + main-action.
  // `activeIndex` lives in two different index spaces depending on nav mode, so
  // it must be resolved differently:
  //   • window  → ABSOLUTE row index (the window renderer sets it to
  //     `topIndex + offset`); rows live in the absolute-keyed window cache,
  //     so resolve via `dataAt`.
  //   • pagination → PAGE-RELATIVE index (the paginated renderer sets it to the
  //     row's position within the page AS SHOWN); the page lives in
  //     `renderedResults` — a local sort reorders `results`, so `results[idx]`
  //     would be another row.
  // Resolving both through `dataAt(abs)` silently broke pagination past page 1:
  // there `resultsStart > 0` shifts the cache keys, so a page-relative index
  // hit an empty slot and selection / main-action no-opped on every page but
  // the first.
  const renderedResults = computed(() => applyLocalSort(results.value));
  function getActiveRow(): Row | undefined {
    const idx = activeIndex.value;
    if (idx < 0) return undefined;
    return navMode.value === "window" ? dataAt(idx) : renderedResults.value[idx];
  }

  /**
   * The loaded rows in the order shown, with the index the `rowSelectable`
   * predicate sees: the cache by absolute index in window mode, the rendered
   * page otherwise — what "all rows on this page" and a header without its
   * own rows act on.
   */
  function loadedRows(): { rows: Row[]; indexOf?: (position: number) => number } {
    if (navMode.value !== "window") return { rows: renderedResults.value };
    const entries = [...windowCache.value].toSorted(([a], [b]) => a - b);
    return { rows: entries.map(([, row]) => row), indexOf: (i) => entries[i]![0] };
  }

  /**
   * The selection compares row objects (the default `rowValueFn`) by their
   * key — a refetch replaces every row object. A row without one (a type
   * without `@meta.id`, rows of the app) is only the same as itself.
   */
  // Memoised per row object (checked per row on every render / scroll); reading `tableDef.value` first keeps callers
  // reactive to it, and a new definition starts a new cache.
  let identityDef: TableDef | null = null;
  let identityCache = new WeakMap<object, unknown>();
  function selectionIdentity(given: unknown): unknown {
    const def = tableDef.value;
    // A model that is a `ref` of the app hands out proxies of the rows.
    const value = toRaw(given);
    if (value === null || typeof value !== "object") return value;
    if (def !== identityDef) {
      identityDef = def;
      identityCache = new WeakMap();
    }
    if (identityCache.has(value)) return identityCache.get(value);
    const fields = def?.preferredId ?? [];
    const isWhole =
      fields.length > 0 && fields.every((path) => getCellValue(value as Row, path) != null);
    const key = isWhole ? stableValueKey(extractIdentifier(value, fields)) : value;
    identityCache.set(value, key);
    return key;
  }

  // 3. Selection.
  const selection = createSelectionApi(
    { ...selectionOpts, identityOf: selectionIdentity, ask: askApp },
    { getActiveRow, activeIndex, windowCache, loadedRows },
  );
  const {
    selectedRows,
    querySelection,
    selection: tableSelection,
    selectedCount,
    rowValueFn,
    rowByValue,
    rowByIdentity,
    rowOf,
    selectedRowObjects,
    isPkSelected,
    rowSelectable,
    isRowSelectable,
    selectableRows,
    selectableCount,
    selectAll,
    deselectAll,
    toggleAll,
    selectAllState,
    loadedEligiblePks,
    loadedSelectedCount,
    clearSelection,
    toggleActiveSelection,
    toggleRow,
  } = selection;

  // 3b. Query selection ("Select all N matching").
  const hasQueryTargetAction = computed(() => {
    const rows = tableDef.value?.actions.rows ?? [];
    const shown = rowActionsPolicy.value.apply({ default: undefined, others: [], rows });
    return shown.rows.some((a) => !!a.queryTarget);
  });

  const canSelectAllMatching = computed(
    () =>
      allowSelectAllMatching.value &&
      selectMode.value === "multi" &&
      !queryOpts?.fn &&
      // The offer names the count.
      totalCountKnown.value &&
      // More rows match than are loaded (ineligible loaded rows included —
      // they are no reason to offer more).
      totalCount.value > windowCache.value.size &&
      hasQueryTargetAction.value,
  );

  /**
   * The filter / search / index of the query the table would send now; `without` and `instead`: see
   * `GroupedSource.scope`.
   */
  function currentSelectionQuery(without?: string, instead?: readonly FilterCondition[]) {
    const model = queryModel.value;
    let { filters, residual } = model;
    warnStripped();
    if (without !== undefined && instead) {
      // In its place among the others: a scope is the same only with the same order.
      if (instead.length > 0 || filters[without]) {
        filters = { ...filters, [without]: [...instead] };
      }
    } else if (without !== undefined) {
      const { [without]: _, ...others } = filters;
      filters = others;
      residual = residual.filter((expr) => filterExprFields(expr).some((f) => f !== without));
    }
    return selectionQueryOf(
      buildTableQuery({
        visibleColumnPaths: [],
        sorters: EMPTY_SORTERS,
        filters,
        encodeCondition: encodeCondition.value,
        takesList,
        residualFilters: residual,
        forceFilters: forceFilters.value,
        search: searchTerm.value || undefined,
      }),
    );
  }

  // Offered once every loaded eligible row is picked — the step before it.
  const selectAllOffer = computed(() => {
    if (querySelection.value || !canSelectAllMatching.value) return false;
    const loaded = loadedEligiblePks.value.length;
    return loaded > 0 && loadedSelectedCount.value === loaded;
  });

  function selectAllMatching(): void {
    if (!canSelectAllMatching.value) return;
    selection.enterQuerySelection(currentSelectionQuery(), totalCount.value);
  }

  // Invalidation: a query selection belongs to its filter / search / index.
  // The getter only builds the query while one is held; sorting, columns,
  // paging and scrolling leave the signature unchanged.
  // `holding` (not `querySelection`) gates it: excluding a row or a count
  // refresh replaces the selection object without touching the scope.
  const holdingQuerySelection = computed(() => querySelection.value !== null);
  onChange(
    () => (holdingQuerySelection.value ? selectionSignature(currentSelectionQuery()) : null),
    (live) => {
      const q = querySelection.value;
      if (live === null || !q || live === q.signature) return;
      querySelection.value = null;
      selectionOpts?.onSelectionReset?.({ reason: "scope" });
    },
  );
  // Same-scope refetches refresh the match count and keep the exclusions —
  // a failed one (which zeroes `totalCount`) leaves the count alone.
  onChange([totalCount, querying], ([count, busy]) => {
    const q = querySelection.value;
    if (!q || busy || queryError.value || count === q.total) return;
    // `invalidate()` zeroes the count before anything is loaded again.
    if (count === 0 && windowCache.value.size === 0) return;
    querySelection.value = { ...q, total: count };
  });
  // An explicit selection written from outside ends a query selection.
  onChange(selectedRows, (rows) => {
    if (rows.length > 0 && querySelection.value) querySelection.value = null;
  });

  // 3c. How an action names a targeted row — the dialog's chips and `$1`:
  // the loaded row each identifier points at (compared like a query
  // selection's exclusions) lends its label; a map built only for a table
  // whose rows declare one.
  function identifierText(id: Record<string, unknown>): string {
    const key = formatIdentifier(id, tableDef.value?.preferredId ?? []);
    const label = tableDef.value?.label;
    const row = label && rowByIdentity.value.get(selectionIdentity(id));
    return row ? arrangeText(key, getCellValue(row, label.field), label.arrangement) : key;
  }
  const actionForm = createActionForm({
    request: actionFormRequest,
    display: actionFormDisplay,
    run: actionFormRun,
    client,
    texts,
    locale: opts.locale,
    identifierText,
  });
  units.push(actionForm);

  const resolveHref = opts.actions?.resolveHref;

  /** Deleted rows are not selected any more, also where the selection keeps rows it does not see. */
  function deselectDeleted(ids: Record<string, unknown>[]): void {
    const deleted = new Set(ids.map(stableValueKey));
    const fields = tableDef.value?.preferredId ?? [];
    const kept = selectedRows.value.filter((value) =>
      collectIdentifiers(state, [value], fields).every((id) => !deleted.has(stableValueKey(id))),
    );
    if (kept.length < selectedRows.value.length) selectedRows.value = kept;
  }

  // 4. Actions namespace. Built before `mainAction` so the registry's fallback
  // path can resolve `actions.default.row` and call `actions.trigger`. Refetch
  // policy is honored inline inside `invoke` — `createActions` calls
  // `refresh` directly when the per-call + root-prop gates allow it.
  const refreshOnAction = () =>
    opts.actions?.refreshOnAction?.() !== false && host?.refreshOnAction() !== false;
  const onResolved: RowsHost["onResolved"] = (...told) => {
    opts.actions?.onResolved?.(...told);
    host?.onResolved(...told);
  };
  const actionsNs = createActions({
    // `trigger` / `href` run against the finished state (called only after it is built).
    state: () => state,
    tableDef,
    t,
    client,
    removeIcon: env.removeIcon,
    rowDelete: () => rowDelete.value,
    refresh: () => asHost.refreshAfterAction(),
    onRemoved: deselectDeleted,
    refreshOnAction,
    onResolved,
    // The rows a query-targeted run touched have changed: its selection is spent.
    onTargetSettled: clearSelection,
  });
  const { actions } = actionsNs;
  units.push(actionsNs);

  // 5. Main-action registry — falls back to the row's default action when no
  // listener is registered. The default is resolved through the same per-row
  // pipeline as the row-actions cell (`resolveRowActions`: the row's
  // `$actions` / `$disabledReasons` gate + the `:row-actions` policy), so an
  // excluded default, or one the server hid or disabled for that row, does
  // not fire on Enter / double-click, and `overrides` (e.g. `promptText`)
  // apply. It then routes through `actions.trigger`, so keyboard-Enter honours
  // `promptText` / `inputForm` exactly like a click on the action — and a
  // disabled default is refused there. It runs only on a user's Enter /
  // double-click, so after `state` is built below.
  const mainAction = createMainActionRegistry({
    host,
    getActiveIndex: () => activeIndex.value,
    getActiveRow,
    getDefaultRowAction: () => actions.default.row,
    invokeFallback: (row, event) => {
      const action = resolveRowActions(state, row, { withRows: false }).default;
      if (action) void actions.trigger(action, { row, event });
    },
  });
  const {
    hasMainActionListener,
    hasMainActionAvailable,
    registerMainActionListener,
    tellMainAction,
    requestMainAction,
    runMainAction,
  } = mainAction;

  // 6. Nav controller — reads/writes the orchestrator-owned `navMode` passed in.
  const nav = createNavController({
    activeIndex,
    navMode,
    totalCount,
    results,
    viewportRowCount,
    topIndex,
    hasMainActionAvailable,
    requestMainAction,
    toggleActiveSelection,
  });
  const { navViewportRowCount, setActive, clearActive, handleNavKey } = nav;
  units.push(nav);

  const presetGateOpen = () => (opts.preset?.presetsHandle ? presetInternals.gate.value : true);
  /** The first query need not wait for the presets or the URL any more. */
  const gatesOpen = () => presetGateOpen() && queryOpts?.urlQueryReady?.value !== false;
  // No rows to speak of yet: the table definition is on its way, or its first
  // query waits for the URL or the presets.
  const loading = computed(() => {
    if (querying.value) return true;
    if (metadataError.value) return false;
    if (tableDef.value === null) return loadingMetadata.value;
    if (queryOpts?.queryOnMount === false || isQueryBlocked.value) return false;
    return !gatesOpen();
  });

  // ── Groups and totals ───────────────────────────────────────────────────
  // Their queries are those of the parts that show them (`createTableGroups`, `createTableTotals`).
  /** Counts the refreshes somebody asked for, also while the rows are not asked for. */
  const refreshes: ReactiveTableState["grouped"]["refreshes"] = shallowRef({ all: 0, loud: 0 });
  function refreshGrouped(silent: boolean, since?: number): void {
    const { all, loud } = refreshes.value;
    refreshes.value = { all: all + 1, loud: silent ? loud : loud + 1, since };
  }
  const isGroupedAsked = () => queryOpts?.queryOnMount !== false || refreshes.value.all > 0;
  const groupedReady = computed(
    () => grouping.value !== null && allColumns.value.length > 0 && gatesOpen() && isGroupedAsked(),
  );
  const settledChanges = shallowRef(0);
  const grouped: GroupedSource = {
    isOn: groupingModel.isOn,
    hasServer: !queryOpts?.fn,
    explain: groupingModel.explain,
    reload,
    offered: groupingModel.offered,
    ready: groupedReady,
    isHeld,
    hasNoTotals: computed(
      () =>
        groupingModel.isOn.value && !!searchTerm.value && tableDef.value?.totals?.search === false,
    ),
    waiting: computed(
      () =>
        groupingModel.isOn.value &&
        !isHeld.value &&
        !groupedReady.value &&
        !metadataError.value &&
        isGroupedAsked(),
    ),
    scope: currentSelectionQuery,
    base: () => selectionQueryOf({ filter: forceFilters.value ?? {}, controls: {} }),
    clock: computed(() => ({ timeZone: timeZone.value, weekStart: weekStart.value })),
    typed: () => [filters.value, residualFilters.value, searchTerm.value],
    settled: settledChanges,
    settle() {
      settledChanges.value++;
    },
    isRestoring: () => hydratingFromUrl,
    refreshes,
    resolve(input) {
      const resolved = groupingModel.resolve.value?.(input);
      return resolved?.grouping ?? { by: [], totals: [] };
    },
    report: groupingModel.report,
    chartNames,
    goTo(address) {
      followLink(address, { client: client(), resolveHref: state.resolveHref }).catch(
        (error: unknown) => console.error("[atscript-ui] The link of a group failed:", error),
      );
    },
    async aggregate(query, options) {
      return (await learn(client().aggregate(query as never, options), options)) as Row[];
    },
    reportError,
  };

  // ── Query engine ────────────────────────────────────────────────────────
  const debouncedFilterQuery = debounce(() => {
    if (queryDetected) scheduleQuery();
  }, FILTER_DEBOUNCE_MS);

  let running = false;
  /** Whether the last query asked for the actions of its rows. */
  let askedActions: boolean | undefined;
  /** `invalidate` threw away a loud query, and nothing has loaded since. */
  let loudDiscarded = false;
  /** A query has brought its rows once. */
  let landed = false;
  /** What the loaded rows are; `undefined`: there are none. */
  let landedFor: { query: Uniquery; place: string } | undefined;
  /**
   * The last rows, while others cannot be loaded without a connection: the user may go back, and
   * take a filter away.
   */
  let kept: (LoadedRows & { for: typeof landedFor }) | undefined;
  /** A silent refresh failed and was reported, and no row has come since, nor a loud query. */
  let refreshFailed = false;

  async function runQuery(kind: QueryErrorKind, silentRefresh = false) {
    if (isQueryBlocked.value) return;
    // This query reads the live filters and search term, so a pending
    // debounced filter query would only repeat it. A silent refresh that
    // carries such a pending change (`mustRefresh`) runs it as the user's
    // query: loud, from the top, errors shown. So does one that replaces a loud
    // query still running, or one `invalidate` threw away before any row came: its answer
    // (or error) is the one the user waits for.
    const awaited = querying.value || (loudDiscarded && windowCache.value.size === 0);
    const silent = silentRefresh && !mustRefresh.value && !awaited;
    loudDiscarded = false;
    debouncedFilterQuery.cancel();
    mustRefresh.value = false;
    // Snap viewport back to top on a non-initial query so we don't render
    // past the new dataset's end after the cache wipe. Skipped for a silent
    // refresh — it must not disturb the user's current scroll position.
    if (!silent && kind !== "initial" && topIndex.value !== 0) {
      topIndex.value = 0;
    }
    const thisGen = ++generation;
    clearSettlements();
    if (!silent) {
      refreshFailed = false;
      queryRuns++;
      querying.value = true;
    }
    queryDetected = true;
    askedActions = includeActions.value;

    let query: Uniquery | undefined;
    try {
      query = buildCurrentQuery();
      // More than one block may be there: in a window table, and in one that scrolls endlessly.
      const isPage =
        viewportRowCount.value <= 0 && results.value.length <= pagination.value.itemsPerPage;
      // `null`: a newer query took over.
      const loaded = silent && !isPage ? await refreshBlocks(query) : await loadPage(query);
      if (loaded === null || thisGen !== generation) return;
      land(loaded);
      landedFor = { query, place: placeOf() };
      kept = undefined;
    } catch (err) {
      if (thisGen !== generation) return;
      const error = err instanceof Error ? err : new Error(String(err));
      const hasRows = query !== undefined && isByLoss(err) && keepRows(query);
      if (silent || hasRows) {
        // A timer fails again and again while the server is away.
        if (!silent) reportError(error, kind);
        else if (!refreshFailed) reportError(error, "refresh");
        refreshFailed = silent;
        // The blocks on their way were dropped for this query: they are free to be asked for
        // again, and the new cache makes the viewport do so.
        if (windowLoading.value.size > 0) {
          windowLoading.value = new Set();
          forgetRequested();
          windowCache.value = new Map(windowCache.value);
        }
        return;
      }
      queryError.value = isTooLong(error)
        ? new Error(t("UI_TABLE_QUERY_TOO_LONG"), { cause: error })
        : shownError(error, t);
      landedFor = undefined;
      rowsAge.value = undefined;
      results.value = [];
      windowCache.value = new Map();
      windowLoading.value = new Set();
      forgetRequested();
      totalCount.value = 0;
      totalCountKnown.value = true;
      reportError(error, kind);
    } finally {
      if (thisGen === generation) querying.value = false;
    }
  }

  /** What names the rows of a query beside the query itself. */
  const placeOf = () =>
    navMode.value === "window" || viewportRowCount.value > 0
      ? "window"
      : `${pagination.value.page} ${pagination.value.itemsPerPage}`;

  /** Whether the rows of `query` are there although the server gave no answer. */
  function keepRows(query: Uniquery): boolean {
    const isFor = (found: typeof landedFor) =>
      found !== undefined && found.place === placeOf() && hasRowsOf(found.query, query);
    if (landedFor && !isFor(landedFor)) {
      kept = {
        for: landedFor,
        data: results.value,
        start: resultsStart.value,
        count: totalCount.value,
        more: !totalCountKnown.value,
        cache: windowCache.value,
        top: topIndex.value,
        age: rowsAge.value,
      };
    } else if (!landedFor && kept && isFor(kept.for)) {
      land(kept);
      landedFor = kept.for;
    }
    if (!isFor(landedFor)) return false;
    if (rowsAge.value) rowsAge.value = { ...rowsAge.value, isOld: true };
    return true;
  }

  function land({ data, start, count, more, cache, top, age }: LoadedRows): void {
    rowsAge.value = age;
    landed = true;
    refreshFailed = false;
    if (topIndex.value !== top) topIndex.value = top;
    windowCache.value = cache;
    windowLoading.value = new Set();
    errors.value = new Map();
    // Blocks fetched while the query was in flight are gone with the old cache.
    forgetRequested();
    results.value = data;
    resultsStart.value = start;
    totalCount.value = count;
    totalCountKnown.value = !more;
    queryError.value = null;
  }

  function pageOf(count: number) {
    const { page: asked, itemsPerPage } = pagination.value;
    const page = Math.min(asked, Math.max(1, Math.ceil(count / itemsPerPage)));
    const start = (page - 1) * itemsPerPage;
    return { page, start, end: Math.min(start + itemsPerPage, count) };
  }

  function partOf(count: number) {
    const viewport = viewportRowCount.value;
    if (viewport <= 0) return { ...pageOf(count), top: topIndex.value };
    const top = Math.max(0, Math.min(topIndex.value, count - viewport));
    const end = blockStartFor(top + viewport - 1, blockSize) + blockSize;
    return { page: pagination.value.page, start: blockStartFor(top, blockSize), end, top };
  }

  function replaceRows(list: Row[], data: Row[]): void {
    // A query under way read the rows of before. One that is only scheduled reads the new ones.
    generation++;
    clearSettlements();
    if (!queryFlush) querying.value = false;
    const { page, start, top } = partOf(list.length);
    if (page !== pagination.value.page) {
      skipPaginationWatch++;
      pagination.value = { ...pagination.value, page };
    }
    const cache = new Map(data.map((row, i) => [start + i, row]));
    land({ data, start, cache, count: list.length, top, age: undefined });
    preloadTexts(data);
  }

  /** What a query brought: the rows from absolute index `start`, and the viewport's top. */
  interface LoadedRows extends Pick<LoadedPage, "count" | "more"> {
    data: Row[];
    start: number;
    cache: Map<number, Row>;
    top: number;
    age: DataAge | undefined;
  }

  /**
   * The page the pagination names — in window mode the block that holds its first row, as
   * `loadRange` streams the rest. A page past the last one (its rows were deleted) turns to
   * the last page.
   */
  async function loadPage(query: Uniquery): Promise<LoadedRows | null> {
    const gen = generation;
    const { page, itemsPerPage } = pagination.value;
    const windowed = viewportRowCount.value > 0;
    const size = windowed ? blockSize : itemsPerPage;
    let at = size === itemsPerPage ? page : Math.floor(((page - 1) * itemsPerPage) / size) + 1;
    let result = await fetchRows(query, at, size);
    const last = Math.ceil(result.count / size);
    if (!windowed && result.data.length === 0 && last > 0 && at > last && gen === generation) {
      at = last;
      skipPaginationWatch++;
      pagination.value = { ...pagination.value, page: last };
      result = await fetchRows(query, at, size);
    }
    if (gen !== generation) return null;
    const data = result.data as Row[];
    const start = (at - 1) * size;
    const cache = new Map(data.map((row, i) => [start + i, row]));
    const { count, more } = result;
    return { data, start, cache, count, more, top: topIndex.value, age: ageOf(result) };
  }

  /**
   * A silent refresh of a window table: the blocks the viewport shows, so its rows are
   * replaced in place — again while the user scrolls to other blocks meanwhile, or the
   * dataset got too short for the scroll position. Without a viewport (endless scrolling with
   * `queryNext`): the blocks of all rows that are there.
   */
  async function refreshBlocks(query: Uniquery): Promise<LoadedRows | null> {
    const gen = generation;
    const all = viewportRowCount.value <= 0 && {
      from: resultsStart.value,
      rows: results.value.length,
    };
    const shown = windowCache.value;
    const blocks = new Map<number, Row[]>();
    const ages: DataAge[] = [];
    let count = Number.POSITIVE_INFINITY;
    let more: boolean | undefined;
    let top: number;
    for (;;) {
      const viewport = all ? all.rows : viewportRowCount.value;
      top = Math.max(0, Math.min(all ? all.from : topIndex.value, count - viewport));
      const missing = pageAlignedBlocksFor(top, Math.max(1, viewport), blockSize).filter(
        (b) => !blocks.has(b.firstIndex) && (b.firstIndex === 0 || b.firstIndex < count),
      );
      if (missing.length === 0) break;
      const pages = await Promise.all(missing.map((b) => fetchRows(query, b.page, blockSize)));
      if (gen !== generation) return null;
      missing.forEach((b, i) => blocks.set(b.firstIndex, pages[i]!.data as Row[]));
      ages.push(...pages.map(ageOf));
      const end = pages.reduce((a, b) => (b.count > a.count ? b : a));
      ({ count, more } = end);
    }
    const cache = new Map<number, Row>();
    // Rows that landed since (a scroll loads its blocks with the same query).
    for (const [i, row] of windowCache.value) if (shown.get(i) !== row) cache.set(i, row);
    for (const [first, rows] of blocks) rows.forEach((row, i) => cache.set(first + i, row));
    const start = blockStartFor(top, blockSize);
    const data: Row[] = [];
    for (let i = start; cache.has(i); i++) data.push(cache.get(i)!);
    const age = oldestOf(ages);
    return { data, start, cache, count, more, top: all ? topIndex.value : top, age };
  }

  // Microtask-coalesced query scheduler. Multiple `scheduleQuery` calls in
  // the same synchronous block (whether from watchers or from `query()`)
  // collapse into one `runQuery` invocation. The first scheduled kind wins.
  // Set `querying.value = true` synchronously so consumers checking the flag
  // right after `query()` see the loading state immediately.
  // A coalesced batch is silent only while EVERY scheduled query in it is
  // silent; the first loud schedule flips it false ("loud wins"), so a user
  // query landing in the same tick as a silent refresh still shows its spinner.
  let pendingSilent = true;
  // The scheduled flush; settles once its query has been processed.
  let queryFlush: Promise<void> | null = null;

  function scheduleQuery(kind: QueryErrorKind = "query", opts?: QueryOptions): void {
    if (isQueryBlocked.value) return;
    if (tableDef.value === null) return;
    // `opts?.silent ?? false` (NOT `if (opts)`): `query` may be wired straight
    // to `@click`, which passes a MouseEvent as `opts` — its absent `silent`
    // correctly reads as a loud query.
    if (!(opts?.silent ?? false)) {
      pendingSilent = false;
      querying.value = true;
    }
    queryFlush ??= Promise.resolve().then(() => {
      const silent = pendingSilent;
      pendingSilent = true;
      queryFlush = null;
      return runQuery(kind, silent);
    });
  }

  function reload(): boolean {
    if (!metadataError.value || !opts.reload) return false;
    opts.reload();
    return true;
  }

  function query(opts?: QueryOptions): void {
    reload();
    refreshGrouped(opts?.silent ?? false);
    scheduleQuery("query", opts);
  }

  /**
   * After an action: as `query({ silent: true })`. Loud only where no rows stand that could stay:
   * the table shows an error, or has loaded nothing yet.
   */
  function refreshAfterAction(): void {
    // The user has just changed something: a failure is told, also after one of a timer.
    refreshFailed = false;
    refreshGrouped(true);
    scheduleQuery("query", { silent: landed && queryError.value === null });
  }

  // All parts of the page together: they hear of it in the same tick. What the server has answered
  // since the loss is not asked for again.
  onChange(renewals, () => {
    if (isGroupedAsked()) refreshGrouped(true, DEVICE_ONLY);
    if (queryDetected && rowsAge.value?.isOld) scheduleQuery("query", { silent: true });
  });
  onChange(isCut, (cut) => {
    if (cut) return;
    opts.onNetworkBack?.();
    if (isGroupedAsked()) refreshGrouped(true, lostAt());
    const isRead = !queryError.value && errors.value.size === 0 && isSince(rowsAge.value, lostAt());
    // Rows that were never asked for are not wanted now either.
    if (queryDetected && !isRead)
      scheduleQuery("query", { silent: landed && queryError.value === null });
  });

  function requestRefresh(): void {
    mustRefresh.value = true;
    scheduleQuery();
  }

  // Joins the coalesced flush: watchers for edits made in the same tick (a
  // search term set right before the call) run first, so the one query covers
  // them and starts from their page.
  async function queryImmediate(opts?: QueryOptions): Promise<void> {
    reload();
    refreshGrouped(opts?.silent ?? false);
    scheduleQuery("query", opts);
    await queryFlush;
  }

  function invalidate(): void {
    refreshGrouped(false);
    // The query in flight is discarded, and its loading with it; a scheduled one keeps its own.
    generation++;
    if (!queryFlush) {
      loudDiscarded ||= querying.value;
      querying.value = false;
    }
    results.value = [];
    rowsAge.value = undefined;
    landedFor = undefined;
    kept = undefined;
    resetWindow();
    resultsStart.value = (pagination.value.page - 1) * pagination.value.itemsPerPage;
    totalCount.value = 0;
    totalCountKnown.value = true;
  }

  // ── Mutators ────────────────────────────────────────────────────────────
  function writeColumnWidth(path: string, width: string) {
    const entry = columnWidths.value[path];
    if (!entry || entry.w === width) return;
    columnWidths.value = {
      ...columnWidths.value,
      [path]: { ...entry, w: width },
    };
  }

  function setResidualFilters(exprs: FilterExpr[]): void {
    const next = normalizeResidualFilters(exprs);
    if (!sameResidualFilters(next, residualFilters.value)) residualFilters.value = next;
  }

  // ── Public state object ─────────────────────────────────────────────────
  const state: ReactiveTableState = {
    tableDef,
    loadingMetadata,
    columnNames,
    columns,
    allColumns,
    columnWidths,
    filterFields,
    filters,
    residualFilters,
    sorters,
    grouping,
    charts,
    dimensions: groupingModel.dimensions,
    measures: groupingModel.measures,
    grouped,
    results,
    renderedResults,
    resultsStart,
    windowCache,
    windowLoading,
    topIndex,
    viewportRowCount,
    navViewportRowCount,
    querying,
    loading,
    queryingNext,
    totalCount,
    totalCountKnown,
    loadedCount,
    pagination,
    queryError,
    metadataError,
    lastError,
    rowsAge: computed(() => rowsAge.value),
    mustRefresh,
    forceFilters,
    forceSorters,
    timeZone,
    searchTerm,
    ignoreSortersWhenSearched,
    configDialogOpen,
    configTab,
    configTabs,
    filterDialogColumn,
    selectedRows,
    selectedCount,
    querySelection,
    selection: tableSelection,
    allowSelectAllMatching,
    selectMode,
    loadedEligiblePks,
    loadedSelectedCount,
    canSelectAllMatching,
    selectAllOffer,
    selectAllMatching,
    rowValueFn,
    rowByValue,
    rowOf,
    selectedRowObjects,
    clientFactory: opts.clientFactory,
    valueText,
    loadValueTexts,
    textOptions,
    cellText,
    cellItems,
    cellBindings,
    cellStatusMap,
    cellStatus,
    quickViewMap,
    valuePickers,
    fitsRequest,
    urlLeftOut,
    resolveHref: (url) => (resolveHref && linkKindOf(url) === "path" ? resolveHref(url) : url),
    isPkSelected,
    rowSelectable,
    isRowSelectable,
    selectableRows,
    selectableCount,
    selectAll,
    deselectAll,
    toggleAll,
    selectAllState,
    clearSelection,
    rowDelete,
    rowActions,
    includeActions,
    activeIndex,
    navMode,
    getActiveRow,
    hasMainActionListener,
    rowId,

    setActive,
    clearActive,
    toggleActiveSelection,
    toggleRow,
    requestMainAction,
    handleNavKey,
    registerMainActionListener,
    actions,
    confirmRequest: promptSlot.shown(confirmRequest),
    confirmDisplay: promptSlot.shown(confirmDisplay),
    prompt: promptFn,
    acceptPrompt,
    dismissPrompt,
    releaseConfirm,
    actionFormRequest: formSlot.shown(actionFormRequest),
    actionFormDisplay: formSlot.shown(actionFormDisplay),
    actionForm: formSlot.shown(actionForm.actionForm),
    identifierText,
    requestActionInput,
    acceptActionForm,
    dismissActionForm,
    releaseActionForm,

    query,
    queryImmediate,
    queryNext,
    loadRange,
    invalidate,
    buildQuery: buildCurrentQuery,
    fetchPage: dispatchPages,
    localColumnPaths,
    applyLocalSort,
    localSortAvailable,
    sortableColumns,
    rowActionsPolicy,
    askApp,
    dataAt,
    loadingAt,
    errorAt,
    resetFilters() {
      if (Object.keys(filters.value).length > 0) filters.value = {};
      if (residualFilters.value.length > 0) residualFilters.value = [];
    },
    setResidualFilters,
    removeResidualFilter(index: number) {
      const list = residualFilters.value;
      if (index < 0 || index >= list.length) return;
      residualFilters.value = list.filter((_, i) => i !== index);
    },
    showConfigDialog(tab?: ConfigTab, tabs = tabsAround(tab)) {
      configTabs.value = tabs;
      configTab.value = tab ?? tabs[0] ?? "columns";
      configDialogOpen.value = true;
    },
    addFilterField(path: string) {
      if (!filterFields.value.includes(path)) {
        filterFields.value = [...filterFields.value, path];
      }
    },
    removeFilterField(path: string) {
      if (!filterFields.value.includes(path)) return;
      filterFields.value = filterFields.value.filter((f) => f !== path);
    },
    setFieldFilter(path: string, conditions: FilterCondition[]) {
      // A field with nothing filled has no entry.
      if (!conditions.some(isFilled) && !(path in filters.value)) return;
      filters.value = compactFieldFilters({ ...filters.value, [path]: conditions });
    },
    setColumnWidth(path: string, width: string) {
      writeColumnWidth(path, width);
    },
    resetColumnWidth(path: string) {
      const entry = columnWidths.value[path];
      if (entry) writeColumnWidth(path, entry.d);
    },
    removeFieldFilter(path: string) {
      const { [path]: _, ...rest } = filters.value;
      filters.value = rest;
    },
    openFilterDialog(column: ColumnDef) {
      filterDialogColumn.value = column;
    },
    closeFilterDialog() {
      filterDialogColumn.value = null;
    },
    applyUrlQuery,

    /** Preset feature surface. Inert when no `presetsHandle` is wired. */
    preset: presetSlice,
  };
  const asHost: RowsHost = {
    hasMainActionListener: () => hasMainActionListener.value || !!host?.hasMainActionListener(),
    tellMainAction: (request) =>
      (hasMainActionListener.value ? tellMainAction : host?.tellMainAction)?.(request),
    runMainAction,
    rowActions: () => rowActions.value ?? host?.rowActions(),
    refreshOnAction,
    refreshAfterAction() {
      refreshAfterAction();
      host?.refreshAfterAction();
    },
    onResolved,
  };
  joinRowsHost(state, asHost, host !== undefined);

  // ── URL query bridge ────────────────────────────────────────────────────
  // Echo guard for both directions — skip emit when state re-serializes to
  // the same string, skip apply when called with our own echo.
  let lastEmittedUrl: string = "";
  let hydratingFromUrl = false;
  // `queryRuns` when the URL, or the last change left to its hydration, landed:
  // a query run since then covers both, and the hydration sends none of its own.
  let hydrationRuns = 0;
  /** Ends the hydration of a URL that was applied while the table was stopped. */
  let releaseHydration: (() => void) | undefined;
  /** Whether a URL is being applied, whose hydration then sends the query for this change too. */
  function leftToHydration(): boolean {
    if (hydratingFromUrl) hydrationRuns = queryRuns;
    return hydratingFromUrl;
  }
  const urlDefaultItemsPerPage = opts.limit ?? DEFAULT_ITEMS_PER_PAGE;
  const urlQuerySync = queryOpts?.urlQuerySync;

  /** What the addresses the table wrote lack, so that Back does not lose it. */
  const leftOutOf = new Map<string, FieldFilters>();
  /** The preset that was active with each address of the table, so that Back names it again. */
  const presetOf = new Map<string, string>();

  function serializeStateForUrl(): string {
    if (!queryOpts?.onUrlQueryChange) return stateUrl().url;
    const { url, leftOut } = stateUrl();
    const paths = Object.keys(leftOut);
    if (!arraysEqual(paths, urlLeftOut.value)) urlLeftOut.value = paths;
    keepLatest(leftOutOf, url, paths.length > 0 ? leftOut : undefined);
    keepLatest(presetOf, url, presetSlice.activeId.value ?? undefined);
    return url;
  }

  function stateUrl(own = filters.value) {
    return urlQueryThatFits(
      {
        filters: own,
        residualFilters: residualFilters.value,
        sorters: sorters.value,
        page: pagination.value.page,
        itemsPerPage: pagination.value.itemsPerPage,
        searchTerm: searchTerm.value,
        ignoreSorters: ignoreSortersWhenSearched.value,
        grouping: grouping.value ?? undefined,
        charts: charts.value,
      },
      {
        defaultItemsPerPage: urlDefaultItemsPerPage,
        defaultIgnoreSorters: ignoreSortersDefault,
        sync: urlQuerySync,
      },
    );
  }

  /**
   * Whether the server gets a query with these conditions on `path`: it travels in an address, or
   * in the body of a `POST` where the server takes that and the app has not said otherwise.
   */
  function fitsRequest(path: string, conditions: FilterCondition[]): boolean {
    // Rows of the app have no address.
    if (queryOpts?.preSorted || typeof window === "undefined") return true;
    const next = { [path]: conditions };
    const query = buildCurrentQuery({ filters: next });
    const own = queryOpts?.fn ?? queryOpts?.maxQueryLength;
    if (own === undefined && tableDef.value?.readsByPost) return fitsBody(query);
    // The browser sends the address of the page along.
    let page = window.location.href.length;
    if (queryOpts?.onUrlQueryChange) {
      const { url } = stateUrl({ ...filters.value, ...next });
      page += Math.max(0, encodedLength(url) - encodedLength(lastEmittedUrl));
    }
    return queryLength(query) + page <= (queryOpts?.maxQueryLength ?? MAX_QUERY_LENGTH);
  }

  function emitUrlIfChanged(): void {
    if (!queryOpts?.onUrlQueryChange) return;
    if (hydratingFromUrl) return;
    // Suppress emits until the bootstrap gate releases — otherwise preset
    // baseline writes would ricochet through the router and overwrite the
    // user's deep-link query before `applyUrlQuery` overlays on top of it.
    if (queryOpts.urlQueryReady && !queryOpts.urlQueryReady.value) return;
    const next = serializeStateForUrl();
    if (next === lastEmittedUrl) return;
    lastEmittedUrl = next;
    writeAs(isUrlFilter, () => queryOpts.onUrlQueryChange!(next));
  }

  const filtersGate = resolveAspectGate(urlQuerySync?.filters);
  const sortersGate = resolveAspectGate(urlQuerySync?.sorters);
  // Residual conditions the URL owns — written and restored with it. The rest
  // (a private field inside, or residual sync off) never leave the table.
  const residualSync = urlQuerySync?.residual !== false;
  const urlOwnsResidual = (expr: FilterExpr) => residualSync && residualGateOwns(filtersGate, expr);

  /** Whether the table reads a plain `field=value` of the URL as its filter. */
  const isUrlFilter = (path: string) =>
    (knownFields.value?.server.has(path) ?? false) && gateOwns(filtersGate, path);

  // What a marker-less URL overlays: the URL-owned filters and sorters the
  // table booted with (preset, persisted drafts, props), captured once before
  // the first URL lands on them. Each such URL starts from here, not from the
  // current state — so Back to an app deep link restores the link as it was
  // opened, not the link plus whatever the user changed since. A preset the
  // user switches to later does not move it.
  let urlBaseline: {
    filters: FieldFilters;
    residual: FilterExpr[];
    sorters: SortControl[];
    grouping: TableGrouping | null;
    charts: TableCharts;
  } | null = null;
  function captureUrlBaseline(): void {
    if (urlBaseline) return;
    const owned: FieldFilters = {};
    for (const path in filters.value) {
      if (!gateOwns(filtersGate, path)) continue;
      owned[path] = cloneConditions(filters.value[path]);
    }
    urlBaseline = {
      filters: owned,
      residual: residualFilters.value.filter(urlOwnsResidual),
      sorters: sorters.value.filter((s) => gateOwns(sortersGate, s.field)).map(cloneSorter),
      grouping: grouping.value,
      charts: charts.value,
    };
  }

  // The URL the table starts from stands for its starting state — an empty
  // query overlays nothing — so that state is the echo baseline. Without it the
  // first mutation of an aspect the URL does not carry (an unsynced sorter)
  // would still write the bare `$snapshot` marker. Primed once the bootstrap
  // gate opens (a deep link has primed it already by then, to the same value);
  // the overlay baseline is taken there too when no URL came in first.
  if (queryOpts?.onUrlQueryChange) {
    const gate = queryOpts.urlQueryReady;
    let primed = !gate || gate.value;
    if (primed) lastEmittedUrl = serializeStateForUrl();
    const prime = () => {
      if (primed || !gate!.value) return;
      primed = true;
      captureUrlBaseline();
      lastEmittedUrl = serializeStateForUrl();
    };
    units.push({
      start: () =>
        primed ? () => {} : watch(() => gate!.value, prime, { flush: "sync", immediate: true }),
    });
  }

  function applyUrlQuery(url: string, opts?: ApplyUrlQueryOptions): void {
    const urlString = tableSpelling(url);
    captureUrlBaseline();
    const known = knownFields.value;
    // The page's own keys (`?utm=1`) are not in what the table wrote.
    const own = known ? tableUrlPart(urlString, isUrlFilter) : urlString;
    // A router or an app may spell what the table wrote its own way. Taken for another URL, it
    // would send a second query for every change.
    if (sameUrlQuery(own, lastEmittedUrl)) return;
    // Client-owned columns are not the URL's: no server query can filter on
    // them, so a piece correlating one with a server column is reported.
    const parsed = urlQueryStringToState(urlString, {
      knownFields: known?.server,
      localFields: known ? localColumnPaths.value : undefined,
      sync: urlQuerySync,
      readGrouping: groupingModel.readUrl(),
    });
    // A `$snapshot` URL is complete: it replaces. Any other URL overlays the
    // baseline. An explicit `mode` overrides the marker either way.
    const replace = opts?.mode ? opts.mode === "replace" : parsed.snapshot === true;
    const base = replace ? null : urlBaseline!;
    // Unlike a sorter, a part of the grouping that a complete URL does not name stays: every URL
    // the table writes names it, so this one is from before the table had a grouping.
    const startGrouping = base?.grouping ?? grouping.value;
    const urlGrouping =
      known && startGrouping && urlQuerySync?.grouping !== false
        ? prunePresetSnapshot(
            { grouping: groupingModel.applyUrl(startGrouping, parsed.grouping ?? {}) },
            known,
          )
        : null;
    // Pieces field filters cannot hold arrive as `residual`; the rest of the
    // left-out ones are lost — the table shows more rows than the link says.
    for (const issue of parsed.unsupported ?? []) {
      (queryOpts?.onUnsupportedFilter ?? warnUnsupportedFilter)(issue);
    }
    // Pieces on fields this caller cannot use are dropped and reported, never
    // sent. The address bar keeps the link as it came until the next change.
    if (parsed.unknown || parsed.unknownSorters || urlGrouping?.dropped) {
      const residual = parsed.unknown?.map((u) => u.expr) ?? [];
      const sorters = parsed.unknownSorters ?? [];
      const fields = new Set(parsed.unknown?.flatMap((u) => u.fields));
      for (const s of sorters) fields.add(s.field);
      for (const field of urlGrouping?.dropped?.fields ?? []) fields.add(field);
      reportFieldsDropped({
        source: "url",
        fields: [...fields],
        columns: [],
        filterFields: [],
        filters: {},
        residual,
        sorters,
        ...(urlGrouping?.dropped && { grouping: urlGrouping.dropped.grouping }),
      });
    }
    const urlResidual = parsed.residual ?? [];
    // A URL owns every path it mentions, in a field filter or inside a
    // residual condition — on overlay, the baseline's say on those goes.
    const residualPaths = new Set(urlResidual.flatMap((expr) => filterExprFields(expr)));

    // Round-trip stability when user changed page size locally: divide raw
    // `$skip` by the consumer's CURRENT `itemsPerPage`, not the default.
    const currentItemsPerPage = pagination.value.itemsPerPage;
    const skip = parsed.skip ?? 0;
    const nextPage =
      skip > 0 && currentItemsPerPage > 0 ? Math.floor(skip / currentItemsPerPage) + 1 : 1;

    const wasQueryDetected = queryDetected;
    hydratingFromUrl = true;
    hydrationRuns = queryRuns;

    // Both aspects start from the entries the URL does not own (the current
    // state's private ones) plus, on overlay, the baseline's owned ones; the
    // URL's entries go on top. So an owned entry the URL omits is cleared on
    // replace and falls back to the baseline on overlay.
    if (filtersGate !== "none") {
      const next: FieldFilters = {};
      // Current keys first, so a key that stays keeps its slot — the order of
      // filter keys is observable (it sets the `$and` clause order of the
      // built query and of the emitted URL).
      const fromBase = (path: string) => !!base?.filters[path] && !residualPaths.has(path);
      for (const path in filters.value) {
        if (!gateOwns(filtersGate, path)) next[path] = filters.value[path];
        else if (fromBase(path)) next[path] = cloneConditions(base!.filters[path]);
      }
      if (base) {
        for (const path in base.filters) {
          if (fromBase(path)) next[path] ??= cloneConditions(base.filters[path]);
        }
      }
      for (const path in parsed.filters) next[path] = parsed.filters[path];
      const lacked = [...leftOutOf].find(([written]) => sameUrlQuery(own, written))?.[1];
      for (const path in lacked) next[path] ??= cloneConditions(lacked[path]!);
      filters.value = next;
    }

    // Residual conditions: the private ones stay, the baseline's (on overlay,
    // minus any on a path the URL mentions) and the URL's are laid on top.
    if (residualSync) {
      const mentioned = new Set([...Object.keys(parsed.filters), ...residualPaths]);
      const next = residualFilters.value.filter((expr) => !urlOwnsResidual(expr));
      if (base) {
        for (const expr of base.residual) {
          if (!filterExprFields(expr).some((f) => mentioned.has(f))) next.push(expr);
        }
      }
      next.push(...urlResidual);
      setResidualFilters(next);
    }

    // Same, keyed on `SortControl.field`. Appending the URL's sorters last
    // means its ordering wins over the entries it starts from.
    let urlSortersChanged = false;
    if (sortersGate !== "none") {
      const urlSortFields = new Set(parsed.sorters.map((s) => s.field));
      const start = sorters.value.filter((s) => !gateOwns(sortersGate, s.field));
      if (base) start.push(...base.sorters.map(cloneSorter));
      const merged = [...start.filter((s) => !urlSortFields.has(s.field)), ...parsed.sorters];
      if (!sortersEqual(sorters.value, merged)) {
        sorters.value = merged;
        urlSortersChanged = true;
      }
    }

    if (urlGrouping) grouping.value = urlGrouping.snapshot.grouping as TableGrouping;
    // One that a complete URL does not name is as at its start. Whether a chart offers what the URL
    // says is for the chart, which may not be on the page yet.
    if (urlQuerySync?.charts !== false) charts.value = { ...base?.charts, ...parsed.charts };

    const searchWasActive = !!searchTerm.value;
    if (urlQuerySync?.search !== false) {
      if (searchTerm.value !== parsed.searchTerm) searchTerm.value = parsed.searchTerm;
    }
    const searchNowActive = !!searchTerm.value;

    // Relevance flag — the sorters/searchTerm rule watchers are guarded by
    // `hydratingFromUrl`, so rules 3/4 are applied explicitly here, then the
    // URL's explicit `$relevance` (when present) wins over both.
    if (!searchWasActive && searchNowActive) {
      // New search session → reset to the configured default (rule 4).
      setIgnoreSortersInternal(ignoreSortersDefault);
    } else if (urlSortersChanged && searchWasActive && searchNowActive) {
      // Sorter write during an active search = explicit intent (rule 3).
      setIgnoreSortersInternal(false);
    }
    if (parsed.ignoreSorters !== undefined) {
      setIgnoreSortersInternal(parsed.ignoreSorters);
    }

    if (urlQuerySync?.pagination !== false) {
      // itemsPerPage is private (recipient's preference) and preserved here.
      if (pagination.value.page !== nextPage) {
        pagination.value = { ...pagination.value, page: nextPage };
      }
    }

    // Display-state union — `filterFields` is per-user UI prefs and must not
    // narrow on hydrate (a shared link reveals filters but never hides them).
    // Skipped when filter sync is off — no parsed paths to reveal.
    if (filtersGate !== "none") {
      const present = new Set(filterFields.value);
      let merged: string[] | null = null;
      for (const f in parsed.filters) {
        if (present.has(f)) continue;
        (merged ??= filterFields.value.slice()).push(f);
        present.add(f);
      }
      if (merged) filterFields.value = merged;
    }

    // The address says nothing of the preset: it is the one that was active when the table was here
    // last. Without one, as in an address that is new to this table, the active one stays.
    const { activeId, presetsById, systemPresetsById } = presetSlice;
    const wasActive = presetOf.get(stateUrl().url);
    if (wasActive && (presetsById.value.has(wasActive) || systemPresetsById.value.has(wasActive))) {
      activeId.value = wasActive;
    }
    lastEmittedUrl = serializeStateForUrl();

    // Release after flush so per-mutator watchers see the guard — on a stopped
    // table, after its next start. Mount path doesn't schedule — the
    // urlQueryReady-gate watcher owns the initial query.
    const release = () => {
      hydratingFromUrl = false;
      // A watcher the URL does not hold back (the forced scope's, when it ran
      // before the URL landed) may have queried the applied state already.
      if (wasQueryDetected && queryRuns === hydrationRuns) scheduleQuery();
    };
    void nextTick(() => {
      if (running) release();
      else releaseHydration = release;
    });
  }

  // ── Watchers that schedule queries ──────────────────────────────────────
  // Filter / search are noisy — debounce the actual query but flag mustRefresh
  // + reset pagination synchronously so the pagination watcher doesn't double-fire.
  // A writer whose change is finished says so (`grouped.settle`): then the query goes now.
  onChange(
    [
      () => filters.value,
      () => residualFilters.value,
      () => searchTerm.value,
      () => settledChanges.value,
    ],
    ([filter, residual, search, settled], [wasFilter, wasResidual, wasSearch, wasSettled]) => {
      if (leftToHydration()) return;
      if (!queryDetected) return;
      if (filter !== wasFilter || residual !== wasResidual || search !== wasSearch) {
        mustRefresh.value = true;
        resetPagination();
        debouncedFilterQuery();
      }
      if (settled !== wasSettled && mustRefresh.value) scheduleQuery();
    },
  );

  // The query scope is live: a host that derives the forced filter / sorters
  // from a route or a picker changes them on the mounted table, and the zone
  // or week start moves what a date filter means. One watcher over the lot, so
  // changes landing in the same tick are one request. The parts are compared
  // structurally (a new object with the same content — an inline literal
  // re-created each render — is no change; an in-place edit of a reactive
  // filter is). Not `immediate`: before the first query the bootstrap watcher
  // reads the live values, so a change landing early costs no extra fetch.
  onChange(
    [
      () => stableValueKey(forceFilters.value ?? null),
      () => stableValueKey(forceSorters.value),
      () => (toValue(queryOpts?.alwaysSelected) ?? []).join("\0"),
      () => `${timeZone.value ?? ""}|${weekStart.value ?? ""}`,
    ],
    ([filter, sorters, selected, zone], [wasFilter, wasSorters, wasSelected, wasZone]) => {
      if (!queryDetected) return;
      const filterChanged = filter !== wasFilter;
      if (
        !filterChanged &&
        sorters === wasSorters &&
        selected === wasSelected &&
        // The zone only matters while a date filter is set.
        (zone === wasZone || !hasFilledTemporalFilter())
      ) {
        return;
      }
      mustRefresh.value = true;
      // A new scope starts at page 1 (the sorters and columns keep the page).
      // A URL applied in the same flush owns the page — and, through its
      // hydration tail, the one request — unless it does not carry the page
      // (`urlQuerySync.pagination: false`): then the old page would stay.
      if (leftToHydration()) {
        if (filterChanged && urlQuerySync?.pagination === false) resetPagination();
        return;
      }
      if (filterChanged) resetPagination();
      scheduleQuery();
    },
  );

  onChange(
    () => sorters.value,
    (next, prev) => {
      if (leftToHydration()) return;
      if (sortersEqual(prev, next)) return;
      // Rule 3: ANY sorter write during an active search is explicit intent —
      // stop suppressing sorters for the current search session. Uniform for
      // header click / config dialog / preset apply / programmatic writes.
      if (searchTerm.value) setIgnoreSortersInternal(false);
      if (!queryDetected) return;
      // A sorter that only targets a client-owned column never reaches the
      // server — `applyLocalSort` re-orders the loaded page instead, so a
      // refetch would send the identical query. An in-memory table sorts in its
      // query, by every sorter.
      const paths = localColumnPaths.value;
      if (paths.size > 0 && !queryOpts?.preSorted) {
        const keep = (s: SortControl) => !paths.has(s.field);
        if (sortersEqual(prev.filter(keep), next.filter(keep))) return;
      }
      requestRefresh();
    },
  );

  // Rule 4: a NEW search session (empty → non-empty) resets the runtime
  // relevance flag to the configured default. Clearing the search just ends
  // the session — sorters resume being emitted, the flag is left as-is.
  onChange(
    () => searchTerm.value,
    (next, prev) => {
      if (hydratingFromUrl) return;
      if (!prev && next) setIgnoreSortersInternal(ignoreSortersDefault);
    },
  );

  // The runtime flag is a model — an external writer (v-model, devtools,
  // toolbar toggle) re-queries through this watcher. Rule-driven internal
  // flips are counter-suppressed: their triggering mutation already schedules
  // the query with the flipped flag visible (queries build state at run time).
  onChange(
    () => ignoreSortersWhenSearched.value,
    () => {
      if (internalIgnoreSortersWrite) return;
      if (leftToHydration()) return;
      if (!queryDetected) return;
      if (!searchTerm.value) return; // no query effect without an active search
      requestRefresh();
    },
  );

  onChange(
    () => columnNames.value,
    (next, prev) => {
      if (!queryDetected) return;
      if (sameColumnSet(prev, next)) return;
      requestRefresh();
    },
  );

  onChange(
    () => pagination.value,
    (next, prev) => {
      if (skipPaginationWatch > 0) {
        skipPaginationWatch--;
        return;
      }
      if (leftToHydration()) return;
      if (next.page === prev.page && next.itemsPerPage === prev.itemsPerPage) return;
      if (!queryDetected) return;
      // The page of another size shows other rows: back to the first one, unless
      // the writer names a page too.
      if (next.itemsPerPage !== prev.itemsPerPage && next.page === prev.page) resetPagination();
      scheduleQuery();
    },
  );

  // URL emitter runs regardless of `queryDetected` so pre-query mutations
  // (bootstrap / hydration) still reflect in the URL.
  onChange(
    [
      () => filters.value,
      () => residualFilters.value,
      () => sorters.value,
      () => searchTerm.value,
      () => pagination.value,
      () => ignoreSortersWhenSearched.value,
      () => grouping.value,
      // Not in the URL; it belongs to the one of now.
      () => presetSlice.activeId.value,
      () => charts.value,
    ],
    () => emitUrlIfChanged(),
  );

  // Of what the last query asked for: a renderer that stops and starts again at once, as in
  // React's StrictMode, takes the actions away and back.
  onChange(
    () => includeActions.value,
    () => {
      queueMicrotask(() => {
        if (running && queryDetected && includeActions.value !== askedActions) requestRefresh();
      });
    },
  );

  // Each gate falls open (`?? true`) when its feature isn't wired, so the
  // bootstrap fires as soon as tableDef has loaded.
  units.push({
    start: () =>
      watch(
        [
          () => tableDef.value,
          () => queryOpts?.urlQueryReady?.value ?? true,
          presetGateOpen,
          () => isQueryBlocked.value,
        ],
        ([def, urlReady, presetReady, blocked]) => {
          if (queryDetected) return;
          // Stay un-detected while blocked, so unblocking re-runs this bootstrap
          // instead of leaving the table empty forever.
          if (blocked) return;
          if (def === null || !urlReady || !presetReady) return;
          if (queryOpts?.queryOnMount === false) return;
          if (allColumns.value.length === 0) return;
          if (results.value.length !== 0) return;
          queryDetected = true;
          scheduleQuery("initial");
        },
        // What it waits for may be there already.
        { immediate: true },
      ),
  });

  // Unblocking a table that already ran at least one query replays the query
  // for whatever state changed while it was blocked. `scheduleQuery` coalesces
  // with the bootstrap watcher above, so an unblock costs exactly one fetch.
  onChange(
    () => isQueryBlocked.value,
    (blocked) => {
      if (blocked || !queryDetected) return;
      if (tableDef.value === null) return;
      scheduleQuery();
    },
  );

  function start(): () => void {
    running = true;
    const stop = startUnits(units);
    releaseHydration?.();
    releaseHydration = undefined;
    // A change whose query the last stop cut off.
    if (mustRefresh.value && queryDetected) scheduleQuery();
    return () => {
      running = false;
      stop();
      debouncedFilterQuery.cancel();
      // Resolve any pending dialog so awaiters don't hang on teardown — unless the table
      // starts again at once.
      queueMicrotask(() => {
        if (running) return;
        promptSlot.dismiss();
        formSlot.dismiss();
      });
    };
  }

  const internals: TableStateInternals = {
    init(def: TableDef) {
      // Order matters: tableDef LAST so the auto-bootstrap watcher fires after
      // columnNames is seeded; allColumns FIRST so the `columns` computed has
      // both halves ready. Vue flushes watchers in source-mutation order.
      // Client-owned columns are merged in here so every downstream consumer
      // (widths, config dialog, presets, `columns`) sees one column list.
      const merged = mergeDisplayColumns(def.columns, opts.displayColumns ?? []);
      allColumns.value = merged;
      const reconciled = reconcileColumnWidthDefaults(merged, columnWidths.value);
      if (reconciled !== columnWidths.value) columnWidths.value = reconciled;
      if (columnNames.value.length === 0) {
        columnNames.value = merged.map((c) => c.path);
      }
      // The definition makes the grouping whole: no change of the user's, so none of the URL.
      const isUrlCurrent = serializeStateForUrl() === lastEmittedUrl;
      tableDef.value = def;
      if (!grouping.value) return;
      if (isUrlCurrent) lastEmittedUrl = serializeStateForUrl();
      groupingModel.report();
    },
    prepare: groupingModel.prepare,
    resetPagination,
    replaceRows,
    hasRows: () => landed,
    pageOf,
    partOf,
  };

  return { state, internals, start };
}

export interface CreateStaticTableStateOptions {
  /**
   * All rows in the dataset. Sorting/searching is applied locally. Pass a
   * getter (or a ref) to keep it reactive — every local "fetch" re-reads it,
   * so replacing the array and calling `state.query()` re-renders the table.
   */
  rows: MaybeRefOrGetter<Record<string, unknown>[]>;
  /** Columns to render. Used to synthesize a minimal `TableDef`. */
  columns: ColumnDef[];
  /** Field paths matched (substring, case-insensitive) by `searchTerm`. */
  searchPaths?: string[];
  /** Selection settings. */
  selection?: TableSelectionOptions;
  /** Default page size (`pagination.itemsPerPage`). */
  limit?: number;
  /**
   * Sort `rows` in memory from the active sorters (default `true`). Set
   * `false` when `rows` already arrives in the order it should render and the
   * header's sort affordance is purely cosmetic.
   */
  localSort?: boolean;
  /** Client-owned columns merged into `columns`. */
  displayColumns?: readonly DisplayColumnDef[];
  /** External refs from `defineModel` — same contract as `createTableState`. */
  model?: TableModelRefs;
  /** Auto-query once the synthetic definition is in place (default: true). */
  queryOnMount?: boolean;
  /**
   * Supplies each page itself (server-backed values, e.g. the distinct-values
   * picker) instead of slicing `rows` in memory: `rows` is ignored, local
   * search / sort do not run, and the returned `count` sizes the window.
   */
  remote?: (
    ctx: { searchTerm: string },
    page: number,
    size: number,
  ) => Promise<PageResult<Record<string, unknown>>>;
  /**
   * Action settings. Only the client-free parts apply — there is no client to
   * invoke a server action with.
   */
  actions?: TableActionsOptions;
  /**
   * The factory the dictionaries' clients are built with: `valueText` reads
   * the texts of the columns' codes through it.
   */
  clientFactory?: ClientFactory;
  /**
   * The IANA time zone dates are shown and filtered in (see
   * `TableQueryOptions.timeZone`). Default: the cell locale's.
   */
  timeZone?: MaybeRefOrGetter<string | undefined>;
}

/**
 * A table backed by an in-memory row list; its columns are there once it is started. Used by the
 * enum value-help branch (`column.options`) where there's no client and no
 * metadata fetch — sorting/searching/pagination run locally against `rows`.
 */
export function createStaticTableCore(
  opts: CreateStaticTableStateOptions,
  env: TableEnv,
): StaticTableCore {
  // Called for the first query, when `state` is there.
  const queryFn: QueryFn = (_query, page, size) => {
    if (opts.remote) return opts.remote({ searchTerm: state.searchTerm.value }, page, size);
    const rows = matching(toValue(opts.rows));
    const start = (page - 1) * size;
    return Promise.resolve({
      data: rows.slice(start, start + size),
      count: rows.length,
      page,
      itemsPerPage: size,
      pages: Math.max(1, Math.ceil(rows.length / size)),
    });
  };
  const table = createTableCore(
    {
      client: () => ({}) as ClientLike,
      clientFactory: opts.clientFactory,
      selection: opts.selection,
      limit: opts.limit,
      displayColumns: opts.displayColumns,
      model: opts.model,
      actions: opts.actions,
      // `preSorted`: the query function below sorts the whole dataset by every
      // sorter, so the renderer must not re-sort the page on top of it.
      query: {
        fn: queryFn,
        queryOnMount: opts.queryOnMount,
        preSorted: true,
        timeZone: opts.timeZone,
      },
    },
    env,
  );
  const { state, internals } = table;
  const matching = createStaticMatch(opts, state);
  const def: TableDef = {
    type: undefined as unknown as TableDef["type"],
    columns: opts.columns,
    flatMap: new Map(),
    fetchableFields: new Set(opts.columns.map((c) => c.path)),
    primaryKeys: [],
    identifierFields: [],
    preferredId: [],
    crud: { query: [], pages: [], one: [] },
    canRemove: false,
    actions: { table: [], row: [], rows: [], default: {} },
    searchable: (opts.searchPaths?.length ?? 0) > 0,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };

  let initialised = false;
  function start(): () => void {
    const stop = table.start();
    if (!initialised) {
      initialised = true;
      state.loadingMetadata.value = false;
      internals.init(def);
    }
    return stop;
  }
  return { state, internals, start, matching };
}

/** See {@link StaticTableCore.matching}. */
function createStaticMatch(
  opts: CreateStaticTableStateOptions,
  state: ReactiveTableState,
): StaticTableCore["matching"] {
  const searchPaths = opts.searchPaths ?? [];
  const sortValueOf = createSortValueReader(opts.displayColumns, state.askApp);
  const exactFields = exactFieldsOf(opts.columns);
  // An amount in the smallest unit is searched as it shows: `19.99`.
  const amounts = new Map(opts.columns.filter((c) => c.minor).map((c) => [c.path, c]));
  const searched = (row: Row, path: string) => {
    const value = getCellValue(row, path);
    const amount = amounts.get(path);
    return (amount && cellMainUnit(amount, row, value)) ?? cellAsString(value);
  };

  // Sorting the whole dataset is the expensive half, and it only changes when
  // the row array or the sorter list is replaced — so a keystroke re-filters
  // but never re-sorts.
  let sortedFrom: Row[] | null = null;
  let sortedBy: readonly SortControl[] | null = null;
  let sorted: Row[] = [];
  function sortedRows(all: Row[]): Row[] {
    const by = state.sorters.value;
    if (all !== sortedFrom || by !== sortedBy) {
      sorted = sortRowsLocally(all, by, sortValueOf, exactFields);
      sortedFrom = all;
      sortedBy = by;
    }
    return sorted;
  }

  return (all) => {
    // Sort first, filter second — filtering preserves order, so the sorted
    // array survives every keystroke.
    const ordered = opts.localSort === false ? all : sortedRows(all);
    const term = state.searchTerm.value.trim().toLowerCase();
    if (!term || searchPaths.length === 0) return ordered;
    return ordered.filter((row) =>
      searchPaths.some((p) => searched(row, p).toLowerCase().includes(term)),
    );
  };
}
