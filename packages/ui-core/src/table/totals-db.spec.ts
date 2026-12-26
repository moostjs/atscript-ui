import { serializeMetaType } from "@atscript/db/meta";
import { createAdapter } from "@atscript/db-sqlite";
import { syncSchema } from "@atscript/db/sync";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, type TableDef } from "@atscript/ui";
import {
  groupFilter,
  loadTotals,
  mergeFilters,
  totalKey,
  type GroupingField,
  type GroupingTotal,
  type GroupStep,
  type TotalsGroup,
  type TotalsInput,
} from "@atscript/ui-table";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { parseUrl } from "@uniqu/url";
import { buildUrl } from "@uniqu/url/builder";
import { beforeAll, describe, expect, it } from "vitest";
import { SaleRow } from "../__tests__/fixtures/sales.as";

// The queries of a table with totals, sent as an address and answered by a real database; what they
// should give is calculated from the rows.

type Row = Record<string, any>;

const tz = "Europe/Berlin";
const clock = { timeZone: tz, weekStart: 1 };
const at = (iso: string) => Date.parse(iso);

function makeRows(): Row[] {
  const countries = ["DE", "FR", "", undefined, "NL"];
  const cities = ["Bonn", undefined, "Ulm"];
  // Around both changes of the clock, and on both sides of midnight in Berlin.
  const times = [
    at("2026-03-31T21:59:59Z"),
    at("2026-03-31T22:00:00Z"),
    at("2026-02-28T23:00:00Z"),
    at("2026-02-28T22:59:59Z"),
    at("2026-10-25T00:30:00Z"),
    at("2026-10-25T01:30:00Z"),
    at("2026-10-31T23:00:00Z"),
    at("2026-10-31T22:59:59Z"),
    at("2025-12-31T23:00:00Z"),
    undefined,
    1000, // the first day of 1970 has no period
  ];
  return Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    country: countries[i % 5],
    channel: i % 3 === 0 ? "shop" : "web",
    isPaid: i % 4 < 2,
    customerId: (i * 7) % 13,
    soldAt: times[i % 11],
    rate: ["9.50", "10", "0.1"][i % 3],
    address: { city: cities[i % 3] },
    branch: ["Berlin", "berlin", "BERLIN", "Jena"][i % 4],
    currency: ["EUR", "USD", "EUR", "JPY"][i % 4],
    revenue: ((i * 37) % 500) / 4 + "",
    fee: i % 6 === 0 ? undefined : i * 3,
    unit: i % 2 ? "kg" : "pcs",
    weight: i % 9,
    score: (i * 11) % 17,
  }));
}

const rows = makeRows();
const sent: AggregateQuery[] = [];
let def: TableDef;
let run: (query: AggregateQuery) => Promise<Row[]>;
let find: (filter: FilterExpr) => Promise<Row[]>;

beforeAll(async () => {
  const space = createAdapter(":memory:");
  await syncSchema(space, [SaleRow], { force: true });
  const table = space.getTable(SaleRow);
  await table.insertMany(rows as never);
  const type = SaleRow as unknown as TAtscriptAnnotatedType;
  const served = serializeMetaType(type);
  const flags = { sortable: true, filterable: true };
  const paths = [...Object.keys(rows[0]!).filter((p) => p !== "address"), "address.city"];
  def = createTableDef({
    type: served,
    fields: Object.fromEntries(paths.map((p) => [p, flags])),
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [] },
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
  });
  run = (query) => {
    sent.push(query);
    const { filter, controls } = parseUrl(buildUrl(query as never));
    return table.aggregate({ filter, controls: { $groupBy: [], ...controls } } as never) as never;
  };
  find = (filter) => {
    const { filter: parsed } = parseUrl(buildUrl({ filter }));
    return table.findMany({ filter: parsed, controls: {} } as never) as never;
  };
});

const load = async (input: Partial<TotalsInput>) => {
  sent.length = 0;
  return loadTotals(def, { scope: {}, totals: [], clock, ...input }, run);
};

