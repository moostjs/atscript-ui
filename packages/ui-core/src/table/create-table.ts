import {
  createMetaClient,
  getMetaEntry,
  getMetaTableDef,
  retainMetaEntry,
  type ClientFactory,
  type MetaCacheEntry,
  type PaginationControl,
  type SortControl,
  type TableDef,
} from "@atscript/ui";
import type { ClientLike } from "@atscript/db-client";
import type { MaybeRefOrGetter, Ref, Unit } from "../reactivity";
import type { FilterExpr } from "@uniqu/core";
import type {
  ColumnWidthsMap,
  DisplayColumnDef,
  FieldFilters,
  UnsupportedFilter,
  UrlQuerySync,
  TTableActionInfo,
} from "@atscript/ui-table";
import type {
  ActionResult,
  DroppedFieldsReport,
  PresetConfig,
  QuerySelection,
  ReactiveTableState,
  SelectionResetEvent,
} from "./types";
import { createTableCore, type QueryFn, type TableEnv } from "./table-state";
import { createTableSelection, type SelectionPersistence } from "./selection-persistence";
import { createLocalDraft } from "./local-draft";
import { createPresets } from "./presets";
import { DEFAULT_AVAILABLE_ASPECTS } from "./preset-state";
import { startUnits } from "../units";

/**
 * The options of a table over an endpoint. Of the refs, replace the value: one changed in place
 * (`pagination.value.page = 2`) shows the change and asks for nothing.
 */
