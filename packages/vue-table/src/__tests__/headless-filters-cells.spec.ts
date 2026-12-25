// @vitest-environment happy-dom
//
// A custom filter and a custom table built only on `<AsTableRoot>`'s context
// and slot and the package exports — no stock filter field, dialog or
// renderer — get the metadata-driven machinery the stock ones use: which
// value picker a column offers, the table's declined dictionaries, its
// distinct-values pager, the dictionary picker table, the condition-editing
// model, the cell bindings and the cell component.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref, type Component } from "vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import type { Client, MetaResponse, PageResult } from "@atscript/db-client";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import {
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  type ColumnDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import {
  AsTableCellValue,
  AsTableRoot,
  ROW_ACTIONS_PATH,
  ROW_ACTIONS_TYPE,
  clearTableCache,
  resolveCellComponent,
  useDistinctPicker,
  useTableContext,
  useTableFilter,
  useValueHelpTable,
  type ReactiveTableState,
} from "../index";
import AsFilterValueHelp from "../components/internal/as-filter-value-help.vue";
import { createMockClient, createMockMeta, mockColumn, mountWithTableContext } from "./helpers";

type Row = Record<string, unknown>;

beforeAll(() => installDynamicResolver());
afterEach(() => {
  clearTableCache();
  resetMetaCache();
  resetDefaultClientFactory();
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

const status = mockColumn("status", {
  type: "enum",
  options: [
    { key: "open", label: "Open" },
    { key: "closed", label: "Closed" },
  ],
});
const city = mockColumn("city", { distinct: { url: "/orders", field: "city" } });
const countryInfo = { url: "/countries", targetField: "code" };
const country = mockColumn("country", { type: "ref", valueHelpInfo: countryInfo });
const note = mockColumn("note");
const placed = mockColumn("placed", { type: "date", valueKind: "isoDate" });

/** Mounts `setup` as a custom filter inside a table of `columns`; it returns what it renders. */
function customFilter<T>(
  columns: ColumnDef[],
  setup: (state: ReactiveTableState) => T,
  opts: Parameters<typeof mountWithTableContext>[1] = {},
) {
  let out!: T;
  const { state, wrapper } = mountWithTableContext(
    defineComponent({
      setup() {
        out = setup(useTableContext().state);
        return () => h("div");
      },
    }),
    { columns, ...opts },
  );
  return { state, wrapper, out };
}

describe("headless value pickers: state.valuePickers", () => {
  it("tells a custom filter which picker each column offers", () => {
    const { out } = customFilter([status, city, country, note], (state) =>
      [status, city, country, note].map((c) => state.valuePickers.mode(c)),
    );
    expect(out).toEqual(["options", "distinct", "dictionary", undefined]);
  });

  it("shares the table's distinct pager: the stock value-help tab reuses a custom filter's first page", async () => {
    const aggregate = vi.fn(async () => [{ city: "Berlin" }, { city: "Bonn" }]);
    setDefaultClientFactory(
      () => ({ meta: async () => createMockMeta(["city"]), aggregate }) as never,
    );
    let first!: Promise<PageResult<Row>>;
    const { wrapper } = mountWithTableContext(
      defineComponent({
        setup() {
          const { state } = useTableContext();
          // a custom filter's dropdown: the first page of the column's values
          first = state.valuePickers.distinctPager(city)("", 1, 100);
          return () => h(AsFilterValueHelp, { column: city, modelValue: [] });
        },
      }),
      { columns: [city], forceFilters: { region: "EU" } },
    );
    expect((await first).data.map((r) => r.__value)).toEqual(["Berlin", "Bonn"]);
    // in the table's scope
    expect((aggregate.mock.calls[0] as unknown[])[0]).toMatchObject({ filter: { region: "EU" } });

    // the stock value-help tab of the same table pages through the same pager
    const vh = wrapper.findComponent(AsFilterValueHelp as never);
    await flushPromises();
    const inner = (
      vh as unknown as { vm: { $: { setupState: { innerState: ReactiveTableState } } } }
    ).vm.$.setupState.innerState;
    inner.viewportRowCount.value = 10;
    await flushPromises();
    await nextTick();
    await flushPromises();
    expect([...inner.windowCache.value.values()].map((r) => r.__value)).toEqual(["Berlin", "Bonn"]);
    expect(aggregate).toHaveBeenCalledTimes(1);
  });

  it("lists a dictionary with useValueHelpTable; a 4xx from it declines the table's picker", async () => {
    const dictionary = createMockClient({
      meta: createMockMeta(["code", "name"]),
      data: [{ code: "DE", name: "Germany" }],
    });
    setDefaultClientFactory(() => dictionary.client);
    const { state, out } = customFilter([country], () =>
      useValueHelpTable(countryInfo, { limit: 10, provideContext: false }),
    );
    expect(await out.open()).not.toBeNull();
    out.state.query();
    await flushPromises();
    // its columns clamped to what it lists (`valueHelpColumns`)
    expect(out.columns.value.map((c) => c.path)).toContain("code");
    expect(out.state.columnNames.value).toEqual(out.columns.value.map((c) => c.path));
    expect(out.state.results.value).toEqual([{ code: "DE", name: "Germany" }]);
    expect(state.valuePickers.mode(country)).toBe("dictionary");

    // a dropdown's search: the first `limit` matches into the inner table's results
    const query = vi.fn(async () => [{ code: "DK", name: "Denmark" }]);
    Object.assign(dictionary.client, { query });
    await out.search("D");
    expect(out.state.results.value).toEqual([{ code: "DK", name: "Denmark" }]);
    expect(out.state.querying.value).toBe(false);
    expect((query.mock.calls[0] as unknown[])[0]).toMatchObject({ controls: { $limit: 10 } });

    resetMetaCache();
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.reject(Object.assign(new Error("forbidden"), { status: 403 })),
        }) as never,
    );
    const declined = customFilter([country], () =>
      useValueHelpTable(countryInfo, { provideContext: false }),
    );
    expect(await declined.out.resolve()).toBeNull();
    expect(declined.state.valuePickers.mode(country)).toBeUndefined();
  });

  it("useValueHelpTable asks for 100 rows at a time without a `limit`", async () => {
    const dictionary = createMockClient({ meta: createMockMeta(["code", "name"]) });
    setDefaultClientFactory(() => dictionary.client);
    const { out } = customFilter([country], () =>
      useValueHelpTable(countryInfo, { provideContext: false }),
    );
    await out.open();
    out.state.query();
    await flushPromises();
    expect((dictionary.pagesFn.mock.calls[0] as unknown[])[2]).toBe(100);
  });

  // WHY: a slow older search landed last and overwrote the newer one's rows, and the first
  // search to settle turned `querying` off while the newer one was still out.
  it("useValueHelpTable's search: the latest wins, querying until it settles", async () => {
    const dictionary = createMockClient({ meta: createMockMeta(["code", "name"]) });
    const answers: ((rows: Row[]) => void)[] = [];
    Object.assign(dictionary.client, {
      query: () => new Promise<Row[]>((resolve) => answers.push(resolve)),
    });
    setDefaultClientFactory(() => dictionary.client);
    const { out } = customFilter([country], () =>
      useValueHelpTable(countryInfo, { limit: 10, provideContext: false }),
    );
    await out.resolve();
    const denmark = [{ code: "DK", name: "Denmark" }];
    const germany = [{ code: "DE", name: "Germany" }];

    // the older settles first: dropped, still querying
    const older = out.search("D");
    await flushPromises();
    const newer = out.search("De");
    await flushPromises();
    expect(answers).toHaveLength(2);
    answers[0]!(denmark);
    await older;
    expect(out.state.querying.value).toBe(true);
    expect(out.state.results.value).not.toEqual(denmark);
    answers[1]!(germany);
    await newer;
    expect(out.state.results.value).toEqual(germany);
    expect(out.state.querying.value).toBe(false);

    // the older settles last: the newer's rows stay
    const slow = out.search("Da");
    await flushPromises();
    const fast = out.search("Dä");
    await flushPromises();
    expect(answers).toHaveLength(4);
    answers[3]!(germany);
    await fast;
    answers[2]!(denmark);
    await slow;
    expect(out.state.results.value).toEqual(germany);
    expect(out.state.querying.value).toBe(false);
  });

  // WHY: a dropdown's first page (the inner table's query) and a typed search both write the
  // rows; a slow first page landing after the search must not show unsearched rows under the text.
  it("useValueHelpTable's search wins over a first page still in flight", async () => {
    const dictionary = createMockClient({ meta: createMockMeta(["code", "name"]) });
    let firstPage!: (page: PageResult<Row>) => void;
    Object.assign(dictionary.client, {
      pages: () => new Promise<PageResult<Row>>((resolve) => (firstPage = resolve)),
      query: async () => [{ code: "DE", name: "Germany" }],
    });
    setDefaultClientFactory(() => dictionary.client);
    const { out } = customFilter([country], () =>
      useValueHelpTable(countryInfo, { limit: 10, provideContext: false }),
    );
    await out.open();
    out.state.query();
    await flushPromises();
    const searched = out.search("De");
    await flushPromises();
    firstPage({
      data: [{ code: "DK", name: "Denmark" }],
      count: 1,
      page: 1,
      itemsPerPage: 10,
      pages: 1,
    });
    await searched;
    await flushPromises();
    expect(out.state.results.value).toEqual([{ code: "DE", name: "Germany" }]);
    expect(out.state.querying.value).toBe(false);
  });

  // WHY: each custom dropdown re-guarded the distinct pager against a slow older search.
  it("searches a column's distinct values with useDistinctPicker: the latest wins", async () => {
    const answers: ((rows: Row[]) => void)[] = [];
    const aggregate = vi.fn(() => new Promise<Row[]>((resolve) => answers.push(resolve)));
    setDefaultClientFactory(
      () => ({ meta: async () => createMockMeta(["city"]), aggregate }) as never,
    );
    const scope = ref<Record<string, unknown>>({ region: "EU" });
    const { out: picker } = customFilter([city], () => useDistinctPicker(city, { limit: 2 }), {
      forceFilters: scope as never,
    });
    const older = picker.search("B");
    const newer = picker.search("Bo");
    await flushPromises();
    answers[0]!([{ city: "Berlin" }, { city: "Bonn" }, { city: "Bochum" }]);
    await older;
    expect(picker.querying.value).toBe(true);
    expect(picker.results.value).toEqual([]);
    answers[1]!([{ city: "Bonn" }, { city: "Bochum" }, { city: "Borkum" }]);
    await newer;
    expect(picker.results.value.map((r) => r.__value)).toEqual(["Bonn", "Bochum"]);
    expect(picker.more.value).toBe(true);
    expect(picker.querying.value).toBe(false);
    // in the table's scope, through its pager
    expect((aggregate.mock.calls[1] as unknown[])[0]).toMatchObject({
      filter: { $and: [{ region: "EU" }, { city: { $regex: "/^Bo/i" } }] },
    });

    // the unsearched first page is asked once per scope: an open searches again, a scope change refetches
    const first = picker.search("");
    await flushPromises();
    answers[2]!([{ city: "Berlin" }]);
    await first;
    await picker.search("");
    expect(aggregate).toHaveBeenCalledTimes(3);
    scope.value = { region: "US" };
    await nextTick();
    void picker.search("");
    await flushPromises();
    expect(aggregate).toHaveBeenCalledTimes(4);
    expect((aggregate.mock.calls[3] as unknown[])[0]).toMatchObject({ filter: { region: "US" } });
  });
});

