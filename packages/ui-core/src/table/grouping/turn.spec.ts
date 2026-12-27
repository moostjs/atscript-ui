import type { GroupingTotal, TableGroupingInput } from "@atscript/ui-table";
import { beforeAll, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Row,
  type Sales,
} from "../../__tests__/sales-helpers";
import {
  createTableGroups,
  type GroupRow,
  type TableGroups,
  type TableGroupsOrSingleRow,
} from "./groups";
import type { SingleRowsOptions } from "./single-rows";

// Another direction alone turns the groups round on the page. That is only right where the server
// would give the same: each case is compared with a table that asks a real database for it.

const COUNT = { fn: "count" as const, field: "*" };
const SCORE = { fn: "sum" as const, field: "score" };
const FEE = { fn: "sum" as const, field: "fee" };
const REVENUE = { fn: "sum" as const, field: "revenue" };

/** Few enough that every kind of tie and gap comes up, and each group of its own number too. */
const base = saleRows()[0]!;
const MONTHS = [1, 2, 3].map((month) => Date.UTC(2026, month, 15));
const rows: Row[] = Array.from({ length: 90 }, (_, i) => ({
  ...base,
  id: i + 1,
  country: ["DE", "FR", "NL", undefined, ""][i % 5],
  channel: ["web", "shop"][i % 2],
  currency: i % 3 ? "EUR" : "USD",
  branch: ["Jena", "Ulm", "Bonn"][i % 3],
  customerId: i % 7,
  soldAt: i % 5 ? MONTHS[i % 3] : undefined,
  score: 2 ** (i % 5) + (i % 3),
  revenue: String((i * i) / 4),
  // None at all for a customer, and the same for two.
  fee: i % 7 === 3 ? undefined : i % 7 < 2 ? 5 : i % 7,
}));

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});

type Sort = { total?: GroupingTotal; direction: "asc" | "desc" };

/** A table with all groups open. */
async function open(
  grouping: TableGroupingInput,
  sort: Sort,
  filters = {},
  pageSize = 50,
  of = sales,
  singleRows: SingleRowsOptions | null = null,
) {
  const table = await startSales(of, { grouping: { ...grouping, sort } });
  table.state.filters.value = filters;
  table.pages.mockImplementation((async (query: any, page: number, size: number) => {
    const found = await of.find(query.filter ?? {});
    return { data: found.slice(0, size), count: found.length, page, itemsPerPage: size, pages: 1 };
  }) as never);
  const groups = createTableGroups(table.state, () => ({ pageSize, singleRows }));
  const stop = groups.start();
  await table.load();
  await settle();
  await groups.openAll();
  await settle();
  return { ...table, groups, stop };
}
const seen = (groups: TableGroups<TableGroupsOrSingleRow>) =>
  groups.rows.value.map((row) => [
    row.level,
    row.kind,
    row.kind === "group" && row.text,
    row.kind === "group" && row.open,
    row.kind === "group" && row.outdated,
    row.kind === "group" && row.cells.map(({ lines }) => lines.map(({ text }) => text)),
  ]);

const EUR = { currency: [{ type: "eq" as const, value: ["EUR"] }] };
/** With how many requests each turn asks the server. */
const CASES: [string, TableGroupingInput, GroupingTotal | undefined, object, number][] = [
  ["groups with a value", { by: ["channel", "customerId"], totals: [COUNT] }, undefined, {}, 0],
  [
    "amounts in several currencies",
    { by: ["channel", "customerId"], totals: [REVENUE] },
    undefined,
    {},
    0,
  ],
  [
    "an empty group and one of an empty text",
    { by: ["channel", "country"], totals: [COUNT] },
    undefined,
    {},
    2,
  ],
  [
    "periods, and the rows without one",
    { by: ["channel", { field: "soldAt", period: "month" }], totals: [COUNT] },
    undefined,
    {},
    2,
  ],
  [
    "periods alone",
    { by: ["channel", { field: "soldAt", period: "month" }], totals: [COUNT] },
    undefined,
    { soldAt: [{ type: "gt", value: ["2026-01-01"] }] },
    0,
  ],
  [
    "totals, equal ones too",
    { by: ["channel", "customerId"], totals: [COUNT, SCORE] },
    COUNT,
    {},
    3,
  ],
  [
    "amounts in one currency",
    { by: ["currency", "customerId"], totals: [REVENUE] },
    REVENUE,
    {},
    1,
  ],
  [
    "amounts with a filter for one",
    { by: ["channel", "customerId"], totals: [REVENUE] },
    REVENUE,
    EUR,
    0,
  ],
  ["totals without a value", { by: ["channel", "customerId"], totals: [FEE] }, FEE, EUR, 2],
];

