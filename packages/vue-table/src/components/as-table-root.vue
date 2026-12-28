<script setup lang="ts">
import { computed, onScopeDispose, ref, useModel, watch, type Component, type Ref } from "vue";
import {
  stableValueKey,
  type ClientFactory,
  type ColumnDef,
  type PaginationControl,
  type SortControl,
} from "@atscript/ui";
import type { TAsTypeComponents } from "@atscript/vue-form";
import type { FilterExpr, Uniquery } from "@uniqu/core";
import type {
  ColumnWidthsMap,
  DisplayColumnDef,
  FieldFilters,
  TableGrouping,
  TableGroupingInput,
  UnsupportedFilter,
  UrlQuerySync,
} from "@atscript/ui-table";
import { DEV, sameUrlQuery } from "@atscript/ui-table";
import {
  createEchoes,
  createLocalTable,
  createUrlQuerySync,
  DEFAULT_ITEMS_PER_PAGE,
  warnFieldsDropped,
  warnUnsupportedFilter,
} from "@atscript/ui-core/table";
import type {
  ActionResult,
  AsTableErrorKind,
  DroppedFieldsReport,
  PresetConfig,
  QuerySelection,
  ReactiveTableState,
  RowActionsConfig,
  SelectionResetEvent,
  TAsCellTypeComponents,
  TAsTableControls,
  TVueTableActionInfo,
} from "../types";
import { provideTable, useTable } from "../composables/use-table";
import { useRegisterMainActionListener, useTableEnv } from "../composables/use-table-state";
import { provideCellLocale, useCellLocale } from "../composables/use-cell-locale";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { useNotLoaded } from "../composables/use-not-loaded";
import { useOwnedModel } from "../composables/use-owned-model";
import { useTableNavBridge } from "../composables/use-table-nav-bridge";
import type { SelectionPersistence } from "../composables/use-table-selection";
import type { ClientLike, PageResult } from "@atscript/db-client";
// `AsConfirmDialog` stays a static import — it's tiny and core to the
// prompt/confirm path. The config / filter / preset dialogs each pull in a
// heavier subtree, so they're lazy-loaded and only mounted once their open
// state first flips true (see the `everOpened*` latches below). Consumers who
// want eager loading or a custom dialog assign `controls.X` to override.
import { AsConfirmDialog } from "./defaults";
import { lazyPart } from "./internal/lazy-part";

const AsConfigDialog = lazyPart(() => import("./defaults/as-config-dialog.vue"));
const AsFilterDialog = lazyPart(() => import("./defaults/as-filter-dialog.vue"));
const AsPresetDialog = lazyPart(() => import("./defaults/as-preset-dialog.vue"));

// `AsActionFormDialog` pulls in the whole `@atscript/vue-form` runtime, so
// it's lazy-loaded and only mounted when `hasInputFormActions` flips true
// (see below). Consumers who want eager loading or a custom dialog assign
// `controls.actionFormDialog` to override this fallback. Don't inline-import
// here — it silently re-bundles vue-form into every table consumer.
const LazyActionFormDialog = lazyPart(() => import("./defaults/as-action-form-dialog.vue"));