export interface TableOptions {
  /** Default page size. */
  limit?: number;
  /** Extract unique value from a row for selection tracking. */
  rowValueFn?: (row: Record<string, unknown>) => unknown;
  /**
   * Selection write policy applied on every results-replacement.
   * - `"clear"` — drop everything on refresh.
   * - `"trim"` (default) — keep the subset of PKs that still exist in the new results.
   * - `"persist"` — never write to `selectedRows`; full consumer ownership.
   */
  selectionPersistence?: SelectionPersistence;
  /** External ref for filter field names (from defineModel). */
  filterFields?: Ref<string[]>;
  /** External ref for visible column names (from defineModel). */
  columnNames?: Ref<string[]>;
  /** External ref for per-column widths (from defineModel). */
  columnWidths?: Ref<ColumnWidthsMap>;
  /** External ref for sorters (from defineModel). */
  sorters?: Ref<SortControl[]>;
  /** External ref for the applied field filters. */
  filters?: Ref<FieldFilters>;
  /** External ref for the search text. */
  searchTerm?: Ref<string>;
  /** External ref for the page and its size; the size wins over `limit`. */
  pagination?: Ref<PaginationControl>;
  /**
   * Opt-in for relevance-ranked backends: while true AND a search term is
   * active, user sorters are omitted from the query (`forceSorters` still
   * apply). Pass a boolean to set the configured default, or a `Ref` (from
   * `defineModel`) to also v-model the runtime flag — the ref's initial
   * value is the default the flag resets to on each new search session.
   * Default `false`.
   */
  ignoreSortersWhenSearched?: boolean | Ref<boolean>;
  /**
   * External ref for selected rows (from `defineModel`/v-model or any external
   * source). Identity is preserved — the framework reads from and writes to
   * this ref directly.
   */
  selectedRows?: Ref<unknown[]>;
  /**
   * External ref for the "every row matching the query" selection
   * (`v-model:query-selection`).
   */
  querySelection?: Ref<QuerySelection | null>;
  /**
   * Called when the table drops a query selection because its filter,
   * search or index changed.
   */
  onSelectionReset?: (event: SelectionResetEvent) => void;
  /**
   * Always-applied Uniquery filter expression (AND'd with user filters).
   * Live: pass a ref or getter and a change re-queries the
   * mounted table on page 1, keeping the user's filters, search, sorters and
   * columns. Compared structurally, so an equal new object is no change.
   */
  forceFilters?: MaybeRefOrGetter<FilterExpr | undefined>;
  /** Always-applied sorters (prepended before user sorters). Live, like `forceFilters`; keeps the page. */
  forceSorters?: MaybeRefOrGetter<SortControl[] | undefined>;
  /**
   * Leaf field paths always added to `$select` (deduped, gated by available
   * meta), regardless of which columns are visible. Additive only. Live, like
   * `forceFilters`.
   */
  alwaysSelected?: MaybeRefOrGetter<string[] | undefined>;
  /**
   * IANA time zone the table reads dates in: where "today" starts, which
   * instant a day filter means. Default: the cell locale's time zone
   * (`provideCellLocale`), else the browser's. Pass a ref or getter to follow
   * a preference.
   */
  timeZone?: MaybeRefOrGetter<string | undefined>;
  /**
   * First day of the week for `week` filters, `1` = Monday … `7` = Sunday.
   * Default: from the cell locale's language, else Monday.
   */
  weekStart?: MaybeRefOrGetter<number | undefined>;
  /** Override the default query function. */
  queryFn?: QueryFn;
  /** Auto-query when metadata loads (default: true). */
  queryOnMount?: boolean;
  /**
   * When true, all triggers (query/queryNext/loadRange) early-return. Pass a
   * getter to keep it reactive — the held-back query runs once when it flips
   * back to `false`.
   */
  blockQuery?: boolean | (() => boolean);
  /** Page-alignment unit for `loadRange` and the `queryNext` extension. */
  blockSize?: number;
  /** Debounce window for the topIndex/viewportRowCount watcher. */
  dragReleaseDebounceMs?: number;
  /** Factory to create a client from a URL. Only honored on the first `useTable`/`resolveValueHelp` call per URL — subsequent callers reuse the cached client. */
  clientFactory?: ClientFactory;
  /**
   * Store key for `/meta` revalidation (default: the URL). Pass the route
   * template of a parametric mount (e.g. `"/api/db/ticket-issue/:key"`) so
   * every key shares one stored `/meta`: a new key costs a `304`, not the
   * full body. Only honored on the first call per URL, like `clientFactory`.
   */
  metaKey?: string;
  /**
   * Refetch policy for `state.actions.invoke`. When `true` (default),
   * successful `'backend'` / `'__remove'` invocations call `state.query()`.
   */
  refreshOnAction?: () => boolean;
  /**
   * Maps a navigate action's href before it is used as an anchor `href` /
   * mod-click `window.open` target (e.g. `router.resolve(url).href` under a
   * base path). Never applied on the plain-left-click invoke path. Default:
   * identity.
   */
  resolveHref?: (url: string) => string;
  /** Bridge for `<AsTableRoot>`'s `@action` emit; see `TableActionsOptions.onResolved`. */
  onActionResolved?: (
    action: TTableActionInfo,
    ids: unknown[],
    result: ActionResult,
    event?: KeyboardEvent | MouseEvent,
  ) => void;
  /**
   * Gate the initial `scheduleQuery("initial")` until this ref is `true`.
   * `<AsTableRoot>` sets it `false` while it hydrates from `v-model:urlQuery`
   * so the first fetch composes URL + defaults into one request. Omit when
   * not using the URL bridge — the gate stays implicitly open.
   */
  urlQueryReady?: Ref<boolean>;
  /**
   * Called whenever a state mutation produces a new URL query string.
   * Omitting it disables the URL emitter — the feature is opt-in.
   */
  onUrlQueryChange?: (urlString: string) => void;
  /**
   * Per-aspect opt-in/out for the URL bridge — gate filters / sorters /
   * search / pagination independently. Static; captured once at setup.
   * Default (omitted): full sync.
   */
  urlQuerySync?: UrlQuerySync;
  /**
   * Receives each piece of a restored URL's filter that was left out because
   * field filters cannot express it — see `TableQueryOptions.onUnsupportedFilter`.
   */
  onUnsupportedFilter?: (issue: UnsupportedFilter) => void;
  /**
   * Receives what the table left out because it names a field this caller
   * cannot use — see `TableQueryOptions.onFieldsDropped`.
   */
  onFieldsDropped?: (report: DroppedFieldsReport) => void;

  /**
   * Preset feature config — opt-in. Omit to disable presets entirely
   * (`<AsPresetPicker>` / `<AsPresetDialog>` render nothing). When set,
   * `url` and `tableKey` are required.
   */
  preset?: PresetConfig;

  /**
   * Client-owned columns merged into the server's column list — see
   * {@link DisplayColumnDef}. Captured once at setup.
   */
  displayColumns?: readonly DisplayColumnDef[];
}

/** What a table over an endpoint takes from the app around it. */
export interface TableOverUrlEnv extends TableEnv {
  /** The app's name in the presets store; needed with `opts.preset`. */
  presetsApp?: string;
}

/**
 * A table over an endpoint. The first `start()` asks for its `/meta` and its presets, and the
 * first query follows them.
 */
export interface Table extends Unit {
  state: ReactiveTableState;
  /** The data client: the one of the `/meta` cache entry, so there is none before the first start. */
  client: () => ClientLike;
  /** The UI locale the client asks the server in. */
  locale: string | undefined;
}