const COUNT: GroupingTotal = { fn: "count", field: "*" };
const one = (group: TotalsGroup, total: GroupingTotal) => group.totals[totalKey(total)]![0]!.value;

/** The total of `list` as the database should have it. */
function calculate(list: Row[], { fn, field }: GroupingTotal): number | null {
  if (field === "*") return list.length;
  const values = list.map((r) => r[field]).filter((v) => v !== undefined && v !== null);
  if (fn === "countDistinct") return new Set(values).size;
  if (fn === "count") return values.length;
  if (values.length === 0) return null;
  const numbers = values.map(Number);
  const sum = numbers.reduce((a, b) => a + b, 0);
  if (fn === "sum") return sum;
  if (fn === "avg") return sum / numbers.length;
  return fn === "min" ? Math.min(...numbers) : Math.max(...numbers);
}

/** Compares every total of a group with its rows, in each currency or unit. */
function expectTotals(group: TotalsGroup, list: Row[], totals: GroupingTotal[], ref?: string) {
  for (const total of totals) {
    const entries = group.totals[totalKey(total)]!;
    const seen = ref ? [...new Set(list.map((r) => r[ref] as string))].toSorted() : [undefined];
    const expected = seen
      .map((code) => calculate(ref ? list.filter((r) => r[ref] === code) : list, total))
      .map((value, i) => ({ value, code: seen[i] }));
    expect(entries.map((e) => (ref ? e.refs![ref] : undefined))).toEqual(
      expected.map((e) => e.code),
    );
    for (const [i, { value }] of expected.entries()) {
      if (value === null) expect(entries[i]!.value).toBeNull();
      else expect(Number(entries[i]!.value)).toBeCloseTo(value, 8);
    }
  }
}

/** Every group of a level: found by its filter, each row is in exactly one, and the count is right. */
async function expectLevel(by: GroupingField, parent: GroupStep[] = []) {
  const { groups } = await load({ by, parent, totals: [COUNT] });
  const above = groupFilter(parent, clock);
  const all = above ? await find(above) : rows;
  const ids = new Set<number>();
  let count = 0;
  for (const group of groups) {
    const found = await find(groupFilter(group.path, clock)!);
    expect(found.length).toBe(one(group, COUNT));
    for (const row of found) ids.add(row.id);
    count += found.length;
  }
  expect(ids).toEqual(new Set(all.map((r) => r.id)));
  expect(count).toBe(all.length);
  return groups;
}