const props = withDefaults(
  defineProps<{
    /**
     * Table endpoint URL (e.g. "/db/tables/products"). Omit it — and pass
     * `:rows` + `:columns` instead — to run the table in local mode over an
     * already-loaded array.
     */
    url?: string;
    /**
     * Local mode: render these rows instead of fetching. No client, no
     * `/meta` request and no metadata cache entry. Reactive — replacing the
     * array re-runs the local query (search / sort / paging stay live).
     * Requires `:columns`.
     */
    rows?: Record<string, unknown>[];
    /**
     * Local mode: the columns to render. Read once at setup.
     */
    columns?: ColumnDef[];
    /**
     * Local mode: field paths the search term matches (substring,
     * case-insensitive). Omit to disable search.
     */
    searchPaths?: string[];
    /**
     * Local mode: sort `rows` in memory from the active sorters (default
     * `true`).
     */
    localSort?: boolean;
    /**
     * Client-owned columns merged into the server's column list — labelled,
     * hideable, reorderable and preset-persisted like any column, but never
     * part of `$select`, server sorting or filters.
     */
    displayColumns?: DisplayColumnDef[];
    /**
     * Per-screen policy for the row-actions cell: narrow the server's action
     * set (`include` / `exclude`), relabel it (`overrides`), and append
     * app-owned actions (`extra`). The server stays authoritative — an action
     * a row's `$actions` gated away never appears.
     */
    rowActions?: RowActionsConfig<any>;
    /** Factory to create a client from a URL. Falls back to the app-wide default set via `setDefaultClientFactory` (or the built-in `new Client(url)` factory if unset). */
    clientFactory?: ClientFactory;
    /**
     * Store key for `/meta` revalidation (default: the URL). Pass the route
     * template of a parametric mount (e.g. `"/api/db/ticket-issue/:key"`) so
     * a table opened for a new key revalidates the `/meta` already loaded for
     * another key (a `304`) instead of downloading it.
     */
    metaKey?: string;
    /**
     * Skin-slot overrides for table chrome — header cells, filter dialog, column menu, etc. Use
     * {@link createDefaultControls} to seed defaults. `null` leaves a dialog out.
     */
    controls?: TAsTableControls;
    /** Cell-type → component dispatch map. Use {@link createDefaultCellTypes} to seed defaults. */
    types?: TAsCellTypeComponents;
    /** Named cell-component overrides — looked up by `@ui.table.component "name"`. */
    components?: Record<string, Component>;
    /**
     * Form-type → component dispatch map for the built-in action-form dialog.
     * Defaults to `createDefaultTypes()` from `@atscript/vue-form`.
     */
    formTypes?: TAsTypeComponents;
    /** Named form-component overrides for the action-form dialog. */
    formComponents?: Record<string, Component>;
    limit?: number;
    /**
     * IANA time zone the table reads dates in — where "today" starts and which
     * instant a day filter means. Cells, date filters and their chips all use
     * it (it is also provided to the subtree as the cell locale's time zone).
     * Default: the surrounding cell locale's, else the browser's.
     */
    timeZone?: string;
    /** The first day of a week for `week` filters, `1` for Monday to `7`. Default: the locale's. Live. */
    weekStart?: number;
    /**
     * How many characters the address of a request may have, with that of the page. Pasted values
     * that would make it longer are refused. Default: 13,000.
     */
    maxQueryLength?: number;
    /**
     * Always-applied filter. App-authored: unlike presets and URLs it is
     * never pruned of fields the caller cannot see — keep it to fields every
     * role reads. Live: a changed value re-queries the mounted
     * table on page 1 (compared structurally — an equal new object does
     * nothing); user filters, search, sorters and columns are kept. Pair with
     * `blockQuery` to hold the fetch until the scope is known.
     */
    forceFilters?: FilterExpr;
    /** Always-applied sorters. Never pruned, like `forceFilters`. Live; keeps the page. */
    forceSorters?: SortControl[];
    /**
     * Leaf field paths always added to `$select` (deduped, gated by available
     * meta), regardless of which columns are visible. Additive only. Live.
     */
    alwaysSelected?: string[];
    queryOnMount?: boolean;
    queryFn?: (
      query: Uniquery,
      page: number,
      size: number,
      /** There when the request can be cancelled, as that of an export with a `signal`. */
      options?: { signal: AbortSignal },
    ) => Promise<PageResult<Record<string, unknown>>>;
    /** Holds back every request, for rows and for totals, while it is `true`. Live. */
    blockQuery?: boolean;
    /**
     * `false`: the rows are never asked for, for a page that shows totals alone. These load as
     * ever, also on a refresh and after an action. Live. Default `true`.
     */
    queryRows?: boolean;
    /**
     * The value a selected row is held as, e.g. its key. Default: the row itself, which is known by
     * its key (`@meta.id`): it stays selected after a refresh. Rows of a type without a key are
     * known as objects only.
     */
    rowValueFn?: (row: Record<string, unknown>) => unknown;
    /**
     * Selection write policy applied on every results-replacement.
     * - `"clear"` — drop everything.
     * - `"trim"` (default) — keep PKs that survive the new result set.
     * - `"persist"` — never write to `selectedRows`; full consumer ownership.
     */
    selectionPersistence?: SelectionPersistence;
    /**
     * Offer "Select all N matching" — a selection of every row matching the
     * current filter / search, not just the loaded ones (default `false`).
     * Shown by `<AsTable>` / `<AsWindowTable>` in `select="multi"` once every
     * loaded row is picked, for a server-backed table (no `queryFn`) whose
     * row actions include one that takes a query target (`queryTarget` in
     * `/meta`). The selection is bound by `v-model:query-selection`; see
     * `state.querySelection`.
     */
    selectAllMatching?: boolean;
    /** Page-alignment unit for `loadRange` and `queryNext` extension. */
    blockSize?: number;
    /** Debounce window for the topIndex/viewportRowCount watcher. */
    dragReleaseDebounceMs?: number;
    /**
     * Refetch policy: when `true` (default), successful `'backend'` /
     * `'__remove'` invocations call `state.query()` after settling. Per-call
     * `state.actions.invoke(action, pk, { suppressRefresh: true })` overrides.
     */
    refreshOnAction?: boolean;
    /**
     * Maps a navigate action's interpolated href before it is used as an
     * anchor's `href` attribute or a mod/middle-click `window.open` target —
     * e.g. `(url) => router.resolve(url).href` for apps served under a
     * router base path. A plain click goes there, too, when the browser
     * loads the page; the Client's `navigate` hook gets the raw path. Default: identity.
     * Not asked for an address that is no path of the app (`https://…`, `//…`, `mailto:`).
     */
    resolveHref?: (url: string) => string;
    /**
     * Per-aspect opt-in/out for `v-model:url-query`. Default (omitted): full
     * sync — filters, sorters, `searchTerm`, and pagination all round-trip.
     * Set fields to `false`/`true`/`string[]` to gate. Has no effect unless
     * `v-model:url-query` is bound.
     *
     * @example
     * `:url-query-sync="{ pagination: false }"` — shareable filtered view,
     *   recipients aren't pinned to your current page.
     * `:url-query-sync="{ filters: ['status'], sorters: false }"` — only
     *   `status` filter participates; sorters stay private.
     */
    urlQuerySync?: UrlQuerySync;

    /** See {@link PresetConfig}. Omit to disable presets. */
    preset?: PresetConfig;

    /**
     * The groups and totals of `<AsAnalyticalTable>`, `<AsKpis>` and `<AsChart>`: `{ by: ["country"] }`, the rest
     * comes from the annotations. Give it from the start, `{}` for a table that starts without groups:
     * without one the table has no totals. Only with `url`.
     */
    grouping?: TableGroupingInput | null;
    /**
     * The table with groups whose rows this one has, as `useAsGroupRowsTable` gives it.
     *
     * @internal
     */
    rowsOf?: ReactiveTableState;
  }>(),
  {
    queryOnMount: true,
    selectionPersistence: "trim",
    refreshOnAction: true,
    queryRows: true,
    // Explicit: Vue casts an absent Boolean prop to `false`, which would
    // silently disable local sorting for every local-mode table.
    localSort: true,
  },
);

