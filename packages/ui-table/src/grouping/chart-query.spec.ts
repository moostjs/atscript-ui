import type { PeriodUnit } from "@atscript/ui";
import { bucketLabel, type AggregateQuery, type FilterExpr } from "@uniqu/core";
import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import { loadLastGroups, loadPeriods, loadRefs, loadTopGroups } from "./chart-query";

// Against a real database: `chart.spec.ts` in `ui-core`.

const COUNT = { fn: "count" as const, field: "*" };
const at = (iso: string) => Date.parse(`${iso}T12:00Z`);
const source = {
  flatMap: new Map(),
  columns: [mockColumn("city"), mockColumn("soldAt"), mockColumn("currency")],
};

describe("the largest groups and the rest", () => {
  /** Groups `names`, as many as asked for. */
  async function load(names: (string | null)[], limit: number, max?: number) {
    const sent: AggregateQuery[] = [];
    const page = await loadTopGroups(
      source,
      {
        scope: { filter: { paid: true }, search: "tea" },
        by: { field: "city" },
        totals: [COUNT],
        sort: { total: COUNT, direction: "desc" },
        limit,
        max,
      },
      async (query) => {
        sent.push(query);
        if (sent.length === 2) return [{ count_rows: 99 }];
        return names.slice(0, query.controls.$limit).map((city) => ({ city, count_rows: 1 }));
      },
    );
    return { sent, page, shown: page.groups.map((group) => group.path[0]!.value) };
  }
  const letters = (count: number) => Array.from({ length: count }, (_, i) => `c${i}`);

  it("one more than the limit is shown itself, no rest of one", async () => {
    const { sent, page, shown } = await load(letters(4), 3);
    expect([sent.length, shown.length, page.rest]).toEqual([1, 4, undefined]);
  });

  it("no more than `max`: then a rest of one stays a rest", async () => {
    const counts = async (names: number, limit: number) => {
      const { shown, page } = await load(letters(names), limit, 4);
      return [shown.length, page.rest !== undefined];
    };
    expect(await counts(4, 4)).toEqual([4, false]);
    expect(await counts(5, 4)).toEqual([4, true]);
    expect(await counts(4, 3)).toEqual([4, false]);
    expect(await counts(5, 3)).toEqual([3, true]);
  });

  it("the rest names the shown ones and says apart what is with the empty one", async () => {
    const without = await load(letters(5), 3);
    expect(without.shown).toEqual(["c0", "c1", "c2"]);
    expect(without.page.rest!.totals).toEqual({ "count(*)": [{ value: 99 }] });
    const { filter, controls } = without.sent[1]!;
    expect(controls).toMatchObject({ $groupBy: [], $search: "tea" });
    expect(filter).toEqual({
      $and: [{ paid: true }, { $or: [{ city: { $nin: ["c0", "c1", "c2"] } }, { city: null }] }],
    });
    const withEmpty = await load(["a", null, ...letters(3)], 2);
    expect(withEmpty.sent[1]!.filter).toEqual({
      $and: [{ paid: true }, { city: { $ne: null } }, { city: { $nin: ["a"] } }],
    });
  });

  it("very long names: as many as an address can hold, the others in the rest", async () => {
    const { shown, page, sent } = await load(
      Array.from({ length: 101 }, (_, i) => `${i} ${"ä".repeat(100)}`),
      50,
    );
    expect(shown.length).toBeLessThan(10);
    expect(page.rest).toBeDefined();
    expect(encodeURIComponent(JSON.stringify(sent[1]!.filter)).length).toBeLessThan(5000);
  });
});

describe("the last groups", () => {
  /** Those without a value, in any order. */
  const emptyOf = (names: unknown[]) => [names.includes(""), names.includes(null), names.length];
  /** A database with the groups `names`, and what it was asked. */
  async function load(names: (string | null)[], limit: number, isNullFirst = false) {
    const sent: AggregateQuery[] = [];
    const page = await loadLastGroups(
      source,
      {
        scope: { filter: { paid: true }, search: "tea" },
        by: { field: "city" },
        totals: [COUNT],
        limit,
      },
      async (query) => {
        sent.push(query);
        const isEmpty = (name: string | null) => !name;
        const down = names.toSorted((a, b) => ((a ?? "") < (b ?? "") ? 1 : -1));
        const all = isNullFirst
          ? [...down.filter((n) => n === null), ...down.filter((n) => n !== null)]
          : down;
        const rows = sent.length === 1 ? all.slice(0, query.controls.$limit) : all.filter(isEmpty);
        return rows.map((city) => ({ city, count_rows: 1 }));
      },
    );
    return { sent, more: page.more, shown: page.groups.map((group) => group.path[0]!.value) };
  }

  it("in their order, those without a value behind them; as many as fit need one query", async () => {
    const { sent, more, shown } = await load(["b", "a", null, "c", ""], 3);
    expect([sent.length, more]).toEqual([1, false]);
    expect(shown.slice(0, 3)).toEqual(["a", "b", "c"]);
    expect(emptyOf(shown.slice(3))).toEqual([true, true, 2]);
    expect(sent[0]!.controls).toMatchObject({ $sort: { city: -1 }, $search: "tea" });
  });

  it.each([false, true])("more: the first ones are missing (null first: %s)", async (isFirst) => {
    for (const names of [
      ["a", "b", "c", "d", null],
      ["a", "b", "c", "d", "e", "f", "g", null, ""],
    ]) {
      const { more, shown } = await load(names, 3, isFirst);
      const filled = names.filter(Boolean);
      expect(more).toBe(true);
      expect(shown.slice(0, 3)).toEqual(filled.slice(-3));
      expect(emptyOf(shown.slice(3))).toEqual(emptyOf(names.filter((name) => !name)));
    }
  });

  it("only a cut one asks for the rows without a value: a date or a number has no empty text", async () => {
    const { sent } = await load(["a", "b", "c", "d", "e", "f"], 2);
    expect(sent.map((query) => query.filter)).toEqual([
      { paid: true },
      { $and: [{ paid: true }, { $or: [{ city: "" }, { city: { $exists: false } }] }] },
    ]);
    const asked: AggregateQuery[] = [];
    await loadLastGroups(
      { ...source, columns: [mockColumn("year", { valueKind: "integer" })] },
      { scope: { filter: undefined }, by: { field: "year" }, totals: [COUNT], limit: 1 },
      async (query) => {
        asked.push(query);
        return asked.length > 1 ? [] : [4, 3, 2, 1].map((year) => ({ year, count_rows: 1 }));
      },
    );
    expect(asked[1]!.filter).toEqual({ year: { $exists: false } });
  });
});