describe("a table with totals on a real database", () => {
  it("averages and different values are right on every level and in the line over all rows", async () => {
    const totals: GroupingTotal[] = [
      { fn: "avg", field: "score" },
      { fn: "countDistinct", field: "customerId" },
      { fn: "sum", field: "score" },
      COUNT,
    ];
    const line = await load({ totals });
    expectTotals(line.groups[0]!, rows, totals);
    expect(sent).toHaveLength(1);

    const { groups } = await load({ totals, by: { field: "country" } });
    expect(groups.map((g) => g.path[0]!.value)).toEqual([null, "", "DE", "FR", "NL"]);
    for (const group of groups) {
      const inGroup = rows.filter((r) => (r.country ?? null) === group.path[0]!.value);
      expectTotals(group, inGroup, totals);
      const below = await load({ totals, by: { field: "channel" }, parent: group.path });
      for (const child of below.groups) {
        expect(child.path).toEqual([
          group.path[0],
          { field: "channel", value: child.path[1]!.value },
        ]);
        const inChild = inGroup.filter((r) => r.channel === child.path[1]!.value);
        expectTotals(child, inChild, totals);
      }
    }
  });

  it("no rows: a count of 0, no other total and no groups", async () => {
    const scope = { filter: { id: 0 } };
    const totals: GroupingTotal[] = [COUNT, { fn: "sum", field: "revenue" }];
    expect(await load({ scope, totals })).toEqual({
      more: false,
      settled: [],
      groups: [{ path: [], totals: { "count(*)": [{ value: 0 }], "sum(revenue)": [] } }],
    });
    expect((await load({ scope, totals, by: { field: "country" } })).groups).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it("a page has whole groups with a line per currency and per unit", async () => {
    const inCurrency: GroupingTotal[] = [
      { fn: "sum", field: "revenue" },
      { fn: "avg", field: "fee" },
      { fn: "count", field: "fee" },
      { fn: "countDistinct", field: "revenue" },
    ];
    const inUnit: GroupingTotal[] = [{ fn: "sum", field: "weight" }];
    const plain: GroupingTotal[] = [COUNT, { fn: "countDistinct", field: "customerId" }];
    const totals = [...inCurrency, ...inUnit, ...plain];
    const seen: unknown[] = [];
    for (let skip = 0; ; skip += 2) {
      const page = await load({ totals, by: { field: "country" }, limit: 2, skip });
      expect(sent).toHaveLength(3);
      for (const group of page.groups) {
        seen.push(group.path[0]!.value);
        const list = rows.filter((r) => (r.country ?? null) === group.path[0]!.value);
        expectTotals(group, list, inCurrency, "currency");
        expectTotals(group, list, inUnit, "unit");
        expectTotals(group, list, plain);
      }
      if (!page.more) break;
    }
    expect(seen).toEqual([null, "", "DE", "FR", "NL"]);
    const line = await load({ totals });
    expectTotals(line.groups[0]!, rows, inCurrency, "currency");
    expectTotals(line.groups[0]!, rows, plain);
    expect(line.settled).toEqual([]);
  });

  it("one currency left: one query, sorted by the amount, and pages that do not overlap", async () => {
    const revenue: GroupingTotal = { fn: "sum", field: "revenue" };
    const sort = { total: revenue, direction: "desc" as const };
    const byAmount = async (input: Partial<TotalsInput>, list: Row[]) => {
      const { groups } = await load({
        totals: [revenue],
        by: { field: "channel" },
        sort,
        ...input,
      });
      expect(sent).toHaveLength(1);
      for (const group of groups) {
        const inGroup = list.filter((r) => r.channel === group.path.at(-1)!.value);
        expectTotals(group, inGroup, [revenue], "currency");
      }
      const amounts = groups.map((g) => Number(one(g, revenue)));
      expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
    };
    const euros = rows.filter((r) => r.currency === "EUR");
    await byAmount({ scope: { filter: { currency: "EUR" } } }, euros);
    await byAmount({ parent: [{ field: "currency", value: "EUR" }] }, euros);

    // The filter does not name the currency, the line over all rows shows it.
    const scope = { filter: { currency: { $regex: "/eur/i" } } };
    const { settled } = await load({ scope, totals: [revenue] });
    expect(settled).toEqual(["currency"]);
    await byAmount({ scope, settled }, euros);

    // What was one currency is not any more: loaded again, by the group.
    const late = await load({ totals: [revenue], by: { field: "channel" }, sort, settled });
    expect(late.groups.map((g) => g.path[0]!.value)).toEqual(["shop", "web"]);
    expectTotals(
      late.groups[1]!,
      rows.filter((r) => r.channel === "web"),
      [revenue],
      "currency",
    );
  });

  it("grouped by the currency itself: one query", async () => {
    const totals: GroupingTotal[] = [{ fn: "sum", field: "revenue" }, COUNT];
    const { groups } = await load({ totals, by: { field: "currency" } });
    expect(sent).toHaveLength(1);
    expect(groups.map((g) => g.path[0]!.value)).toEqual(["EUR", "JPY", "USD"]);
    for (const group of groups) {
      const list = rows.filter((r) => r.currency === group.path[0]!.value);
      expectTotals(group, list, [totals[0]!], "currency");
      expect(one(group, COUNT)).toBe(list.length);
    }
  });

  it("groups with the same total are on one page only", async () => {
    const sort = { total: COUNT, direction: "asc" as const };
    const input = { totals: [COUNT], by: { field: "customerId" }, sort, limit: 5 };
    const pages = [
      await load(input),
      await load({ ...input, skip: 5 }),
      await load({ ...input, skip: 10 }),
    ];
    const values = pages.flatMap((p) => p.groups.map((g) => g.path[0]!.value));
    expect(values).toHaveLength(13);
    expect(new Set(values).size).toBe(13);
    expect(pages.map((p) => p.more)).toEqual([true, true, false]);
  });

  it.each<GroupingField>([
    { field: "country" },
    { field: "isPaid" },
    { field: "rate" },
    { field: "customerId" },
    { field: "address.city" },
    { field: "soldAt", period: "hour" },
    { field: "soldAt", period: "day" },
    { field: "soldAt", period: "week" },
    { field: "soldAt", period: "month" },
    { field: "soldAt", period: "quarter" },
    { field: "soldAt", period: "year" },
  ])("the rows of every group are found by its filter: %o", async (by) => {
    const groups = await expectLevel(by);
    await expectLevel({ field: "channel" }, groups[0]!.path);
    await expectLevel(by, [{ field: "channel", value: "web" }]);
  });

  it("a month in Berlin begins at midnight there, before and after a change of the clock", async () => {
    const months = await expectLevel({ field: "soldAt", period: "month" });
    expect(months.map((g) => g.path[0]!.value)).toEqual([
      null,
      "2026-01-01",
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
      "2026-10-01",
      "2026-11-01",
    ]);
    expect(groupFilter(months[5]!.path, clock)).toEqual({
      soldAt: { $gte: at("2026-10-01T00:00:00+02:00"), $lt: at("2026-11-01T00:00:00+01:00") },
    });
    // The amounts of exactly these months.
    const totals: GroupingTotal[] = [{ fn: "sum", field: "revenue" }];
    const { groups } = await load({ totals, by: { field: "soldAt", period: "month" }, limit: 4 });
    for (const group of groups) {
      const list = await find(groupFilter(group.path, clock)!);
      expectTotals(group, list, totals, "currency");
    }
  });

  // WHY: Chrome on a computer in India says `Asia/Calcutta`; the list of zones has `Asia/Kolkata`.
  it("a time zone may have its old name, as browsers report it", async () => {
    const by = { field: "soldAt", period: "month" as const };
    const [old, today] = [{ timeZone: "Asia/Calcutta" }, { timeZone: "Asia/Kolkata" }];
    const { groups } = await load({ by, totals: [COUNT], clock: old });
    expect(sent[0]!.controls.$select).toContainEqual(
      expect.objectContaining({ $tz: "Asia/Calcutta" }),
    );
    expect(groups).toEqual((await load({ by, totals: [COUNT], clock: today })).groups);
    let count = 0;
    for (const group of groups) {
      const filter = groupFilter(group.path, old)!;
      expect(filter).toEqual(groupFilter(group.path, today));
      expect((await find(filter)).length).toBe(one(group, COUNT));
      count += one(group, COUNT) as number;
    }
    expect(count).toBe(rows.length);
  });

  // WHY: the database puts them into one group and names it differently in every answer.
  it("groups that differ in case only are one, with the amounts of all their rows", async () => {
    const totals: GroupingTotal[] = [{ fn: "sum", field: "revenue" }, COUNT];
    const { groups } = await load({ totals, by: { field: "branch" } });
    expect(groups.map((g) => String(g.path[0]!.value).toLowerCase())).toEqual(["berlin", "jena"]);
    for (const group of groups) {
      const name = String(group.path[0]!.value).toLowerCase();
      const list = rows.filter((r) => r.branch.toLowerCase() === name);
      expectTotals(group, list, [totals[0]!], "currency");
      expect(one(group, COUNT)).toBe(list.length);
    }
    await expectLevel({ field: "branch" });
  });

  it("a year and its months, within the filter of the table", async () => {
    const scope = { filter: { score: { $gt: 5 } } };
    const year = { field: "soldAt", period: "year" as const, value: "2026-01-01" };
    const by = { field: "soldAt", period: "month" as const };
    const { groups } = await load({ scope, totals: [COUNT], by, parent: [year] });
    expect(groups.length).toBeGreaterThan(3);
    for (const group of groups) {
      const found = await find(mergeFilters(scope.filter, groupFilter(group.path, clock))!);
      expect(found.length).toBe(one(group, COUNT));
    }
  });
});
