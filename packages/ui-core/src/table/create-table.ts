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
import { isByLoss, isUnsure, learn, shownError } from "../network";
import { toValue, type MaybeRefOrGetter, type Ref, type Unit } from "../reactivity";
import type { FilterExpr } from "@uniqu/core";
import type {
  ColumnWidthsMap,
  DisplayColumnDef,
  FieldFilters,
  TableGroupingInput,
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
import { isAskedToWait, serverWaitOf } from "./server-wait";
import { createTableCore, type QueryFn, type TableEnv } from "./table-state";
import { createTableSelection, type SelectionPersistence } from "./selection-persistence";
import { createLocalDraft } from "./local-draft";
import { createPresets } from "./presets";
import { defaultAspects } from "./preset-state";
import { startUnits } from "../units";

/**
 * The options of a table over an endpoint. Of the refs, replace the value: one changed in place
 * (`pagination.value.page = 2`) shows the change and asks for nothing.
 */
export interface TableOptions {
  /** Default page size. */
  limit?: number;
  /**
   * The value a selected row is held as, e.g. its key. Default: the row itself, which is known by
   * its key (`@meta.id`): it stays selected after a refresh. Rows of a type without a key are
   * known as objects only.
   */
  rowValueFn?: (row: Record<string, unknown>) => unknown;
  /**
   * Selection write policy applied on every results-replacement.
   * - `"clear"` — drop everything on refresh.
   * - `"trim"` (default) — keep the subset of PKs that still exist in the new results.
   * - `"persist"` — the table never writes to `selectedRows`: the app does.
   */
  selectionPersistence?: SelectionPersistence;
  /** Ref of the app for the filter field names. */
  filterFields?: Ref<string[]>;
  /** Ref of the app for the names of the visible columns. */
  columnNames?: Ref<string[]>;
  /** Ref of the app for the width of each column. */
  columnWidths?: Ref<ColumnWidthsMap>;
  /** Ref of the app for the sorters. */
  sorters?: Ref<SortControl[]>;
  /**
   * Ref of the app for the groups and totals of a table with totals; `{}` for one that starts
   * without groups. It may hold the short form: `{ by: ["country"] }`. The table reads it whole and
   * without what this user does not have (`state.grouping`), and writes back only changes. Empty: the
   * table has no grouping, and whether it starts with one decides if its presets and local draft
   * hold it. Only for a table over an endpoint.
   */
  grouping?: Ref<TableGroupingInput | null | undefined>;
  /** Ref of the app for the applied field filters. */
  filters?: Ref<FieldFilters>;
  /** Ref of the app for the search text. */
  searchTerm?: Ref<string>;
  /** Ref of the app for the page and its size; the size wins over `limit`. */
  pagination?: Ref<PaginationControl>;
  /**
   * Opt-in for relevance-ranked backends: while true AND a search term is
   * active, user sorters are omitted from the query (`forceSorters` still
   * apply). A boolean is the default; a `Ref` also shows and sets the flag
   * while the table runs, and its first value is the default. Each new search
   * starts with the default.
   * Default `false`.
   */
  ignoreSortersWhenSearched?: boolean | Ref<boolean>;
  /**
   * Ref of the app for the selected rows. The table reads and writes this very
   * ref.
   */
  selectedRows?: Ref<unknown[]>;
  /**
   * Ref of the app for the "every row matching the query" selection.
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
  /**
   * How many characters the address of a request may have, with that of the page: a query travels
   * in it. Pasted values that would make it longer are refused. `Infinity` for a `queryFn` that
   * sends the query another way. Default: 13,000.
   */
  maxQueryLength?: number;
  /** Override the default query function. */
  queryFn?: QueryFn;
  /** Auto-query when metadata loads (default: true). */
  queryOnMount?: boolean;
  /**
   * When true, nothing is asked for, neither rows nor totals: all triggers
   * (query/queryNext/loadRange) early-return. Pass a
   * getter to keep it reactive — the held-back query runs once when it flips
   * back to `false`.
   */
  blockQuery?: boolean | (() => boolean);
  /**
   * `false`: the rows are never asked for, for a page that shows totals alone. These load as ever,
   * also with `query()` and after an action. A getter keeps it reactive: with `true` the rows load.
   * Default `true`.
   */
  queryRows?: boolean | (() => boolean);
  /** Page-alignment unit for `loadRange` and the `queryNext` extension. */
  blockSize?: number;
  /** How long, in ms, a window table rests after a jump (a dragged scrollbar) before it asks for the rows there. */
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
   * base path). A plain click goes there, too, when the browser loads the
   * page; the Client's `navigate` hook gets the raw path. Default: identity.
   * Not asked for an address that is no path of the app (`https://…`, `//…`, `mailto:`).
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
   * `<AsTableRoot>` keeps it `false` until it has read `urlQuery`, so that the
   * first request has both the address and the defaults. Omit when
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
   * search / pagination independently. Read once.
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
   * `url` and `tableKey` are required. Read once, but for the place of the presets: with a getter
   * the table follows a change of `store` or `url`.
   */
  preset?: MaybeRefOrGetter<PresetConfig | undefined>;

  /**
   * Client-owned columns merged into the server's column list — see
   * {@link DisplayColumnDef}. Read once.
   */
  displayColumns?: readonly DisplayColumnDef[];
  /** The table with groups whose rows this one has; see `TableCoreOptions.rowsOf`. */
  rowsOf?: ReactiveTableState;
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

  const preset = toValue(opts?.preset);
  const app = env.presetsApp ?? "";
  const presets = preset
    ? createPresets(
        {
          ...(preset.store ? { store: preset.store } : { url: preset.url }),
          tableKey: preset.tableKey,
          app,
          clientFactory: opts?.clientFactory,
          systemPresets: preset.systemPresets,
        },
        texts,
        () => toValue(opts!.preset),
      )
    : null;
  const draftHandle = preset
    ? createLocalDraft({
        app,
        tableKey: preset.tableKey,
        enabled: preset.persistDrafts ?? false,
        availableAspects:
          preset.aspects ?? defaultAspects(!!opts?.grouping?.value && !opts.queryFn),
        scope: preset.draftScope,
      })
    : null;

  /** A definition could not be loaded without a connection. */
  let load: (() => void) | undefined;
  /** Asks for the definition anew, while started. */
  let reload: (() => void) | undefined;

  const table = createTableCore(
    {
      client: () => client,
      async askServer() {
        // The smallest there is: as a rule "304 Not Modified". Asked anew, whatever the factory gives.
        // An answer from a store on the device is marked, so it is none of the server.
        const own = createMetaClient(url, opts?.clientFactory, locale, opts?.metaKey);
        own.invalidateMeta?.();
        return own.meta();
      },
      onNetworkBack: () => load?.(),
      reload: () => reload?.(),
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
        grouping: opts?.grouping,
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
        maxQueryLength: opts?.maxQueryLength,
        blockQuery: opts?.blockQuery,
        queryRows: opts?.queryRows,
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
      rowsOf: opts?.rowsOf,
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
  let release: (() => void) | undefined;

  function start(): () => void {
    let definition: Promise<TableDef> | undefined;
    const wait = serverWaitOf(state);
    let pending: AbortController | undefined;

    function ask(): Promise<TableDef> {
      // One that has failed is not in the cache any more.
      const next = getMetaEntry(url, opts?.clientFactory, { metaKey: opts?.metaKey, texts });
      if (next !== entry && release) {
        release();
        release = retainMetaEntry(next);
      }
      entry = next;
      client = next.client;
      // Its labels in the app's UI locale (one TableDef per locale).
      // It may be there already: that says nothing about the network.
      return learn(getMetaTableDef(next, texts), { isOther: true });
    }
    function open(): void {
      const { signal } = (pending = new AbortController());
      let first: Promise<TableDef> | undefined = ask();
      // Not a tick later than it is there: only one that is refused waits, as the other reads do.
      definition = first.catch((error: unknown) => {
        if (!isAskedToWait(error)) throw error;
        const next = () => {
          const asked = first ?? ask();
          first = undefined;
          return asked;
        };
        return wait.read(next, signal);
      });
      const prepared = internals.prepare();
      if (prepared) definition = Promise.all([definition, prepared]).then(([def]) => def);
    }
    function follow(isRepeated = false): void {
      let isOver = true;
      const pendingOf = pending;
      definition
        ?.then((def) => {
          internals.init(def);
        })
        .catch((err) => {
          if (pendingOf?.signal.aborted) return;
          // The server answers others: once more at once, such as after a change of the network.
          if (isUnsure(err) && !isByLoss(err) && !isRepeated && release) {
            isOver = false;
            again(true);
            return;
          }
          const error = err instanceof Error ? err : new Error(String(err));
          state.metadataError.value = shownError(error, texts.t);
          if (isUnsure(err) || isByLoss(err)) load = again;
        })
        .finally(() => {
          if (isOver) state.loadingMetadata.value = false;
        });
    }
    function again(isRepeated = false): void {
      load = undefined;
      open();
      state.metadataError.value = null;
      state.loadingMetadata.value = true;
      follow(isRepeated);
    }

    if (typeof window !== "undefined") {
      if (!entry) open();
      // Started tables (and their filters' pickers) keep their entry in the cache.
      release = retainMetaEntry(entry!);
    } else {
      // A server render does not wait for `/meta`, so it asks nothing: the table
      // renders loading and the browser loads its metadata after hydration. The
      // state still gets its client, as a cache entry would.
      client ??= createMetaClient(url, opts?.clientFactory, locale);
    }
    const stop = startUnits(units);
    follow();
    reload = again;
    return () => {
      stop();
      reload = undefined;
      if (pending && state.loadingMetadata.value && wait.isWaiting()) {
        // Nobody waits for it any more; a new start asks anew.
        pending.abort();
        entry = undefined;
      }
      release?.();
      release = undefined;
    };
  }

  return { state, client: () => client, locale, start };
}
