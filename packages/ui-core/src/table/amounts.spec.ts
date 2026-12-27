import { serializeMetaType } from "@atscript/db/meta";
import type { Client } from "@atscript/db-client";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, getUiTexts, resetMetaCache, type ColumnDef } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import type { FilterExpr, Uniquery } from "@uniqu/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { AmountRow, AmountSameRow } from "../__tests__/fixtures/amounts.as";
import {
  createMockMeta,
  flushPromises,
  mockColumn,
  startTableState,
} from "../__tests__/table-helpers";
import { createConditionFormat } from "./condition-format";
import { createFilterDialog } from "./filter-dialog";
import { createFilterField } from "./filter-field";
import { createFilterInput } from "./filter-input";
import { createTableExport } from "./table-export";
import { actionRefusal } from "./action-form";
import { createStaticTableCore } from "./table-state";

const env = { texts: getUiTexts() };
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  resetMetaCache();
});

const ROWS = [
  { id: 1, currency: "EUR", total: 1999, fee: 250 },
  { id: 2, currency: "JPY", total: 1999, fee: null },
  { id: 3, total: 1999 },
];

async function table(type: unknown = AmountRow, forceFilters?: FilterExpr) {
  const flags = { sortable: true, filterable: true, groupable: true };
  const names = ["id", "currency", "total", "paid", "fee", "version"];
  const aggregate = vi.fn(async (_q: unknown): Promise<unknown[]> => [{ fee: 250 }, { fee: 1999 }]);
  const queryFn = vi.fn(async (_query: Uniquery, page: number, size: number) => ({
    data: ROWS,
    count: ROWS.length,
    page,
    itemsPerPage: size,
    pages: 1,
  }));
  const def = createTableDef({
    type: serializeMetaType(type as TAtscriptAnnotatedType),
    fields: Object.fromEntries(names.map((name) => [name, flags])),
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    versionColumn: "version",
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
  });
  const client = {
    meta: async () => createMockMeta(["id"]),
    aggregate,
  } as unknown as Client;
  const { state } = startTableState({
    def,
    queryFn,
    client,
    clientFactory: () => client,
    forceFilters,
  });
  await flushPromises();
  const column = (path: string) => state.allColumns.value.find((c) => c.path === path)!;
  const sent = () => queryFn.mock.calls.at(-1)![0];
  return { state, column, aggregate, sent };
}
const eq = (value: string | number): FilterCondition => ({ type: "eq", value: [value] });
const HINT = "Filter by one currency first";

describe("a column of amounts", () => {
  it("shows the main unit, and brings the currency of each row along", async () => {
    const { state, column, sent } = await table();
    expect(ROWS.map((row) => state.cellText(row, column("total")))).toEqual([
      "€19.99",
      "¥1,999",
      "1999",
    ]);
    state.columnNames.value = ["total"];
    state.query();
    await flushPromises();
    expect(sent()).toMatchObject({
      controls: { $select: expect.arrayContaining(["total", "currency"]) },
    });
  });

  it("is exported in the main unit, with the currency beside it", async () => {
    const { state } = await table();
    const result = await createTableExport(state).exportRows({ columns: ["total", "fee"] });
    expect(result).toMatchObject({
      csv: "Total,Currency,Fee\r\n19.99,EUR,2.50\r\n1999,JPY,\r\n1999,,\r\n",
    });
  });

  it("is sorted by the stored number", async () => {
    const { state, sent } = await table();
    state.sorters.value = [{ field: "total", direction: "desc" }];
    await nextTick();
    state.query();
    await flushPromises();
    expect(sent()).toMatchObject({ controls: { $sort: { total: -1 } } });
  });
});