describe("headless condition editing: useTableFilter", () => {
  it("is the dialog's draft: picked values apart from typed conditions, a blank default row, apply", () => {
    const { state, out: filter } = customFilter([status], (s) => {
      s.setFieldFilter("status", [
        { type: "eq", value: ["open"] },
        { type: "ne", value: ["closed"] },
      ]);
      return useTableFilter(status, s);
    });
    expect(filter.pickerMode.value).toBe("options");
    expect(filter.picked.value).toEqual([{ type: "eq", value: ["open"] }]);
    expect(filter.conditions.value).toEqual([{ type: "ne", value: ["closed"] }]);

    filter.removeCondition(0);
    expect(filter.conditions.value).toEqual([{ type: filter.defaultCondition.value, value: [] }]);
    filter.addCondition();
    filter.updateCondition(1, { type: "eq", value: ["closed"] });
    expect(filter.filledCount.value).toBe(1);

    filter.apply();
    expect(state.filters.value.status).toEqual([
      { type: "eq", value: ["open"] },
      { type: "eq", value: ["closed"] },
    ]);

    filter.clear();
    filter.apply();
    expect(state.filters.value.status).toBeUndefined();
  });

  it("offers the temporal shortcuts on a date column only, worded in the table's texts", () => {
    const { out } = customFilter([placed, note], (s) => ({
      date: useTableFilter(placed, s),
      text: useTableFilter(note, s),
    }));
    expect(out.text.shortcuts.value).toEqual([]);
    const last7 = out.date.shortcuts.value.find((s) => s.label === "Last 7 days")!;
    out.date.applyShortcut(last7);
    expect(out.date.conditions.value).toEqual([{ type: "bw", value: ["today-6", "today"] }]);
  });

  // WHY: the draft stayed the old column's until `reset()` was called — a custom dialog that
  // switched columns without it applied one column's draft to another.
  it("re-seeds itself when the column changes: apply writes the new column's own draft", async () => {
    const column = ref<ColumnDef>(status);
    const { state, out: filter } = customFilter([status, note], (s) => {
      s.setFieldFilter("status", [{ type: "eq", value: ["open"] }]);
      s.setFieldFilter("note", [{ type: "contains", value: ["x"] }]);
      return useTableFilter(column, s);
    });
    expect(filter.picked.value).toEqual([{ type: "eq", value: ["open"] }]);
    filter.picked.value = []; // an edit of the status draft, never applied

    column.value = note;
    await nextTick();
    expect(filter.pickerMode.value).toBeUndefined();
    expect(filter.picked.value).toEqual([]);
    expect(filter.conditions.value).toEqual([{ type: "contains", value: ["x"] }]);
    filter.updateCondition(0, { value: ["y"] });
    filter.apply();
    expect(state.filters.value.note).toEqual([{ type: "contains", value: ["y"] }]);
    expect(state.filters.value.status).toEqual([{ type: "eq", value: ["open"] }]);
  });

  // WHY: a picker declined while the draft was open left its picks in `picked`, which a
  // conditions-only UI never shows (the contract: `picked` is `[]` without a picker).
  it("a declined picker's picks become typed conditions, none lost", async () => {
    const { state, out: filter } = customFilter([country], (s) => {
      s.setFieldFilter("country", [{ type: "eq", value: ["DE"] }]);
      return useTableFilter(country, s);
    });
    expect(filter.pickerMode.value).toBe("dictionary");
    expect(filter.picked.value).toEqual([{ type: "eq", value: ["DE"] }]);

    state.valuePickers.decline(countryInfo, Object.assign(new Error("forbidden"), { status: 403 }));
    await nextTick();
    expect(filter.pickerMode.value).toBeUndefined();
    expect(filter.picked.value).toEqual([]);
    expect(filter.conditions.value).toEqual([{ type: "eq", value: ["DE"] }]);
    filter.apply();
    expect(state.filters.value.country).toEqual([{ type: "eq", value: ["DE"] }]);
  });
});