const emit = defineEmits<{
  (
    e: "main-action",
    row: Record<string, unknown>,
    absIndex: number,
    event: KeyboardEvent | MouseEvent,
  ): void;
  (
    e: "action",
    action: TVueTableActionInfo,
    ids: unknown[],
    result: ActionResult,
    event?: KeyboardEvent | MouseEvent,
  ): void;
  /**
   * A piece of a restored URL's filter that field filters cannot express
   * (cross-field OR, unknown operator, …) was left out, so the table shows a
   * broader result than the URL described. Once per piece, per restore.
   * Unbound → a dev-mode `console.warn` instead.
   *
   * A piece whose fields are all server-backed columns is kept as a residual
   * filter condition (`state.residualFilters`, shown as a "custom filter"
   * chip) and not reported — this event means "dropped". With
   * `urlQuerySync: { residual: false }` such pieces are dropped and reported too.
   */
  (e: "unsupported-filter", issue: UnsupportedFilter): void;
  /**
   * Parts of a preset (with the local draft laid over it) or of a restored
   * URL that name fields this caller cannot use (hidden from their role, or gone
   * from the schema) were left out instead of failing the query. One report
   * per apply, only when something was dropped. Unbound → a dev-mode
   * `console.warn` instead.
   *
   * A URL filter piece that mixes such a field with usable ones is reported
   * here, not as `unsupported-filter`.
   */
  (e: "fields-dropped", report: DroppedFieldsReport): void;
  /**
   * The table dropped a query selection on its own: `reason: "scope"` — the
   * filter, search or index changed under it (sorting, columns, paging and
   * scrolling keep it).
   */
  (e: "selection-reset", event: SelectionResetEvent): void;
  /**
   * A request for rows failed: each failure once, also of a block a window table loads. The kind
   * `"refresh"` is a silent refresh: the rows shown stay, and only the first of several that fail in
   * a row is told. With
   * the kind `"dialog"`: the code of a dialog could not be loaded, so the dialog did not open; the next
   * try asks for it again. Unbound → such a failure goes to the app's `errorHandler`, else the
   * console.
   */
  (e: "error", error: Error, kind: AsTableErrorKind): void;
  /** Of `v-model:grouping`: always the whole grouping, with all levels, periods and totals. */
  (e: "update:grouping", grouping: TableGrouping): void;
}>();