export function createTable(
  url: string,
  opts: TableOptions | undefined,
  env: TableOverUrlEnv,
): Table {
  // The app's UI locale picks the entry (its client asks `/meta` in it) and
  // receives the texts `/meta` serves for it.
  const { texts } = env;
  const locale = texts.locale();
  let client!: ClientLike;

  const preset = opts?.preset;
  const app = env.presetsApp ?? "";
  const presets = preset
    ? createPresets(
        {
          url: preset.url,
          tableKey: preset.tableKey,
          app,
          clientFactory: opts?.clientFactory,
          systemPresets: preset.systemPresets,
        },
        texts,
      )
    : null;
  const draftHandle = preset
    ? createLocalDraft({
        app,
        tableKey: preset.tableKey,
        enabled: preset.persistDrafts ?? false,
        availableAspects: preset.aspects ?? DEFAULT_AVAILABLE_ASPECTS,
        scope: preset.draftScope,
      })
    : null;

  const table = createTableCore(
    {
      client: () => client,
      locale,
      clientFactory: opts?.clientFactory,
      limit: opts?.limit,
      selection: {
        rowValueFn: opts?.rowValueFn,
        selectedRows: opts?.selectedRows,
        querySelection: opts?.querySelection,
        onSelectionReset: opts?.onSelectionReset,
      },
      model: {
        filterFields: opts?.filterFields,
        columnNames: opts?.columnNames,
        columnWidths: opts?.columnWidths,
        sorters: opts?.sorters,
        filters: opts?.filters,
        searchTerm: opts?.searchTerm,
        pagination: opts?.pagination,
        ignoreSortersWhenSearched:
          typeof opts?.ignoreSortersWhenSearched === "object"
            ? opts.ignoreSortersWhenSearched
            : undefined,
      },
      query: {
        fn: opts?.queryFn,
        forceFilters: opts?.forceFilters,
        forceSorters: opts?.forceSorters,
        alwaysSelected: opts?.alwaysSelected,
        timeZone: opts?.timeZone,
        weekStart: opts?.weekStart,
        blockQuery: opts?.blockQuery,
        queryOnMount: opts?.queryOnMount,
        ignoreSortersWhenSearched:
          typeof opts?.ignoreSortersWhenSearched === "boolean"
            ? opts.ignoreSortersWhenSearched
            : undefined,
        urlQueryReady: opts?.urlQueryReady,
        onUrlQueryChange: opts?.onUrlQueryChange,
        urlQuerySync: opts?.urlQuerySync,
        onUnsupportedFilter: opts?.onUnsupportedFilter,
        onFieldsDropped: opts?.onFieldsDropped,
      },
      window: {
        blockSize: opts?.blockSize,
        dragReleaseDebounceMs: opts?.dragReleaseDebounceMs,
      },
      actions: {
        refreshOnAction: opts?.refreshOnAction,
        resolveHref: opts?.resolveHref,
        onResolved: opts?.onActionResolved,
      },
      displayColumns: opts?.displayColumns,
      preset: {
        presetsHandle: presets?.handle,
        draftHandle,
        availableAspects: preset?.aspects,
        systemAspects: preset?.systemAspects,
        persistDrafts: preset?.persistDrafts ?? false,
      },
    },
    env,
  );
  const { state, internals } = table;
  const units: Unit[] = [
    table,
    createTableSelection(state, { mode: opts?.selectionPersistence ?? "trim" }),
  ];
  // First, so the presets load before the preset bootstrap looks.
  if (presets) units.unshift(presets);

  let entry: MetaCacheEntry | undefined;

  function start(): () => void {
    let release: (() => void) | undefined;
    let definition: Promise<TableDef> | undefined;
    if (typeof window !== "undefined") {
      if (!entry) {
        entry = getMetaEntry(url, opts?.clientFactory, { metaKey: opts?.metaKey, texts });
        client = entry.client;
        // Its labels in the app's UI locale (one TableDef per locale).
        definition = getMetaTableDef(entry, texts);
      }
      // Started tables (and their filters' pickers) keep their entry in the cache.
      release = retainMetaEntry(entry);
    } else {
      // A server render does not wait for `/meta`, so it asks nothing: the table
      // renders loading and the browser loads its metadata after hydration. The
      // state still gets its client, as a cache entry would.
      client ??= createMetaClient(url, opts?.clientFactory, locale);
    }
    const stop = startUnits(units);
    definition
      ?.then((def) => {
        internals.init(def);
      })
      .catch((err) => {
        state.metadataError.value = err instanceof Error ? err : new Error(String(err));
      })
      .finally(() => {
        state.loadingMetadata.value = false;
      });
    return () => {
      stop();
      release?.();
    };
  }

  return { state, client: () => client, locale, start };
}