describe("the period", () => {
  /** The times of a database that answers as a real one does. */
  async function load(times: number[], from: PeriodUnit, periods: PeriodUnit[], firstLast = true) {
    const sent: AggregateQuery[] = [];
    const told: PeriodUnit[] = [];
    const page = await loadPeriods(
      { ...source, totals: { fns: ["count"], periods, firstLast } },
      {
        scope: {},
        by: { field: "soldAt", period: from },
        totals: [COUNT],
        clock: { timeZone: "UTC" },
        max: 60,
      },
      async (query) => {
        sent.push(query);
        const { $rowOrder, $select, $limit, $sort } = query.controls;
        if ($rowOrder) {
          return [{ first_soldAt: Math.min(...times), last_soldAt: Math.max(...times) }];
        }
        const [bucket] = $select as unknown as [{ $bucket: PeriodUnit; $as: string }];
        const labels = [
          ...new Set(times.map((t) => String(bucketLabel(t, bucket.$bucket, "UTC")))),
        ].toSorted();
        if (Object.values($sort!)[0] === -1) labels.reverse();
        return labels.slice(0, $limit).map((label) => ({ [bucket.$as]: label, count_rows: 1 }));
      },
      (period) => told.push(period),
    );
    return { ...page, told, asked: sent.length, sent };
  }
  const all: PeriodUnit[] = ["hour", "day", "week", "month", "quarter", "year"];
  const days = (count: number, step = 1) =>
    Array.from({ length: count }, (_, i) => at("2026-01-01") + i * step * 86_400_000);

  it("60 fit, with the gaps between them", async () => {
    const full = await load(days(60), "day", all);
    expect([full.period, full.asked, full.labels.length]).toEqual(["day", 1, 60]);
    const gaps = await load(days(5, 10), "day", all);
    expect([gaps.period, gaps.labels.length, gaps.groups.length]).toEqual(["day", 41, 5]);
  });

  it("more: the range tells the right one at once", async () => {
    const { period, asked, told, sent, labels } = await load(days(3000), "hour", all);
    expect([period, asked, told]).toEqual(["quarter", 3, ["quarter"]]);
    expect(labels).toHaveLength(33);
    expect(sent[1]).toEqual({
      filter: { soldAt: { $gte: 86_400_000, $lt: 32_503_680_000_000 } },
      controls: {
        $groupBy: [],
        $select: [
          { $fn: "first", $field: "soldAt", $as: "first_soldAt" },
          { $fn: "last", $field: "soldAt", $as: "last_soldAt" },
        ],
        $rowOrder: { soldAt: 1 },
      },
    });
  });

  it("long gaps alone: the groups tell the range", async () => {
    const { period, asked } = await load([at("2020-01-01"), at("2026-01-01")], "day", all);
    expect([period, asked]).toEqual(["quarter", 2]);
  });

  it("without first and last: longer step by step", async () => {
    const { period, sent } = await load(days(3000), "day", all, false);
    const asked = sent.map(({ controls }) => (controls.$select![0] as { $bucket: string }).$bucket);
    expect(period).toBe("quarter");
    expect(asked).toEqual(["day", "week", "month", "quarter"]);
  });

  it("the longest is not long enough: the last ones, and gaps are not filled", async () => {
    const { period, labels, more, asked } = await load(days(500), "day", ["day"]);
    expect([period, labels.length, more, asked]).toEqual(["day", 60, true, 1]);
    expect(labels.at(-1)).toBe("2027-05-15");
    const never = await load([at("2026-01-01"), at("2999-12-31")], "month", all);
    expect([never.period, never.labels, never.more]).toEqual([
      "year",
      ["2026-01-01", "2999-01-01"],
      false,
    ]);
  });
});

it("the currencies by their rows; without `count` by their name", async () => {
  const load = (fns: ("count" | "sum")[], filter?: FilterExpr) => {
    const sent: AggregateQuery[] = [];
    return loadRefs(
      { ...source, totals: { fns, periods: [] } },
      { filter },
      ["currency"],
      async (q) => {
        sent.push(q);
        return [
          { currency: null, count_rows: 1 },
          { currency: "EUR", count_rows: 3 },
          { currency: "USD", count_rows: 7 },
        ].map(({ count_rows, ...row }) => (fns.includes("count") ? { ...row, count_rows } : row));
      },
    ).then((list) => ({ list: list.map((refs) => refs.currency), sent }));
  };
  const counted = await load(["count"]);
  expect(counted.list).toEqual(["USD", "EUR", null]);
  expect(counted.sent[0]!.controls.$groupBy).toEqual(["currency"]);
  expect((await load(["sum"])).list).toEqual([null, "EUR", "USD"]);
});