const filterFields = defineModel<string[]>("filterFields", { default: () => [] });
const columnNames = defineModel<string[]>("columnNames", { default: () => [] });
const columnWidths = defineModel<ColumnWidthsMap>("columnWidths", {
  default: () => ({}),
});
const sorters = defineModel<SortControl[]>("sorters", { default: () => [] });
// The table owns these four (`useOwnedModel`): what the page hands back is taken over when it is
// another value than before.
/** The applied field filters, by column path. Given without `v-model`: the ones to start with. */
const filtersModel = defineModel<FieldFilters>("filters", { default: () => ({}) });
/** The text searched for in the whole table. */
const searchTermModel = defineModel<string>("searchTerm", { default: "" });
/** The page shown, from 1, and the rows per page, which win over `limit`. */
const paginationModel = defineModel<PaginationControl>("pagination", {
  default: (props: { limit?: number }) => ({
    page: 1,
    itemsPerPage: props.limit ?? DEFAULT_ITEMS_PER_PAGE,
  }),
});
// No `defineModel`: it takes the short form, and tells the whole one.
const groupingModel = useModel(props, "grouping");
const filters = useOwnedModel(filtersModel);
const searchTerm = useOwnedModel(searchTermModel);
const pagination = useOwnedModel(paginationModel);
const grouping = useOwnedModel(groupingModel);
/**
 * Opt-in for relevance-ranked backends (e.g. Atlas Search): while true AND a
 * search term is active, user sorters are omitted from the query so relevance
 * ranking survives (`forceSorters` still apply). Usable as a plain prop
 * (`:ignore-sorters-when-searched="true"` sets the configured default) or as
 * `v-model:ignore-sorters-when-searched` to observe/drive the runtime flag.
 */
const ignoreSortersWhenSearched = defineModel<boolean>("ignoreSortersWhenSearched", {
  default: false,
});
const selectedRows = defineModel<unknown[]>("selectedRows", { default: () => [] });
/**
 * The "every row matching the query" selection (`state.querySelection`):
 * `null` while the selection is `selectedRows`.
 */
const querySelection = defineModel<QuerySelection | null>("querySelection", { default: null });