describe("the filter of an amount in one currency", () => {
  it("is typed and shown in the main unit; the filter, and so the address, has the stored number", async () => {
    const { state, column } = await table();
    const field = createFilterField(() => column("fee"), state, env);
    stops.push(field.start());
    expect(field.hint.value).toBeUndefined();
    field.setSearch(">=19.99");
    expect(field.commitTyped()).toBe(true);
    expect(state.filters.value.fee).toEqual([{ type: "gte", value: [1999] }]);
    expect(field.chips.value.map((c) => c.label)).toEqual([">=19.99"]);
    expect(state.buildQuery().filter).toEqual({ fee: { $gte: 1999 } });
    // more digits than a cent has
    field.setSearch("1.999");
    expect(field.commitTyped()).toBe(false);
    expect(field.search.value).toBe("1.999");
  });

  it("the distinct values are named and searched for in the main unit", async () => {
    const { state, column, aggregate } = await table();
    const page = await state.valuePickers.distinctPager(column("fee"))("", 1, 10);
    expect(page.data).toEqual([
      { __value: 250, __label: "2.50" },
      { __value: 1999, __label: "19.99" },
    ]);
    await state.valuePickers.distinctPager(column("fee"))("19.99", 1, 10);
    expect(aggregate.mock.calls.at(-1)![0]).toMatchObject({ filter: { fee: 1999 } });
    aggregate.mockClear();
    const none = await state.valuePickers.distinctPager(column("fee"))("19.999", 1, 10);
    expect(none.data).toEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });
});

describe("the filter of amounts in several currencies", () => {
  it("asks for a currency first, takes one as soon as there is one", async () => {
    const { state, column } = await table();
    const field = createFilterField(() => column("paid"), state, env);
    stops.push(field.start());
    expect(field.hint.value).toBe(HINT);
    // it may still be asked for the empty ones
    expect(field.locked.value).toBe(false);
    field.setSearch(">20");
    expect(field.commitTyped()).toBe(false);
    // the text makes room for the hint
    expect(field.search.value).toBe("");
    expect(state.filters.value).toEqual({});

    state.setFieldFilter("currency", [eq("EUR")]);
    expect(field.hint.value).toBeUndefined();
    field.setSearch(">20");
    field.commitTyped();
    expect(state.filters.value.paid).toEqual([{ type: "gt", value: ["2000"] }]);
    expect(field.chips.value[0]!.label).toBe(">20.00");
  });

  it("is locked where nothing can be asked", async () => {
    const { state, column } = await table();
    const field = createFilterField(() => column("total"), state, env);
    expect(field).toMatchObject({ hasPicker: false });
    expect(field.locked.value).toBe(true);
  });

  // WHY: a chip that says ">=19.99" while the table shows yen names another amount.
  it("a filter that is there shows what it asks the server: with the digits of now, or as stored", async () => {
    const { state, column, sent } = await table();
    const words = createConditionFormat(state);
    const condition: FilterCondition = { type: "gte", value: [1999] };
    state.setFieldFilter("total", [condition]);
    expect(words.formatCondition(column("total"), condition)).toBe(">=1999");
    state.setFieldFilter("currency", [eq("KWD")]);
    expect(words.formatCondition(column("total"), condition)).toBe(">=1.999");
    expect(words.formatValue("total", 1999)).toBe("1.999");
    state.query();
    await flushPromises();
    expect(sent().filter).toEqual({ $and: [{ total: { $gte: 1999 } }, { currency: "KWD" }] });
  });

  it("the app's own filter by one currency is enough", async () => {
    const { state, column } = await table(AmountRow, { currency: "JPY" } as FilterExpr);
    expect(state.valuePickers.filterColumn(column("total")).minorDigits).toBe(0);
  });

  it("currencies with the same digits need no choice", async () => {
    const { state, column } = await table(AmountSameRow);
    expect(state.valuePickers.filterColumn(column("total")).minorDigits).toBe(2);
    expect(state.valuePickers.filterColumn(column("currency"))).toBe(column("currency"));
  });

  it("in the dialog: the hint and `empty` alone, then its inputs in the main unit", async () => {
    const { state, column } = await table();
    const dialog = createFilterDialog(state);
    const { filter } = dialog;
    stops.push(dialog.start());
    state.openFilterDialog(column("paid"));
    await nextTick();
    expect(filter.hint.value).toBe(HINT);
    expect(filter.availableConditions.value).toEqual(["null", "notNull"]);

    state.setFieldFilter("currency", [eq("EUR")]);
    expect(filter.hint.value).toBeUndefined();
    filter.updateCondition(0, { type: "bw", value: ["1000", "2050"] });
    const input = createFilterInput({
      column: () => filter.column.value!,
      condition: () => filter.conditions.value[0]!,
      filterType: () => filter.filterType.value!,
      onChange: (next) => filter.updateCondition(0, next),
      t: env.texts.t,
    });
    expect([input.boxText(0), input.boxText(1)]).toEqual(["10.00", "20.50"]);
    input.type(1, "30.");
    input.type(1, "30.5");
    expect(filter.conditions.value[0]!.value).toEqual(["1000", "3050"]);
    expect(input.boxText(1)).toBe("30.5");
    input.type(1, "30.555");
    expect(filter.conditions.value[0]!.value).toEqual(["1000", ""]);
    expect(input.inputAttrs.value).toEqual({ type: "text" });
  });

  it("a number box takes cents of an integer", () => {
    const attrs = (over: Partial<ColumnDef>) =>
      createFilterInput({
        column: () => mockColumn("x", { valueKind: "integer", minor: true, ...over }),
        condition: () => ({ type: "eq", value: [] }),
        filterType: () => "number",
        onChange: () => {},
        t: env.texts.t,
      }).inputAttrs.value;
    expect(attrs({ minorDigits: 2 })).toEqual({ type: "number", step: "any" });
    expect(attrs({ minorDigits: 0 })).toEqual({ type: "number", step: "1" });
  });
});

