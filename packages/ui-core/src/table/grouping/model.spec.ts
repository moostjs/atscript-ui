import type { ColumnDef, TableDef } from "@atscript/ui";
import type { TableGroupingInput } from "@atscript/ui-table";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import { openSales, saleRows, settle, startSales, type Sales } from "../../__tests__/sales-helpers";
import { startStaticCore } from "../../__tests__/table-helpers";
import { createTableGroups } from "./groups";
import { createTableTotals } from "./totals";

let sales: Sales;
let warn: ReturnType<typeof vi.spyOn>;
beforeAll(async () => {
  sales = await openSales(saleRows());
});
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const warnings = () => warn.mock.calls.map(([text]: unknown[]) => String(text));
const withColumns = (change: (column: ColumnDef) => ColumnDef | null): TableDef => ({
  ...sales.def,
  columns: sales.def.columns.flatMap((column) => change(column) ?? []),
});

describe("the model `grouping`", () => {
  it("reads the app's short form in full; the app's ref keeps it until something changes", async () => {
    const model = ref<TableGroupingInput>({ by: ["soldAt", "country"] });
    const { state, load } = await startSales(sales, { model });
    expect(state.grouping.value).toBeNull();
    await load();
    expect(state.grouping.value!.by).toEqual([
      { field: "soldAt", period: "month" },
      { field: "country" },
    ]);
    expect(state.grouping.value!.totals).toContainEqual({ fn: "count", field: "*" });
    expect(model.value).toEqual({ by: ["soldAt", "country"] });

    const before = state.grouping.value;
    model.value = { by: ["soldAt", "country"] };
    expect(state.grouping.value).toBe(before);
    state.grouping.value = { ...before! };
    expect(model.value).toEqual({ by: ["soldAt", "country"] });
    state.grouping.value = { ...before!, by: [{ field: "channel" }] };
    expect(model.value).toEqual({ by: [{ field: "channel" }], totals: before!.totals });
    // Edited in place, too.
    (model.value.by as unknown[]).push("country");
    expect(state.grouping.value!.by).toHaveLength(2);
  });

  it("offers the marked columns", async () => {
    const { state, load } = await startSales(sales);
    expect(state.dimensions.value).toEqual([]);
    await load();
    expect(state.dimensions.value.map((c) => c.path)).toContain("country");
    expect(state.dimensions.value.map((c) => c.path)).not.toContain("score");
    expect(state.measures.value.map((c) => c.path)).toContain("score");
  });

  it("reports once what this user or the database does not have, and leaves it out", async () => {
    const onFieldsDropped = vi.fn();
    const model = shallowRef<TableGroupingInput>({
      by: ["secret", "country"],
      totals: [{ fn: "sum", field: "score" }],
    });
    const { state, load } = await startSales(sales, { model, query: { onFieldsDropped } });
    await load();
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
    expect(onFieldsDropped).toHaveBeenCalledTimes(1);
    expect(onFieldsDropped.mock.calls[0]![0]).toMatchObject({
      source: "model",
      fields: ["secret"],
      grouping: { by: [{ field: "secret" }] },
    });
    model.value = { by: ["country", "gone"], totals: [] };
    await nextTick();
    expect(onFieldsDropped).toHaveBeenCalledTimes(2);
  });

  it("without a grouping nothing of it runs or loads", async () => {
    const { state, load, internals, sent } = await startSales(sales, { grouping: null });
    expect(internals.prepare()).toBeUndefined();
    await load();
    state.query();
    await settle();
    expect([state.grouping.value, state.dimensions.value, state.measures.value]).toEqual([
      null,
      [],
      [],
    ]);
    expect(state.preset.availableAspects).not.toContain("grouping");
    expect(sent).toEqual([]);
    expect(warnings()).toEqual([]);
  });

  it("a part in a table without a grouping says once what is missing", async () => {
    const { state, load } = await startSales(sales, { grouping: null });
    await load();
    const totals = createTableTotals(state);
    totals.start();
    createTableGroups(state).start();
    expect([totals.loading.value, totals.rows.value]).toEqual([false, []]);
    expect(warnings()).toEqual([expect.stringContaining("need a table with a `grouping`")]);
  });

  it("a grouping that comes later loads its code then", async () => {
    const { state, load, model } = await startSales(sales, { grouping: null });
    await load();
    model.value = { by: ["country"] };
    await settle();
    expect(state.grouping.value!.by).toEqual([{ field: "country" }]);
    model.value = null;
    expect(state.grouping.value).toBeNull();
  });

  it("a table without a server has none and says so once", async () => {
    const queryFn = vi.fn(async () => ({
      data: [],
      count: 0,
      page: 1,
      itemsPerPage: 25,
      pages: 0,
    }));
    const { state, load, sent } = await startSales(sales, {
      grouping: { by: ["country"] },
      query: { fn: queryFn, queryRows: true },
    });
    createTableGroups(state).start();
    await load();
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect([state.grouping.value, state.grouped.waiting.value]).toEqual([null, false]);
    expect(sent).toEqual([]);
    expect(warnings()).toEqual([expect.stringContaining("needs a table over an endpoint")]);

    const local = startStaticCore({
      rows: [{ a: 1 }],
      columns: [],
      model: { grouping: shallowRef({}) },
    });
    expect(local.grouping.value).toBeNull();
    expect(warnings()).toHaveLength(2);
  });

  it("without any marks nothing is offered or asked, and the reason is told once", async () => {
    const def = withColumns((column) => ({ ...column, dimension: false, measure: false }));
    const { state, load, sent } = await startSales(sales, { def });
    const groups = createTableGroups(state);
    groups.start();
    expect(groups.hasNothing.value).toBe(false);
    await load();
    expect(groups.hasNothing.value).toBe(true);
    expect(state.grouping.value).toEqual({ by: [], totals: [] });
    expect([state.dimensions.value, state.measures.value, sent]).toEqual([[], [], []]);
    expect([groups.loading.value, groups.isEmpty.value, groups.rows.value]).toEqual([
      false,
      false,
      [],
    ]);
    state.grouping.value = { by: [{ field: "country" }], totals: [] };
    await settle();
    expect(warnings().filter((w: string) => w.includes("no field to group by"))).toHaveLength(1);
  });

  it("tells which measure is not offered, as nothing says what its numbers are", async () => {
    const def = withColumns((column) => (column.path === "unit" ? null : column));
    const { state, load } = await startSales(sales, { def });
    await load();
    expect(state.measures.value.map((c) => c.path)).not.toContain("weight");
    expect(warnings()).toEqual([expect.stringMatching(/"weight" is not offered.*"unit"/)]);
  });

  it("a moment without periods is no level, and the console says why where the page names it", async () => {
    const def = {
      ...withColumns((column) =>
        column.path === "country" ? { ...column, valueKind: "isoDate" } : column,
      ),
      totals: { ...sales.def.totals!, periods: [] },
    };
    const quiet = await startSales(sales, { def, grouping: { by: ["channel"] } });
    await quiet.load();
    expect(quiet.state.dimensions.value.map((c) => c.path)).not.toContain("country");
    expect(quiet.state.dimensions.value.map((c) => c.path)).not.toContain("soldAt");
    expect(warnings()).toEqual([]);

    const model = shallowRef<TableGroupingInput>({ by: ["country", "soldAt", "channel"] });
    const { state, load } = await startSales(sales, { def, model });
    await load();
    expect(state.grouping.value!.by).toEqual([{ field: "channel" }]);
    model.value = { by: ["country"] };
    await settle();
    const why = warnings().filter((w: string) => w.includes("is not grouped by"));
    expect(why).toEqual([
      expect.stringMatching(/^\[atscript-ui\] .*"country".*only a `number\.timestamp` has periods/),
      expect.stringMatching(/^\[atscript-ui\] .*"soldAt".*`\/meta` lists no `bucketUnits`/),
    ]);
  });
});