/**
 * Bidirectional URL bridge bound via `v-model:url-query`. When unbound the
 * feature is off (zero overhead); when bound the first query is gated on
 * tableDef settle + URL hydration so the table fetches once.
 */
const urlQueryModel = defineModel<string>("urlQuery", { default: undefined as never });
const urlQuery: Ref<string | undefined> = urlQueryModel;
const urlQueryActive = useHasEmitListener("onUpdate:urlQuery").value;
const urlQueryReady = ref(!urlQueryActive);
// An app may keep the query in a store that takes a moment: what comes back late is not read.
const urlEchoes = createEchoes(sameUrlQuery);

/**
 * Local mode is decided once, at setup: `:rows` present means "render this
 * array", which is a different state factory (no client, no metadata fetch).
 * It cannot flip at runtime — a table that changes data source re-mounts.
 */
const localMode = props.rows !== undefined;

if (!localMode && !props.url) {
  throw new Error("[atscript-ui] <AsTableRoot> requires either :url or :rows (local mode).");
}

/**
 * Build the local-mode state: a `createLocalTable` over the `:rows`
 * array, provided to the subtree exactly like the fetching path so cells,
 * keyboard nav, header slots, selection and the config dialog all work.
 */
function createLocalState(): ReactiveTableState {
  const table = createLocalTable(
    {
      rows: () => props.rows ?? [],
      columns: props.columns ?? [],
      searchPaths: props.searchPaths,
      localSort: props.localSort,
      displayColumns: props.displayColumns,
      limit: props.limit,
      queryOnMount: props.queryOnMount,
      clientFactory: props.clientFactory,
      timeZone: () => props.timeZone,
      selection: { rowValueFn: props.rowValueFn, selectedRows, querySelection },
      selectionPersistence: props.selectionPersistence,
      model: { filterFields, columnNames, columnWidths, sorters, searchTerm, pagination },
      actions: {
        resolveHref: props.resolveHref,
        onResolved: (action, ids, result, event) => emit("action", action, ids, result, event),
      },
    },
    useTableEnv(),
  );
  onScopeDispose(table.start());
  const localState = table.state;
  provideTable(localState, {} as ClientLike, {
    controls: props.controls,
    types: props.types,
    components: props.components,
    formTypes: props.formTypes,
    formComponents: props.formComponents,
    onNotLoaded: tellNotLoaded,
  });
  return localState;
}

const hasUnsupportedFilterListener = useHasEmitListener("onUnsupportedFilter");
const hasFieldsDroppedListener = useHasEmitListener("onFieldsDropped");

const hasErrorListener = useHasEmitListener("onError");
const tellApp = useNotLoaded();
/** Also for the dialogs of the components in this table. */
function tellNotLoaded(error: Error): void {
  if (hasErrorListener.value) emit("error", error, "dialog");
  else tellApp(error);
}