describe("rows the app has already", () => {
  it("show, and are searched, in the main unit", async () => {
    const columns = [
      mockColumn("total", { type: "number", minor: true, minorDigits: 2, currencyCode: "EUR" }),
    ];
    const table = createStaticTableCore(
      { rows: [{ total: 1999 }, { total: 250 }], columns, searchPaths: ["total"] },
      env,
    );
    const { state } = table;
    stops.push(table.start());
    await flushPromises();
    state.searchTerm.value = "19.9";
    state.query();
    await flushPromises();
    expect(state.results.value).toEqual([{ total: 1999 }]);
    expect(state.cellText({ total: 1999 }, columns[0]!)).toBe("€19.99");
  });
});

// WHY: "Expected minimum 10, got 5" next to an input that shows 0.05.
it("the errors of a refused action say the numbers its form shows", () => {
  const errors = [
    { path: "total", message: "MIN", code: "MIN", params: { min: 10, actual: 5 } },
    { path: "currency", message: "Not today" },
  ];
  const refused = Object.assign(new Error("Refused"), { errors });
  const type = AmountRow as unknown as TAtscriptAnnotatedType;
  const data = { currency: "EUR", total: 5 };
  expect(actionRefusal(refused, { type, data, locale: "en-US" })).toEqual({
    total: "Expected minimum €0.10, got €0.05",
    currency: "Not today",
  });
  expect(actionRefusal(new Error("Refused"), { type, data })).toEqual({ __form: "Refused" });
  // `Retry-After`, as the client of Atscript DB hands it on, also for an answer without words.
  for (const message of ["Busy", undefined]) {
    const later = { errors: [{ path: "", message, params: { retryAfter: 5 } }] };
    for (const of of [{ type, data }, undefined]) {
      const said = actionRefusal(Object.assign(new Error("Busy"), later), of);
      expect(said).toEqual({ __form: "Busy" });
    }
  }
});

it("a refused action names the labels of a unique key", () => {
  const fields = ["currency", "total"];
  const message = 'The combination of "currency", "total" must be unique';
  const errors = fields.map((path) => ({ path, message, code: "UNIQUE", params: { fields } }));
  const refused = Object.assign(new Error("Refused"), { errors });
  const type = AmountRow as unknown as TAtscriptAnnotatedType;
  const said = "A record with this Currency and Total already exists";
  expect(actionRefusal(refused, { type, data: {} })).toEqual({ currency: said, total: said });
});