describe("another direction of the sort", () => {
  it.each(CASES)("%s: the same as from the server", async (_, grouping, total, filters, asked) => {
    for (const [from, to] of [
      ["asc", "desc"],
      ["desc", "asc"],
    ] as const) {
      const turned = await open(grouping, { total, direction: from }, filters);
      const loaded = await open(grouping, { total, direction: to }, filters);
      turned.sent.length = 0;
      turned.groups.sortBy(total ?? "group", to);
      await nextTick();
      if (asked === 0) expect(seen(turned.groups)).toEqual(seen(loaded.groups));
      await settle();
      expect(seen(turned.groups)).toEqual(seen(loaded.groups));
      expect(turned.groups.rows.value.length).toBeGreaterThan(7);
      expect([from, turned.sent.length]).toEqual([from, asked]);
      turned.stop();
      loaded.stop();
    }
  });

  it("the same as from the server for many small sets of rows", async () => {
    let state = 1;
    const below = (n: number) => (state = (state * 48271) % 2147483647) % n;
    const some = Array.from({ length: 400 }, (_, id) => ({
      ...base,
      id: id + 1,
      // Which set it is in.
      customerId: id % 50,
      country: ["DE", "FR", "NL", "BE", "LU", undefined, ""][below(id % 3 ? 5 : 7)],
      currency: "EUR",
      soldAt: MONTHS[below(3)],
      score: below(9),
      revenue: String(below(60) / 4),
      fee: below(4) ? below(500) : undefined,
    }));
    const own = await openSales(some);
    const outcomes = new Set<string>();
    for (let set = 0; set < 50; set++) {
      const total = [undefined, COUNT, SCORE, REVENUE, FEE][set % 5];
      const totals = [total ?? COUNT];
      const grouping = { by: ["currency", "country"], totals };
      const filters = { customerId: [{ type: "eq" as const, value: [String(set)] }] };
      const turned = await open(grouping, { total, direction: "asc" }, filters, 50, own);
      const loaded = await open(grouping, { total, direction: "desc" }, filters, 50, own);
      turned.sent.length = 0;
      turned.groups.sortBy(total ?? "group", "desc");
      await settle();
      expect([set, seen(turned.groups)]).toEqual([set, seen(loaded.groups)]);
      outcomes.add(`${set % 5} ${turned.sent.length > 0 ? "asked" : "turned"}`);
      turned.stop();
      loaded.stop();
    }
    // Both ways with each total, but a count: that of so few rows always stands twice.
    expect(outcomes.size).toBe(9);
  });

  it("a group with more groups than are loaded asks for its own, the others do not", async () => {
    const by = ["channel", "customerId"];
    // All in the shop, three in the web.
    const some = { customerId: [{ type: "lt" as const, value: ["7"] }] };
    const own = await openSales(rows.filter((r) => r.channel === "shop" || r.customerId < 3));
    for (const [from, to] of [
      ["asc", "desc"],
      ["desc", "asc"],
    ] as const) {
      const turned = await open({ by, totals: [COUNT] }, { direction: from }, some, 4, own);
      const loaded = await open({ by, totals: [COUNT] }, { direction: to }, some, 4, own);
      expect(loaded.groups.rows.value.filter((row) => row.kind === "more")).toHaveLength(1);
      turned.sent.length = 0;
      turned.groups.sortBy("group", to);
      await settle();
      expect(seen(turned.groups)).toEqual(seen(loaded.groups));
      expect(turned.sent).toHaveLength(1);
      expect(JSON.stringify(turned.sent[0]!.query.filter)).toContain("shop");
    }
  });

  it("closed groups are turned too, and what is open stays open", async () => {
    const grouping = { by: ["channel", "customerId"], totals: [SCORE] };
    const { groups, sent, pages } = await open(grouping, { direction: "asc" }, {}, 50, sales, {});
    const groupAt = (text: string) =>
      groups.rows.value.find((row) => row.kind === "group" && row.text === text) as GroupRow;
    // The single rows below one group.
    groups.toggle(groups.rows.value.find((row) => row.level === 1)!);
    await settle();
    const [, single] = groups.rows.value.filter((row) => row.kind === "row");
    const before = groups.rows.value.filter((row) => row.kind === "row" || row.kind === "rows");
    expect(before.length).toBeGreaterThan(2);
    groups.toggle(groupAt("web"));
    const closed = groups.rows.value.length;
    sent.length = 0;
    pages.mockClear();

    const rowsBefore = new Set(groups.rows.value);
    groups.sortBy("group", "desc");
    // A view that reads them at once, as one of React does, sees no old numbers.
    expect([groups.loading.value, groups.rows.value.every((row) => rowsBefore.has(row))]).toEqual([
      false,
      true,
    ]);
    await nextTick();
    expect(groups.rows.value.every((row) => rowsBefore.has(row))).toBe(true);
    const top = groups.rows.value.filter((row) => row.level === 0);
    expect(top.map((row) => row.kind === "group" && row.text)).toEqual(["web", "shop"]);
    expect(groups.rows.value).toHaveLength(closed);
    const now = groups.rows.value.filter((row) => row.kind === "row" || row.kind === "rows");
    expect(now).toEqual(before);
    expect(now).toContainEqual(single);
    groups.toggle(groupAt("web"));
    await settle();
    expect(groups.rows.value.map((row) => row.kind === "group" && row.outdated)).not.toContain(
      true,
    );
    expect([sent.length, pages.mock.calls.length]).toEqual([0, 0]);

    // Not after a refresh: then the numbers are asked for, in the new order.
    groups.toggle(groupAt("web"));
    await groups.refresh();
    await settle();
    sent.length = 0;
    groups.sortBy("group", "asc");
    groups.toggle(groupAt("web"));
    await settle();
    expect(sent).toHaveLength(1);
  });
});