const state = localMode
  ? createLocalState()
  : useTable(props.url!, {
      limit: props.limit,
      // `select` is owned by `<AsTable>` / `<AsWindowTable>`, not the orchestrator.
      rowValueFn: props.rowValueFn,
      selectionPersistence: props.selectionPersistence,
      // Getters: the forced scope is live (a route-derived filter can change
      // on the mounted table) — see `useTable`.
      forceFilters: () => props.forceFilters,
      forceSorters: () => props.forceSorters,
      alwaysSelected: () => props.alwaysSelected,
      timeZone: () => props.timeZone,
      weekStart: () => props.weekStart,
      maxQueryLength: props.maxQueryLength,
      queryFn: props.queryFn,
      queryOnMount: props.queryOnMount,
      // Getter, not a snapshot: a table mounted while blocked must start fetching
      // as soon as the host clears the flag.
      blockQuery: () => props.blockQuery === true,
      queryRows: () => props.queryRows,
      blockSize: props.blockSize,
      dragReleaseDebounceMs: props.dragReleaseDebounceMs,
      clientFactory: props.clientFactory,
      metaKey: props.metaKey,
      controls: props.controls,
      types: props.types,
      components: props.components,
      formTypes: props.formTypes,
      formComponents: props.formComponents,
      onNotLoaded: tellNotLoaded,
      refreshOnAction: () => props.refreshOnAction,
      resolveHref: props.resolveHref,
      onActionResolved: (action, ids, result, event) => {
        emit("action", action, ids, result, event);
      },
      filterFields,
      columnNames,
      columnWidths,
      sorters,
      grouping,
      filters,
      searchTerm,
      pagination,
      ignoreSortersWhenSearched,
      selectedRows,
      querySelection,
      onSelectionReset: (event) => emit("selection-reset", event),
      urlQueryReady: urlQueryActive ? urlQueryReady : undefined,
      onUrlQueryChange: urlQueryActive
        ? (query: string) => {
            urlEchoes.sent(query);
            urlQuery.value = query;
          }
        : undefined,
      urlQuerySync: props.urlQuerySync,
      // The listener is checked per report, not once at setup.
      onUnsupportedFilter: (issue) =>
        hasUnsupportedFilterListener.value
          ? emit("unsupported-filter", issue)
          : warnUnsupportedFilter(issue),
      onFieldsDropped: (report) =>
        hasFieldsDroppedListener.value ? emit("fields-dropped", report) : warnFieldsDropped(report),
      // Getter: its presets may move from the browser to an endpoint.
      preset: () => props.preset,
      displayColumns: props.displayColumns,
      rowsOf: props.rowsOf,
    });

// The subtree's cell locale (language kept) takes the table's zone (`state.timeZone`: a
// `:time-zone`, else the cell locale's), so a custom cell reading it and the table agree.
const parentLocale = useCellLocale();
provideCellLocale(() => ({
  language: parentLocale.locale.value,
  timezone: state.timeZone.value,
}));

/** A column's key in a `displayColumns` / `columns` list. */
const listKey = (c: { key?: string; path?: string }) => c.key ?? c.path;

// Dev-only: these are authoring mistakes, and the strings have no business in a production bundle.
if (DEV && localMode) {
  const names = [
    "url",
    "preset",
    "queryFn",
    "forceFilters",
    "forceSorters",
    "alwaysSelected",
    "weekStart",
    "maxQueryLength",
  ] as const;
  const given = {
    ...Object.fromEntries(names.map((name) => [`:${name}`, () => props[name] !== undefined])),
    // The rows of the app are not filtered: that is done where they come from.
    ":filters": () => Object.keys(filtersModel.value).length > 0,
    ":grouping": () => !!groupingModel.value,
    ":blockQuery": () => props.blockQuery === true,
    ":queryRows": () => props.queryRows === false,
    ":refreshOnAction": () => props.refreshOnAction === false,
    ":ignoreSortersWhenSearched": () => ignoreSortersWhenSearched.value,
    "v-model:urlQuery": () => urlQueryActive,
  };
  for (const [name, isGiven] of Object.entries(given)) {
    const check = (is: boolean) => {
      if (is) {
        console.warn(`[atscript-ui] <AsTableRoot>: ${name} does nothing in a table with :rows.`);
      }
    };
    watch(isGiven, check, { immediate: true });
  }
}

