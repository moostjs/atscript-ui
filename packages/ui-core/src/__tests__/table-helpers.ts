import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import {
  createTableDef,
  getUiTexts,
  type ClientFactory,
  type ColumnDef,
  type MetaResponse,
  type SortControl,
  type TableDef,
} from "@atscript/ui";
import type { DisplayColumnDef, UrlQuerySync } from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";
import type { Client } from "@atscript/db-client";
import { vi } from "vitest";
import type { MaybeRefOrGetter, Ref } from "../reactivity";
import { Device } from "./fixtures/formats.as";
import {
  createStaticTableCore,
  createTableCore,
  type CreateStaticTableStateOptions,
  type QueryFn,
  type TableCoreOptions,
  type TableSelectionOptions,
} from "../table/table-state";
import type { MainActionRequest, ReactiveTableState } from "../table/types";

// Taken before a test installs fake timers.
const schedule = globalThis.setImmediate;

/** Lets every answered request settle, under fake timers too. */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) => schedule(resolve));
}

/**
 * Build a simple MetaResponse for testing.
 * Creates an object type with the given field names (all string, sortable, filterable).
 */
export function createMockMeta(
  fieldNames: string[],
  opts?: { actions?: MetaResponse["actions"] },
): MetaResponse {
  const h = defineAnnotatedType("object");
  for (const name of fieldNames) {
    const prop = defineAnnotatedType().designType("string");
    prop.annotate("meta.label" as keyof AtscriptMetadata, name as never);
    h.prop(name, prop.$type);
  }
  const serialized = serializeAnnotatedType(h.$type);

  const fields: Record<string, { sortable: boolean; filterable: boolean }> = {};
  for (const name of fieldNames) {
    fields[name] = { sortable: true, filterable: true };
  }

  return {
    type: serialized,
    fields,
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: opts?.actions ?? [],
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

/** The column of `Device` at `path`, from its compiled type. */
export function formatColumn(path: string): ColumnDef {
  const capable = { sortable: true, filterable: true };
  const fields = { id: capable, address: capable, owner: capable, name: capable };
  const meta = { ...createMockMeta([]), type: serializeAnnotatedType(Device), fields };
  return createTableDef(meta).columns.find((column) => column.path === path)!;
}

/**
 * Create a mock client for testing.
 * Returns a client whose meta() returns the given MetaResponse
 * and pages() returns the given data/count.
 */
export function createMockClient(opts: {
  meta: MetaResponse;
  data?: Record<string, unknown>[];
  count?: number;
}): { client: Client; pagesFn: ReturnType<typeof vi.fn> } {
  const pagesFn = vi.fn().mockResolvedValue({
    data: opts.data ?? [],
    count: opts.count ?? opts.data?.length ?? 0,
    page: 1,
    itemsPerPage: 50,
    pages: 1,
  });
  return {
    client: {
      meta: () => Promise.resolve(opts.meta),
      pages: pagesFn,
    } as unknown as Client,
    pagesFn,
  };
}

/**
 * A deferred `pages()` mock: returns a `vi.fn` fetcher whose promise stays
 * pending until you call `resolve(...)`, letting a test assert mid-flight
 * state (keep-rows-until-settle, the `querying` flag) before the response
 * lands. The resolver fills in the fixed `page`/`itemsPerPage`/`pages` fields.
 */
export function deferredPages(): {
  fetchFn: ReturnType<typeof vi.fn>;
  resolve: (v: { data: unknown[]; count: number }) => void;
} {
  let resolveFetch!: (v: { data: unknown[]; count: number }) => void;
  const fetchFn = vi.fn(
    () =>
      new Promise<{
        data: unknown[];
        count: number;
        page: number;
        itemsPerPage: number;
        pages: number;
      }>((res) => {
        resolveFetch = (v) => res({ ...v, page: 1, itemsPerPage: 50, pages: 1 });
      }),
  );
  return { fetchFn, resolve: (v) => resolveFetch(v) };
}

/**
 * Minimal stub Client for tests that don't exercise fetch behaviour. Calling
 * `pages` returns an empty page; tests that need real fetch behaviour should
 * use `createMockClient` instead.
 */
export function stubClient(overrides?: Partial<Client>): Client {
  return {
    meta: () => Promise.resolve({} as never),
    pages: () => Promise.resolve({ data: [], count: 0, page: 1, itemsPerPage: 50, pages: 1 }),
    ...overrides,
  } as unknown as Client;
}

/** Create a minimal ColumnDef for testing. */
export function mockColumn(path: string, overrides?: Partial<ColumnDef>): ColumnDef {
  return {
    path,
    label: path,
    type: "text",
    sortable: true,
    filterable: true,
    nullable: false,
    order: 0,
    ...overrides,
  };
}

/** Generate `count` consecutive `{ id }` rows starting at `start`. */
export function rows(start: number, count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({ id: start + i }));
}

/**
 * Create a minimal TableDef for testing. `fetchableFields` seeds from the
 * column paths plus any `fetchableExtra` paths — the latter models
 * `@ui.table.exclude` fields that are server-returnable (valid `selectWith`
 * targets) but never appear as columns.
 */
export function mockTableDef(columns: ColumnDef[], fetchableExtra: string[] = []): TableDef {
  return {
    type: defineAnnotatedType("object").$type,
    columns,
    flatMap: new Map(),
    fetchableFields: new Set([...columns.map((c) => c.path), ...fetchableExtra]),
    primaryKeys: ["id"],
    preferredId: ["id"],
    identifierFields: ["id"],
    crud: { query: [], pages: [], one: [] },
    canRemove: false,
    actions: { table: [], row: [], rows: [], default: {} },
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

/** Build a `KeyboardEvent("keydown")` with sensible defaults. */
export function kbd(opts: Partial<KeyboardEventInit> & { key: string }): KeyboardEvent {
  return new KeyboardEvent("keydown", { cancelable: true, ...opts });
}

/** Capture all `requestMainAction` payloads against `state`; returns the captured array + a dispose. */
export function captureMainActions(state: ReactiveTableState): {
  captured: MainActionRequest[];
  dispose: () => void;
} {
  const captured: MainActionRequest[] = [];
  const dispose = state.registerMainActionListener((req) => captured.push(req));
  return { captured, dispose };
}

/**
 * Seed `windowCache`/`results`/`totalCount` from an in-memory rows array so
 * tests can exercise active-row + selection behaviour without a real fetch.
 */
export function seedWindowCache(
  state: ReactiveTableState,
  rows: Record<string, unknown>[],
  totalCount = rows.length,
) {
  if (rows.length > 0) {
    const cache = new Map<number, Record<string, unknown>>();
    rows.forEach((r, i) => cache.set(i, r));
    state.windowCache.value = cache;
    state.results.value = rows;
  }
  state.totalCount.value = totalCount;
}

export interface TableStateOptions {
  /** The UI locale the client asks in (`locale` of the table). */
  locale?: string;
  /** The table's client factory (`state.clientFactory`). */
  clientFactory?: ClientFactory;
  data?: Record<string, unknown>[];
  count?: number;
  pages?: ReturnType<typeof vi.fn>;
  client?: Client;
  columns?: ColumnDef[];
  /**
   * Server-returnable field paths that are NOT columns — models
   * `@ui.table.exclude` fields valid as `selectWith` targets. Seeded into the
   * def's `fetchableFields` without becoming columns.
   */
  fetchableExtra?: string[];
  queryOnMount?: boolean;
  blockSize?: number;
  blockQuery?: boolean | (() => boolean);
  queryRows?: boolean | (() => boolean);
  forceFilters?: MaybeRefOrGetter<FilterExpr | undefined>;
  forceSorters?: MaybeRefOrGetter<SortControl[] | undefined>;
  alwaysSelected?: MaybeRefOrGetter<string[] | undefined>;
  /** The IANA zone dates are read in (`query.timeZone`). */
  timeZone?: MaybeRefOrGetter<string | undefined>;
  weekStart?: MaybeRefOrGetter<number | undefined>;
  /** Configured default for the runtime relevance flag. */
  ignoreSortersWhenSearched?: boolean;
  queryFn?: QueryFn;
  /** The query fn orders the whole dataset itself (the in-memory provider). */
  preSorted?: boolean;
  maxQueryLength?: number;
  /** URL bridge: gate first query until ref is `true`. */
  urlQueryReady?: Ref<boolean>;
  /** URL bridge: fired with the serialized URL on every state-driven URL change. */
  onUrlQueryChange?: (s: string) => void;
  /** URL bridge: per-aspect opt-in/out. */
  urlQuerySync?: UrlQuerySync;
  /** Default page size — also used as the URL bridge's default items-per-page. */
  limit?: number;
  /** Selection options (notably `rowValueFn`). */
  selection?: TableSelectionOptions;
  /** Client-owned columns merged into the def's columns. */
  displayColumns?: readonly DisplayColumnDef[];
  /** The definition the table loads (`createTableDef(...)`). Default: `mockTableDef(columns)`. */
  def?: TableDef;
}

/** The mock client `opts` describe, and its columns. */
export function buildClient(
  opts: TableStateOptions = {},
  defaults: { data: Record<string, unknown>[]; count: number },
) {
  const cols = opts.columns ?? [mockColumn("name")];
  const fields = [...cols.map((c) => c.path), ...(opts.fetchableExtra ?? [])];
  const mock = createMockClient({
    meta: createMockMeta(fields),
    data: opts.data ?? defaults.data,
    count: opts.count ?? defaults.count,
  });
  if (opts.pages) mock.client.pages = opts.pages as never;
  return { ...mock, columns: cols };
}

/** The options of `createTableCore` for `opts`, but the client. */
export function coreOptions(opts: TableStateOptions): Omit<TableCoreOptions, "client"> {
  return {
    locale: opts.locale,
    clientFactory: opts.clientFactory,
    limit: opts.limit,
    selection: opts.selection,
    displayColumns: opts.displayColumns,
    query: {
      queryOnMount: opts.queryOnMount,
      blockQuery: opts.blockQuery,
      queryRows: opts.queryRows,
      forceFilters: opts.forceFilters,
      forceSorters: opts.forceSorters,
      alwaysSelected: opts.alwaysSelected,
      timeZone: opts.timeZone,
      weekStart: opts.weekStart,
      ignoreSortersWhenSearched: opts.ignoreSortersWhenSearched,
      fn: opts.queryFn,
      preSorted: opts.preSorted,
      maxQueryLength: opts.maxQueryLength,
      urlQueryReady: opts.urlQueryReady,
      onUrlQueryChange: opts.onUrlQueryChange,
      urlQuerySync: opts.urlQuerySync,
    },
    window: { blockSize: opts.blockSize },
  };
}

const env = { texts: getUiTexts() };

/** A started table over `client`; it loads with `internals.init(def)`. */
export function startCore({
  client,
  ...opts
}: Omit<TableCoreOptions, "client"> & { client: Client }) {
  const table = createTableCore({ ...opts, client: () => client }, env);
  const stop = table.start();
  return { state: table.state, internals: table.internals, stop };
}

/** A started table over in-memory rows. */
export function startStaticCore(opts: CreateStaticTableStateOptions): ReactiveTableState {
  const table = createStaticTableCore(opts, env);
  table.start();
  return table.state;
}

interface StartedTable {
  state: ReactiveTableState;
  pagesFn: ReturnType<typeof vi.fn>;
  client: Client;
  stop: () => void;
}

/**
 * A started table loaded with `mockTableDef(columns)`. Default `queryOnMount: false`: the test
 * triggers its queries itself.
 */
export function startTableState(opts: TableStateOptions = {}): StartedTable {
  const { client, pagesFn, columns } = buildClient(opts, {
    data: [{ id: 1 }, { id: 2 }],
    count: 10,
  });
  const { state, internals, stop } = startCore({
    ...coreOptions({ ...opts, queryOnMount: opts.queryOnMount ?? false }),
    client: opts.client ?? client,
  });
  internals.init(opts.def ?? mockTableDef(columns, opts.fetchableExtra));
  return { state, pagesFn, client, stop };
}

/** Like `startTableState`, but it loads when the test calls `init()`. */
export function startTableStateDeferred(
  opts: TableStateOptions = {},
): StartedTable & { init: (def?: TableDef) => void } {
  const { client, pagesFn, columns } = buildClient(opts, { data: [], count: 0 });
  const { state, internals, stop } = startCore({
    ...coreOptions(opts),
    client: opts.client ?? client,
  });
  const init = (def?: TableDef) =>
    internals.init(def ?? mockTableDef(columns, opts.fetchableExtra));
  return { state, pagesFn, client, stop, init };
}
