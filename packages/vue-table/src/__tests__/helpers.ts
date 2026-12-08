import {
  setDefaultClientFactory,
  type ColumnDef,
  type MetaResponse,
  type TableDef,
} from "@atscript/ui";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import type { Client } from "@atscript/db-client";
import { mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, type Component, type MaybeRefOrGetter, type Slots } from "vue";
import { vi } from "vitest";
import {
  createStaticTableState,
  createTableState,
  provideTableContext,
  type QueryFn,
} from "../composables/use-table-state";
import { provideCellLocale, type CellLocale } from "../composables/use-cell-locale";
import type {
  MainActionRequest,
  ReactiveTableState,
  TAsCellTypeComponents,
  TAsTableControls,
} from "../types";
import type { FilterExpr } from "@uniqu/core";
import type { SortControl } from "@atscript/ui";

/**
 * Override `getBoundingClientRect()` on a single element so happy-dom returns
 * deterministic geometry for drag-position math.
 */
export function stubRect(el: Element, left: number, width: number, height = 24) {
  el.getBoundingClientRect = () =>
    ({
      left,
      width,
      top: 0,
      right: left + width,
      bottom: height,
      height,
      x: left,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

/** Resolve the rendered `<th>` for a column path; throws if not found. */
export function thByPath(root: ParentNode, path: string): HTMLElement {
  const th = root.querySelector(`th[data-column-path="${path}"]`);
  if (!th) throw new Error(`<th> for path "${path}" not found`);
  return th as HTMLElement;
}

/** Stubs `setPointerCapture` since happy-dom doesn't implement pointer capture. */
export function handleOf(th: HTMLElement): HTMLElement {
  const handle = th.querySelector(".as-th-resize-handle") as HTMLElement | null;
  if (!handle) throw new Error("resize handle not found in th");
  if (!(handle as HTMLElement & { setPointerCapture?: unknown }).setPointerCapture) {
    (handle as unknown as { setPointerCapture: () => void }).setPointerCapture = () => {};
  }
  return handle;
}

/** happy-dom doesn't implement PointerEvent — fill the gap with property injection. */
export function pointerEvent(type: string, init: Partial<PointerEvent> = {}) {
  const ev = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.assign(ev, { pointerId: 1, pointerType: "mouse", isPrimary: true }, init);
  return ev;
}

/**
 * Build a synthetic native DragEvent with a stub DataTransfer. happy-dom does
 * not implement DragEvent / DataTransfer; this fills the gap for unit tests.
 */
export function dragEvent(type: string, init: Partial<DragEvent> = {}) {
  const ev = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(ev, "dataTransfer", {
    value: {
      effectAllowed: "",
      dropEffect: "",
      setData: () => {},
      getData: () => "",
    },
    writable: false,
  });
  Object.assign(ev, init);
  return ev;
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

type MountTableStateOptions = {
  /** The UI locale the client asks in (`TableContext.locale`, `createTableState`'s `locale`). */
  locale?: string;
  /** Runs in a parent's setup, above the table's — e.g. the app's `provideAsLocale`. */
  parentSetup?: () => void;
  /** The table's client factory (`state.clientFactory`). */
  clientFactory?: import("@atscript/ui").ClientFactory;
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
  forceFilters?: MaybeRefOrGetter<FilterExpr | undefined>;
  forceSorters?: MaybeRefOrGetter<SortControl[] | undefined>;
  alwaysSelected?: MaybeRefOrGetter<string[] | undefined>;
  /** The IANA zone dates are read in (`createTableState`'s `query.timeZone`). */
  timeZone?: MaybeRefOrGetter<string | undefined>;
  weekStart?: MaybeRefOrGetter<number | undefined>;
  /** Configured default for the runtime relevance flag. */
  ignoreSortersWhenSearched?: boolean;
  queryFn?: QueryFn;
  /** The query fn orders the whole dataset itself (the in-memory provider). */
  preSorted?: boolean;
  /** URL bridge: gate first query until ref is `true`. */
  urlQueryReady?: import("vue").Ref<boolean>;
  /** URL bridge: fired with the serialized URL on every state-driven URL change. */
  onUrlQueryChange?: (s: string) => void;
  /** URL bridge: per-aspect opt-in/out. */
  urlQuerySync?: import("@atscript/ui-table").UrlQuerySync;
  /** Default page size — also used as the URL bridge's default items-per-page. */
  limit?: number;
  /** Selection options (notably `rowValueFn`). */
  selection?: import("../composables/use-table-state").TableSelectionOptions;
  /** Client-owned columns merged into the def's columns. */
  displayColumns?: readonly import("@atscript/ui-table").DisplayColumnDef[];
  /** The definition the table loads (`createTableDef(...)`). Default: `mockTableDef(columns)`. */
  def?: TableDef;
  /** Skin-slot overrides provided with the table context (`TableContext.controls`). */
  controls?: TAsTableControls;
  /** Cell-type → component map provided with the table context (`TableContext.types`). */
  types?: TAsCellTypeComponents;
};

function buildClient(
  opts: MountTableStateOptions = {},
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

function mountWith(
  opts: MountTableStateOptions,
  client: Client,
  initFn: (internals: { init: (def: TableDef) => void }, state: ReactiveTableState) => void,
  render?: () => unknown,
  attachTo?: boolean,
): { state: ReactiveTableState; wrapper: VueWrapper } {
  let state!: ReactiveTableState;
  const Table = defineComponent({
    setup() {
      const { state: s, internals } = createTableState({
        client: opts.client ?? client,
        locale: opts.locale,
        clientFactory: opts.clientFactory,
        limit: opts.limit,
        selection: opts.selection,
        displayColumns: opts.displayColumns,
        query: {
          queryOnMount: opts.queryOnMount,
          blockQuery: opts.blockQuery,
          forceFilters: opts.forceFilters,
          forceSorters: opts.forceSorters,
          alwaysSelected: opts.alwaysSelected,
          timeZone: opts.timeZone,
          weekStart: opts.weekStart,
          ignoreSortersWhenSearched: opts.ignoreSortersWhenSearched,
          fn: opts.queryFn,
          preSorted: opts.preSorted,
          urlQueryReady: opts.urlQueryReady,
          onUrlQueryChange: opts.onUrlQueryChange,
          urlQuerySync: opts.urlQuerySync,
        },
        window: { blockSize: opts.blockSize },
      });
      state = s;
      initFn(internals, s);
      if (!render) return () => h("div");
      provideTableContext({
        state,
        client: opts.client ?? client,
        locale: opts.locale,
        controls: opts.controls ?? {},
        types: opts.types,
      });
      return () => render() as ReturnType<typeof h>;
    },
  });
  const parentSetup = opts.parentSetup;
  const root = parentSetup
    ? defineComponent({
        setup() {
          parentSetup();
          return () => h(Table);
        },
      })
    : Table;
  const wrapper = mount(root, attachTo ? { attachTo: document.body } : undefined);
  return { state, wrapper };
}

export interface MountWithContextOptions extends MountTableStateOptions {
  /** Props handed to the mounted component. */
  props?: Record<string, unknown>;
  /** Slots handed to the mounted component. */
  slots?: Record<string, (...args: never[]) => unknown>;
  /** Rows seeded into `windowCache`/`results`/`totalCount` before first render. */
  seedRows?: Record<string, unknown>[];
  /** Total count to seed alongside `seedRows`. Defaults to `seedRows.length`. */
  totalCount?: number;
  /** Mount into `document.body` (portals, focus, `getComputedStyle`). Default true. */
  attachTo?: boolean;
  /** Mutate the synthesised `TableDef` (actions, `canRemove`, …) before init. */
  decorateDef?: (def: TableDef) => void;
  /** Run against the state after init + seeding, before the first render. */
  onReady?: (state: ReactiveTableState) => void;
}

/**
 * Mount a component INSIDE a fresh table context: builds the state the way
 * `mountTableState` does, seeds optional rows, provides the context, then
 * renders `component` with `props` / `slots`. Use for any component test that
 * would otherwise hand-roll a `defineComponent` host + `provideTableContext`.
 */
export function mountWithTableContext(
  component: unknown,
  opts: MountWithContextOptions = {},
): {
  state: ReactiveTableState;
  wrapper: VueWrapper;
  client: Client;
  pagesFn: ReturnType<typeof vi.fn>;
} {
  const { client, pagesFn, columns } = buildClient(opts, { data: [], count: 0 });
  const effective = { ...opts, queryOnMount: opts.queryOnMount ?? false };
  const { state, wrapper } = mountWith(
    effective,
    client,
    ({ init }, s) => {
      const def = opts.def ?? mockTableDef(columns, opts.fetchableExtra);
      opts.decorateDef?.(def);
      init(def);
      if (opts.seedRows) seedWindowCache(s, opts.seedRows, opts.totalCount ?? opts.seedRows.length);
      opts.onReady?.(s);
    },
    () => h(component as Parameters<typeof h>[0], opts.props, opts.slots as unknown as Slots),
    opts.attachTo ?? true,
  );
  return { state, wrapper, client: opts.client ?? client, pagesFn };
}

/**
 * Mount `createTableState()` inside a stub component, auto-init with
 * `mockTableDef(columns)`. Default `queryOnMount: false` so the test can call
 * triggers explicitly without racing the bootstrap watcher.
 */
export function mountTableState(opts: MountTableStateOptions = {}): {
  state: ReactiveTableState;
  pagesFn: ReturnType<typeof vi.fn>;
  client: Client;
} {
  const { client, pagesFn, columns } = buildClient(opts, {
    data: [{ id: 1 }, { id: 2 }],
    count: 10,
  });
  const effective = { ...opts, queryOnMount: opts.queryOnMount ?? false };
  const { state } = mountWith(effective, client, ({ init }) =>
    init(opts.def ?? mockTableDef(columns, opts.fetchableExtra)),
  );
  return { state, pagesFn, client };
}

/**
 * Like `mountTableState` but does NOT call `internals.init()`. Returns an
 * `init()` callback so the test can assert pre-init state, then trigger init.
 */
export function mountTableStateDeferred(opts: MountTableStateOptions = {}): {
  state: ReactiveTableState;
  pagesFn: ReturnType<typeof vi.fn>;
  client: Client;
  init: (def?: TableDef) => void;
} {
  const { client, pagesFn, columns } = buildClient(opts, { data: [], count: 0 });
  let initRef!: (def: TableDef) => void;
  const { state } = mountWith(opts, client, ({ init }) => {
    initRef = init;
  });
  return {
    state,
    pagesFn,
    client,
    init: (def) => initRef(def ?? mockTableDef(columns, opts.fetchableExtra)),
  };
}

/**
 * Mount a cell component as a table renders it: in a row, under a table
 * context (an in-memory state over `column`) and, with `locale`, a cell locale.
 */
export function mountCell(
  cell: Component,
  row: Record<string, unknown>,
  column: ColumnDef,
  locale?: CellLocale,
): VueWrapper {
  const Table = defineComponent({
    setup() {
      const { state } = createStaticTableState({ rows: [], columns: [column] });
      provideTableContext({ state, client: {} as Client, controls: {} });
      return () => h("table", [h("tbody", [h("tr", [h(cell, { row, column })])])]);
    },
  });
  return mount(
    defineComponent({
      setup() {
        if (locale) provideCellLocale(locale);
        return () => h(Table);
      },
    }),
  );
}

/** Mount a stub component executing `fn()` in setup. */
export function mountSetup<T>(fn: () => T): T {
  let captured!: T;
  mount(
    defineComponent({
      setup() {
        captured = fn();
        return () => h("div");
      },
    }),
  );
  return captured;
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

/**
 * A client factory recording the `[url, locale]` of every client it builds;
 * the default factory (`fallback`) throws when used.
 */
export function recordingFactory() {
  const asked: unknown[] = [];
  const factory = vi.fn((url: string, opts?: { locale?: string }) => {
    asked.push([url, opts?.locale]);
    return createMockClient({ meta: createMockMeta(["id", "name"]) }).client;
  });
  const fallback = vi.fn(() => {
    throw new Error("the default factory must not be used");
  });
  setDefaultClientFactory(fallback as never);
  return { asked, factory, fallback };
}

/** A filterable column with a `/owners` dictionary. */
export const ownerColumn = (): ColumnDef =>
  mockColumn("owner", { filterable: true, valueHelpInfo: { url: "/owners", targetField: "id" } });