// Setup-only props are read once; a change after mount does nothing. Say so
// instead of failing silently — `:key` the component to switch one. (The
// query-scope data props — forceFilters, forceSorters, alwaysSelected — are live.)
if (DEV) {
  const setupOnly = [
    "url",
    "queryFn",
    "preset",
    "urlQuerySync",
    "displayColumns",
    "limit",
    "clientFactory",
    "metaKey",
    ...(localMode ? (["columns"] as const) : []),
  ] as const;
  // A column list is the same while its keys are; the render functions on a
  // column are neither compared nor serialized.
  const sameValue = (a: unknown, b: unknown): boolean => {
    // A function is a wiring prop too, but its identity churns with inline
    // arrows: only providing or removing one counts.
    if (typeof a === "function" || typeof b === "function") return typeof a === typeof b;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((c, i) => listKey(c) === listKey(b[i]));
    }
    try {
      return stableValueKey(a ?? null) === stableValueKey(b ?? null);
    } catch {
      return false; // not serializable (a cycle): treat as changed
    }
  };
  const warned = new Set<string>();
  // The place of the presets is followed.
  const placeless = (preset?: PresetConfig) =>
    preset && { ...preset, store: undefined, url: undefined };
  for (const name of setupOnly) {
    watch(
      () => (name === "preset" ? placeless(props.preset) : props[name]),
      (next, prev) => {
        // Identity first: an unchanged prop is the common case, an inline object
        // literal re-created each parent render the next (compared by content).
        if (next === prev || warned.has(name) || sameValue(next, prev)) return;
        warned.add(name);
        const fn = typeof next === "function" || typeof prev === "function";
        console.warn(
          `[atscript-ui] <AsTableRoot>: :${name} ${fn ? "provided/removed" : "changed"} after mount; ` +
            "it is read once — key the component (:key) to switch it.",
        );
      },
    );
  }
}

// Renderer-pushed, like `<AsTable :row-delete>`: the row-actions cell reads
// the policy off the state so a standalone `<AsRowActions>` honours it too.
watch(
  () => props.rowActions,
  (value) => {
    state.rowActions.value = value;
  },
  { immediate: true },
);
watch(
  () => props.selectAllMatching === true,
  (value) => {
    state.allowSelectAllMatching.value = value;
    // Turning the feature off ends a query selection already held.
    if (!value && state.querySelection.value) state.clearSelection();
  },
  { immediate: true },
);

if (urlQueryActive && !localMode) {
  onScopeDispose(createUrlQuerySync(state, urlQuery, urlQueryReady, urlEchoes.isLate).start());
}

useRegisterMainActionListener(
  state,
  (req) => emit("main-action", req.row, req.absIndex, req.event),
  useHasEmitListener("onMainAction"),
);

const navBridge = useTableNavBridge(state);

// First-open latches: keep each lazy dialog unmounted (chunk unfetched) until
// the user first opens it, then leave it mounted so its close animation can
// play on dismiss. A plain `v-if="isOpen"` would tear the dialog out before
// the transition runs. The latch sticks to `true` once the source first goes
// truthy, so a plain `computed` won't do.
function latchOpened(source: () => unknown): Ref<boolean> {
  const latched = ref(false);
  watch(source, (v) => {
    if (v) latched.value = true;
  });
  return latched;
}
const everOpenedConfig = latchOpened(() => state.configDialogOpen.value);
const everOpenedFilter = latchOpened(() => state.filterDialogColumn.value);
const everOpenedPreset = latchOpened(() => state.preset.dialogOpen.value);

// Gates the lazy dialog mount so its chunk fetch overlaps the table's
// first render rather than waiting for a user click.
const hasInputFormActions = computed(() => {
  const a = state.tableDef.value?.actions;
  if (!a) return false;
  for (const list of [a.table, a.row, a.rows]) {
    for (const x of list) if (x.inputForm) return true;
  }
  return false;
});
// With `null` nobody shows the form unless the app does: reading the request would say otherwise.
const everOpenedForm = latchOpened(
  () =>
    props.controls?.actionFormDialog !== null &&
    (state.actionFormDisplay.value ?? hasInputFormActions.value),
);
// The confirm dialog of an app may be loaded later than the first question.
if (props.controls?.confirmDialog !== null) void state.confirmRequest.value;