// ── A custom table on AsTableRoot: cell bindings and cell components ─────────

function ordersMeta(): MetaResponse {
  const obj = defineAnnotatedType("object");
  obj.prop("id", defineAnnotatedType().designType("string").$type);
  const name = defineAnnotatedType().designType("string");
  name.annotate("ui.table.classes" as never, ["bold"] as never);
  obj.prop("name", name.$type);
  const state = defineAnnotatedType().designType("string");
  state.annotate(
    "ui.table.fn.classes" as never,
    "(row, ctx) => row.state === 'paid' ? 'paid-' + ctx.rowIndex + '-' + ctx.searchTerm : ''" as never,
  );
  state.annotate(
    "ui.table.fn.attr" as never,
    [{ name: "title", fn: "(row, ctx, t) => t('UI_YES')" }] as never,
  );
  state.annotate("ui.table.component" as never, "badge" as never);
  obj.prop("state", state.$type);
  obj.prop("total", defineAnnotatedType().designType("number").$type);
  return {
    type: serializeAnnotatedType(obj.$type),
    fields: {
      id: { sortable: true, filterable: true },
      name: { sortable: true, filterable: true },
      state: { sortable: true, filterable: true },
      total: { sortable: true, filterable: true },
    },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  } as MetaResponse;
}

