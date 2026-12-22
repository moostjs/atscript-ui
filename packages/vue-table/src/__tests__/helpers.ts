import { setDefaultClientFactory, type ColumnDef, type TableDef } from "@atscript/ui";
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
import type { ReactiveTableState, TAsCellTypeComponents, TAsTableControls } from "../types";
import type { FilterExpr } from "@uniqu/core";
import {
  createMockClient,
  createMockMeta,
  mockColumn,
  mockTableDef,
  seedWindowCache,
} from "../../../ui-core/src/__tests__/table-helpers";
import type { SortControl } from "@atscript/ui";

export {
  captureMainActions,
  createMockClient,
  createMockMeta,
  deferredPages,
  kbd,
  mockColumn,
  mockTableDef,
  rows,
  seedWindowCache,
  stubClient,
} from "../../../ui-core/src/__tests__/table-helpers";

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