/** Closes a dialog that could not be loaded, for the next try to load it, and tells why. */
function onNotLoaded(everOpened: Ref<boolean>, close: () => void, error: Error): void {
  close();
  everOpened.value = false;
  tellNotLoaded(error);
}
const failedDialog = {
  filter: (error: Error) => onNotLoaded(everOpenedFilter, state.closeFilterDialog, error),
  config: (error: Error) =>
    onNotLoaded(everOpenedConfig, () => (state.configDialogOpen.value = false), error),
  preset: (error: Error) =>
    onNotLoaded(everOpenedPreset, () => (state.preset.dialogOpen.value = false), error),
  form(error: Error) {
    // It is loaded ahead: nobody has asked for it yet.
    if (!state.actionFormDisplay.value) everOpenedForm.value = false;
    else {
      onNotLoaded(
        everOpenedForm,
        () => {
          state.dismissActionForm();
          state.releaseActionForm();
        },
        error,
      );
    }
  },
};
watch(state.lastError, (failure) => {
  if (failure) emit("error", failure.error, failure.kind);
});

defineExpose({ state, navBridge });
</script>

<template>
  <slot
    :state="state"
    :table-def="state.tableDef.value"
    :loading-metadata="state.loadingMetadata.value"
    :all-columns="state.allColumns.value"
    :column-names="state.columnNames.value"
    :column-widths="state.columnWidths.value"
    :columns="state.columns.value"
    :filter-fields="state.filterFields.value"
    :filters="state.filters.value"
    :residual-filters="state.residualFilters.value"
    :sorters="state.sorters.value"
    :grouping="state.grouping.value"
    :results="state.results.value"
    :querying="state.querying.value"
    :loading="state.loading.value"
    :querying-next="state.queryingNext.value"
    :total-count="state.totalCount.value"
    :total-count-known="state.totalCountKnown.value"
    :loaded-count="state.loadedCount.value"
    :pagination="state.pagination.value"
    :query-error="state.queryError.value"
    :metadata-error="state.metadataError.value"
    :must-refresh="state.mustRefresh.value"
    :search-term="state.searchTerm.value"
    :ignore-sorters-when-searched="state.ignoreSortersWhenSearched.value"
    :selected-rows="state.selectedRows.value"
    :selected-count="state.selectedCount.value"
    :selection="state.selection.value"
    :can-select-all-matching="state.canSelectAllMatching.value"
    :select-all-matching="state.selectAllMatching"
    :clear-selection="state.clearSelection"
    :nav-bridge="navBridge"
    :query="state.query"
    :query-next="state.queryNext"
    :reset-filters="state.resetFilters"
    :show-config-dialog="state.showConfigDialog"
    :open-filter-dialog="state.openFilterDialog"
    :close-filter-dialog="state.closeFilterDialog"
    :set-field-filter="state.setFieldFilter"
    :remove-field-filter="state.removeFieldFilter"
    :set-residual-filters="state.setResidualFilters"
    :remove-residual-filter="state.removeResidualFilter"
    :add-filter-field="state.addFilterField"
    :remove-filter-field="state.removeFilterField"
    :actions="state.actions"
    :prompt="state.prompt"
    :value-text="state.valueText"
    :load-value-texts="state.loadValueTexts"
    :text-options="state.textOptions.value"
    :cell-text="state.cellText"
    :cell-items="state.cellItems"
  />

  <component :is="controls.filterDialog" v-if="controls?.filterDialog" />
  <AsFilterDialog
    v-else-if="everOpenedFilter && controls?.filterDialog !== null"
    @failed="failedDialog.filter"
  />
  <component :is="controls.configDialog" v-if="controls?.configDialog" />
  <AsConfigDialog
    v-else-if="everOpenedConfig && controls?.configDialog !== null"
    @failed="failedDialog.config"
  />
  <component
    :is="controls?.confirmDialog ?? AsConfirmDialog"
    v-if="controls?.confirmDialog !== null"
  />
  <template v-if="state.preset.available.value">
    <component :is="controls.presetDialog" v-if="controls?.presetDialog" />
    <AsPresetDialog
      v-else-if="everOpenedPreset && controls?.presetDialog !== null"
      @failed="failedDialog.preset"
    />
  </template>
  <component :is="controls.actionFormDialog" v-if="controls?.actionFormDialog" />
  <LazyActionFormDialog
    v-else-if="everOpenedForm && controls?.actionFormDialog !== null"
    @failed="failedDialog.form"
  />
</template>