const orders: Row[] = [
  { id: "o1", name: "Ann", state: "paid", total: 5 },
  { id: "o2", name: "Bob", state: "open", total: 7 },
];

const tag = (name: string): Component =>
  defineComponent({ setup: () => () => h("i", { class: name }) });
const Badge = tag("badge");
const NumberCell = tag("number-cell");
const MyRowActions = tag("my-row-actions");

/** A custom table: one `<td>` per column, its bindings and component from the headless API. */
const CustomTable = defineComponent({
  setup() {
    const ctx = useTableContext();
    const { state } = ctx;
    const columns = (): ColumnDef[] => [
      ...state.columns.value,
      { ...mockColumn(ROW_ACTIONS_PATH), type: ROW_ACTIONS_TYPE },
    ];
    return () =>
      h(
        "table",
        state.results.value.map((row, i) =>
          h(
            "tr",
            columns().map((col) =>
              h("td", { "data-col": col.path, ...state.cellBindings(row, col, i) }, [
                h(resolveCellComponent(col, ctx) as never, { row, column: col }),
              ]),
            ),
          ),
        ),
      );
  },
});

function mountCustomTable(rootProps: Record<string, unknown> = {}) {
  const client = {
    meta: () => Promise.resolve(ordersMeta()),
    pages: vi.fn(async () => ({ data: orders, count: 2, page: 1, itemsPerPage: 25, pages: 1 })),
  } as unknown as Client;
  return mount(
    defineComponent({
      setup: () => () =>
        h(
          AsTableRoot as never,
          { url: "/orders", clientFactory: () => client, ...rootProps },
          { default: () => h(CustomTable) },
        ),
    }),
    { attachTo: document.body },
  );
}

describe("headless cells: state.cellBindings and resolveCellComponent", () => {
  it("binds @ui.table.classes and @ui.table.fn.* with the row, ctx and t scope", async () => {
    const wrapper = mountCustomTable();
    await flushPromises();
    const cell = (row: number, col: string) =>
      wrapper.findAll("tr")[row]!.find(`td[data-col="${col}"]`);
    expect(cell(0, "name").classes()).toContain("bold");
    expect(cell(0, "state").classes()).toContain("paid-0-");
    expect(cell(0, "state").attributes("title")).toBe("Yes");
    expect(cell(1, "state").classes()).not.toContain("paid-1-");
    expect(cell(0, "total").attributes()).not.toHaveProperty("class");
  });

  it("resolves the cell component in the stock order", async () => {
    const wrapper = mountCustomTable({
      components: { badge: Badge },
      types: { number: NumberCell },
      controls: { rowActions: MyRowActions },
    });
    await flushPromises();
    const first = wrapper.findAll("tr")[0]!;
    expect(first.find('td[data-col="state"] .badge').exists()).toBe(true);
    expect(first.find('td[data-col="total"] .number-cell').exists()).toBe(true);
    expect(first.find(`td[data-col="${ROW_ACTIONS_PATH}"] .my-row-actions`).exists()).toBe(true);
    expect(first.find('td[data-col="name"]').text()).toBe("Ann");
  });

  it("falls back to the type's, then the stock cell", () => {
    const ctx = { controls: {}, types: { text: NumberCell } } as Parameters<
      typeof resolveCellComponent
    >[1];
    expect(resolveCellComponent(mockColumn("a", { component: "missing" }), ctx)).toBe(NumberCell);
    expect(resolveCellComponent(mockColumn("b", { type: "date" }), ctx)).toBe(AsTableCellValue);
  });
});
