import type { TableDef } from "@atscript/ui";
import type { FieldFilters, FilterCondition } from "@atscript/ui-table";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import { createTableChart } from "./chart";
import {
  createTableKpis,
  type Kpi,
  type KpiPeriod,
  type KpiSwitch,
  type KpiTargetFor,
  type KpiTile,
  type TableKpis,
  type TableKpisOptions,
} from "./kpis";

const at = (iso: string) => Date.parse(iso);
/** 9 October 2026, 14:40 and a half minute in Berlin. */
const NOW = at("2026-10-09T12:40:30Z");

const dayInBerlin = (time: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short" }).format(time);

/** Two years of sales until now, and some that are still to come. */
function rowsOf(): Row[] {
  const [like] = saleRows();
  const rows: Row[] = [];
  const add = (soldAt: number, over: Row) =>
    rows.push({
      ...like,
      id: rows.length + 1,
      soldAt,
      soldOn: soldAt && dayInBerlin(soldAt),
      soldIso: soldAt && new Date(soldAt).toISOString(),
      country: "DE",
      branch: "Bonn",
      ...over,
    });
  const day = 86_400_000;
  for (let i = 0; i < 700; i++) {
    const currency = i % 5 === 0 ? "USD" : i % 7 === 0 ? "JPY" : "EUR";
    add(NOW - i * day - (i % 3) * 3_600_000, {
      currency,
      country: currency === "USD" ? "US" : i % 2 ? "DE" : "FR",
      channel: i % 4 ? "web" : "shop",
      revenue: String(100 + ((i * 37) % 90) + (i < 282 ? 7.25 : 0)),
      fee: 500 + ((i * 13) % 400),
      score: i % 11,
      weight: i % 6,
      unit: "kg",
    });
  }
  // On both sides of the end of the period before: 9 October 2025, 14:40 in Berlin.
  add(at("2025-10-09T12:39:59.999Z"), { currency: "EUR", revenue: "1000", fee: 100 });
  add(at("2025-10-09T12:40:00Z"), { currency: "EUR", revenue: "5000", fee: 100 });
  add(NOW + 5 * day, { currency: "EUR", revenue: "9000", fee: 100 });
  add(undefined as never, { currency: "GBP", revenue: "3", fee: 100 });
  return rows;
}

const rows = rowsOf();
let sales: Sales;
beforeAll(async () => {
  sales = await openSales(rows);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const is = (type: FilterCondition["type"], ...value: FilterCondition["value"]) => [{ type, value }];
const YEAR = { soldAt: is("eq", "year") };
const COUNT = { fn: "count", field: "*" } as const;
const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: COUNT, label: "Sales", better: "more" },
  { total: { fn: "avg", field: "revenue" } },
  { total: "fee", better: "less" },
];

interface Setup extends SalesTableOptions {
  filters?: FieldFilters;
  from?: Sales;
}

async function setup(options: Partial<TableKpisOptions> = {}, opts: Setup = {}) {
  const { filters = YEAR, from = sales, ...rest } = opts;
  const table = await startSales(from, rest);
  const live = shallowRef<TableKpisOptions>({ tiles: TILES, compare: "year", ...options });
  const kpis = createTableKpis(table.state, () => live.value);
  const stop = kpis.start();
  table.state.filters.value = filters;
  /** A filter of the user, without the wait for the next letter. */
  const filter = async (next: FieldFilters) => {
    table.state.filters.value = next;
    table.state.grouped.settle();
    await settle();
  };
  const tile = (index: number): Kpi => kpis.tiles.value[index]!;
  return { ...table, live, kpis, stopKpis: stop, filter, tile };
}

// ── What the rows say ────────────────────────────────────────

interface Range {
  from: string;
  to: string;
}
const THIS: Range = { from: "2025-12-31T23:00:00Z", to: "2026-10-09T12:40:00Z" };
const LAST: Range = { from: "2024-12-31T23:00:00Z", to: "2025-10-09T12:40:00Z" };
const inRange =
  ({ from, to }: Range) =>
  (row: Row) =>
    row.soldAt >= at(from) && row.soldAt < at(to);
const sum = (list: Row[], field: string) => list.reduce((all, row) => all + Number(row[field]), 0);
const euros = (list: Row[]) => list.filter((row) => row.currency === "EUR");
const money = (value: number, digits = 0) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "EUR",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

const str = (value: unknown) => JSON.stringify(value);
/** `Intl` puts thin spaces around a dash. */
const plain = (text = "") => text.replace(/\s/gu, " ");
const groupsOf = ({ controls }: AggregateQuery) => (controls.$groupBy ?? []).join();
const says = ({ change }: Kpi) => change && [change.text, change.status?.status, change.note];

describe("numbers and what they are compared with", () => {
  it("are what the rows say, until the minute of now and that of a year before", async () => {
    const { kpis, load, tile } = await setup();
    await load();
    const [now, then] = [rows.filter(inRange(THIS)), rows.filter(inRange(LAST))];
    expect([now.length > 200, then.length > 200]).toEqual([true, true]);

    const revenue = [sum(euros(now), "revenue"), sum(euros(then), "revenue")] as const;
    expect(tile(0).value).toBeCloseTo(revenue[0], 6);
    expect(tile(0).before).toBeCloseTo(revenue[1], 6);
    expect([tile(0).text, tile(0).exact]).toEqual([money(revenue[0]), money(revenue[0], 2)]);
    expect(tile(0).change?.note).toBe(`from ${money(revenue[1])}`);
    expect([tile(1).value, tile(1).before]).toEqual([now.length, then.length]);
    expect(tile(2).value).toBeCloseTo(revenue[0] / euros(now).length, 6);
    // In cents, shown and judged in euros.
    expect(tile(3).value).toBeCloseTo(sum(euros(now), "fee") / 100, 6);
    expect(kpis.tiles.value.map((one) => one.label)).toEqual([
      "Revenue",
      "Sales",
      "Average revenue",
      "Fee",
    ]);
  });

  it("one set of requests for all tiles; another currency and another tile need none", async () => {
    const { kpis, load, sent, live, tile } = await setup();
    await load();
    // Now, before and the line: with and without a currency. The currencies without and with the
    // filter, and the first day of all.
    expect(sent.map(({ query }) => groupsOf(query)).toSorted()).toEqual([
      "",
      "",
      "",
      "by_month_soldAt",
      "by_month_soldAt,currency",
      "currency",
      "currency",
      "currency",
      "currency",
    ]);
    sent.length = 0;
    kpis.switches.value[0]!.set("USD");
    live.value = { ...live.value, total: "fee", tiles: TILES.map((one) => ({ ...one })) };
    await settle();
    expect(sent).toHaveLength(0);
    expect(tile(0).text).toMatch(/^\$/);
    expect(kpis.tiles.value.map((one) => one.isChosen)).toEqual([false, false, false, true]);
  });

  it("the period in words, and when time goes on nothing loads", async () => {
    const { kpis, load, state, sent } = await setup();
    expect([kpis.period.value, kpis.loading.value]).toEqual([undefined, true]);
    await load();
    const said = kpis.period.value!;
    expect([said.why, said.text, said.note, said.lines]).toEqual(
      [
        undefined,
        "Jan 1 – Oct 9, 2026",
        "compared with Jan 1 – Oct 9, 2025.",
        "Lines: Oct 2025 – Sep 2026.",
      ].map((text) => text && expect.toSatisfy((own: string) => own.replace(/\s/gu, " ") === text)),
    );
    sent.length = 0;
    vi.setSystemTime(NOW + 3_600_000);
    state.grouped.settle();
    await settle();
    expect(sent).toHaveLength(0);
    // A refresh has the clock of now.
    kpis.refresh();
    await settle();
    expect(JSON.stringify(sent[0]!.query.filter)).toContain(String(at("2026-10-09T13:40:00Z")));
  });

  it("a period that is over is asked for as the user has said it", async () => {
    const { kpis, load, sent, state } = await setup(
      {},
      { filters: { soldAt: is("eq", "2026-03") } },
    );
    await load();
    expect(sent.map(({ query }) => query.filter)).toContainEqual(state.grouped.scope().filter);
    expect(kpis.period.value!.text).toBe("March 2026");
    expect(kpis.period.value!.lines).toMatch(/Apr 2025.*Mar 2026/);
  });

  it("the period before, and nothing at all", async () => {
    const { kpis, load, live, sent, tile } = await setup(
      { compare: "before" },
      { filters: { soldAt: is("eq", "month") } },
    );
    await load();
    const range = { from: "2026-08-31T22:00:00Z", to: "2026-09-09T12:40:00Z" };
    expect(tile(1).before).toBe(rows.filter(inRange(range)).length);
    sent.length = 0;
    live.value = { ...live.value, compare: false };
    await settle();
    expect(sent).toHaveLength(0);
    expect(kpis.tiles.value.map((one) => one.change)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect([kpis.period.value!.note, kpis.period.value!.why]).toEqual(["", undefined]);
    expect(kpis.tiles.value.some((one) => one.loading.change)).toBe(false);
    // Another comparison loads that alone, up to the now of the numbers there are.
    vi.setSystemTime(NOW + 3_600_000);
    live.value = { ...live.value, compare: "year" };
    await nextTick();
    expect([tile(1).text !== "", tile(1).loading.change, kpis.loading.value]).toEqual([
      true,
      true,
      false,
    ]);
    await settle();
    expect(sent).toHaveLength(2);
    expect(tile(1).change).toBeDefined();
  });
});

describe("nothing to compare with", () => {
  it("says why, and shows the number", async () => {
    const { kpis, load, filter, tile } = await setup({}, { filters: {} });
    await load();
    const said = () => [kpis.period.value!.why, kpis.period.value!.text, kpis.period.value!.note];
    // All rows, also those without a date and those to come.
    expect(tile(1).value).toBe(rows.length);
    expect(said()).toEqual([
      "all",
      "All time.",
      "Choose a period to compare it with an earlier one.",
    ]);
    await filter({ soldAt: [...is("eq", "2026-01"), ...is("eq", "2026-03")] });
    expect(said()).toEqual(["several", "Several periods.", "Choose one to compare it."]);
    await filter({ soldAt: is("lte", "2026-05-01") });
    expect(said()).toEqual([
      "open",
      "Until May 1, 2026.",
      "Choose its first day as well to compare it.",
    ]);
    await filter({ soldAt: is("null") });
    expect(said()).toEqual(["unclear", "", "This filter on Sold At cannot be compared."]);
    await filter({ soldAt: is("gte", "2027-01-01") });
    expect(said()).toEqual(["ahead", "From Jan 1, 2027.", "There is nothing to compare yet."]);
    for (const one of kpis.tiles.value)
      expect([one.change, one.loading.change]).toEqual([undefined, false]);
    expect(kpis.period.value!.lines).not.toBe("");
  });

  it("no rows in the period before, and one tile without a number there", async () => {
    const { kpis, load, filter, tile } = await setup({}, { filters: { soldAt: is("eq", "2025") } });
    await load();
    await filter({ soldAt: is("bw", "2024-12-01", "2024-12-31") });
    expect(kpis.period.value!.why).toBe("nothing");
    expect(kpis.period.value!.note).toBe("There is nothing in December 2023 to compare with.");
    expect(tile(0).change).toBeUndefined();

    // JPY alone has nothing on that day, the others have.
    const days = rows.filter(
      (row) => row.currency === "JPY" && row.soldAt > at("2026-01-01T00:00:00Z"),
    );
    for (const { soldAt } of days) {
      const day = new Date(soldAt).toISOString().slice(0, 10);
      await filter({ soldAt: is("eq", day) });
      kpis.switches.value[0]!.set("JPY");
      if (kpis.period.value!.why || tile(0).before !== null) continue;
      expect(says(tile(0))).toEqual(["", undefined, "nothing before"]);
      return;
    }
    expect.unreachable();
  });

  it("data that begin in the middle of the period before are no growth", async () => {
    const young = await openSales(rows.filter((row) => row.soldAt >= at("2025-03-14T12:00:00Z")));
    const { kpis, load, filter, sent, tile } = await setup({}, { from: young });
    await load();
    const { why, note } = kpis.period.value!;
    expect([why, note]).toEqual([
      "begins",
      "The data begin only on Mar 15, 2025, so nothing is compared.",
    ]);
    expect(tile(0).change).toBeUndefined();
    // One day of thirty is not much. The first day is known by now.
    sent.length = 0;
    await filter({ soldAt: is("bw", "2026-03-13", "2026-05-31") });
    expect([kpis.period.value!.why, tile(0).change !== undefined]).toEqual([undefined, true]);
    expect(sent.some(({ query }) => JSON.stringify(query.controls.$select).includes("first"))).toBe(
      false,
    );
    // A country that came later is growth: the table is older.
    await filter({ soldAt: is("eq", "2026-06"), country: is("eq", "US") });
    expect(kpis.period.value!.why).toBeUndefined();
  });

  it.each([
    ["with first and last", true],
    ["without them", false],
  ])("other rows of the app begin at another time: %s", async (_, hasFirst) => {
    const isYoung = (row: Row) => row.soldAt >= at("2025-03-14T12:00:00Z");
    const own = await openSales([
      ...rows.map((row) => ({ ...row, branch: "Old" })),
      ...rows.filter(isYoung).map((row) => ({ ...row, id: Number(row.id) + 1000, branch: "New" })),
    ]);
    const { totals } = own.def;
    const def = hasFirst ? own.def : { ...own.def, totals: { ...totals!, firstLast: undefined } };
    const forceFilters = shallowRef<FilterExpr | undefined>({ branch: "Old" });
    const { kpis, load, filter, tile } = await setup(
      {},
      { from: own, def, query: { forceFilters } },
    );
    const now = () => [kpis.period.value!.why, tile(0).change !== undefined];
    await load();
    expect(now()).toEqual([undefined, true]);
    forceFilters.value = { branch: "New" };
    await settle();
    expect(now()).toEqual(["begins", false]);
    // The same rows, but now the user has chosen them from all: what came later is growth.
    forceFilters.value = undefined;
    await filter({ branch: is("eq", "New"), ...YEAR });
    expect(now()).toEqual([undefined, true]);
    forceFilters.value = { branch: "New" };
    await filter(YEAR);
    expect(now()).toEqual(["begins", false]);
    forceFilters.value = { branch: "Old" };
    await settle();
    expect(now()).toEqual([undefined, true]);
  });

  it("the first day is that of the zone, also of another one", async () => {
    const own = await openSales(rows.filter((row) => row.soldAt >= at("2025-03-15T10:00:00Z")));
    const timeZone = shallowRef("Europe/Berlin");
    const { kpis, load } = await setup({}, { from: own, query: { timeZone } });
    await load();
    const note = (day: string) =>
      `The data begin only on Mar ${day}, 2025, so nothing is compared.`;
    expect(kpis.period.value!.note).toBe(note("15"));
    timeZone.value = "Pacific/Kiritimati";
    await settle();
    expect(kpis.period.value!.note).toBe(note("16"));
  });

  it.each([true, false])("a server without first and last, with count: %s", async (hasCount) => {
    const without = ({ def }: Sales): TableDef => ({
      ...def,
      totals: {
        periods: def.totals!.periods,
        fns: def.totals!.fns.filter((fn) => hasCount || fn !== "count"),
      },
    });
    const functionsOf = ({ controls }: AggregateQuery) =>
      (controls.$select as unknown[]).map((one) => (one as { $fn?: string }).$fn);
    const old = await setup({}, { def: without(sales) });
    await old.load();
    const shown = hasCount ? TILES.length : TILES.length - 1;
    expect([old.kpis.tiles.value.length, old.kpis.error.value]).toEqual([shown, null]);
    expect([old.kpis.period.value!.why, old.tile(0).change !== undefined]).toEqual([
      undefined,
      true,
    ]);
    // Rows as early as this are known by now: a later period asks for no more.
    const askedFor = (table: typeof old) =>
      table.sent.filter(({ query }) => JSON.stringify(query.filter).includes("$lte")).length;
    expect(askedFor(old)).toBe(1);
    await old.filter({ soldAt: is("eq", "2026-08") });
    expect([askedFor(old), old.tile(0).change !== undefined]).toEqual([1, true]);

    // The day is not known, but that it is too late.
    const young = await openSales(rows.filter((row) => row.soldAt >= at("2025-03-14T12:00:00Z")));
    const { kpis, load, filter, sent, tile } = await setup(
      {},
      { from: young, def: without(young) },
    );
    await load();
    expect([kpis.period.value!.why, kpis.period.value!.note, tile(0).change]).toEqual([
      "begins",
      "The data begin too late for a comparison.",
      undefined,
    ]);
    await filter({ soldAt: is("bw", "2026-03-14", "2026-05-31") });
    expect([kpis.period.value!.why, tile(0).change !== undefined]).toEqual([undefined, true]);
    const fns = [...old.sent, ...sent].flatMap(({ query }) => functionsOf(query));
    expect(fns).not.toContain("first");
    if (!hasCount) expect(fns).not.toContain("count");
  });

  describe("a filter on the date that stands elsewhere", () => {
    const since = (iso: string) => ({ soldAt: { $gte: at(iso) } });
    /** Whether it compares, why not, and whether there is a line. */
    const seen = async (forceFilters: FilterExpr, opts: Setup = {}) => {
      const { kpis, load, tile } = await setup({}, { query: { forceFilters }, ...opts });
      await load();
      const [one, { why, text }] = [tile(0), kpis.period.value!];
      expect([kpis.error.value, one.text === "" || text === ""]).toEqual([null, false]);
      return [!!one.change, why, !!one.line];
    };

    it("cuts nothing off: all is as without it", async () => {
      const whole = await setup();
      await whole.load();
      const from = LAST.from.replace("Z", ".000Z");
      const all: FilterExpr[] = [
        since("2020-01-01T00:00:00Z"),
        // To the millisecond.
        since(from),
        { $and: [{ country: { $ne: "XX" } }, since(from), { soldAt: { $lt: NOW } }] },
        { soldAt: { $ne: null } } as FilterExpr,
      ];
      for (const forceFilters of all) {
        const own = await setup({}, { query: { forceFilters } });
        await own.load();
        expect(own.kpis.period.value).toEqual(whole.kpis.period.value);
        const said = ({ tile }: typeof own) =>
          [0, 1, 2, 3].map((i) => [tile(i).text, says(tile(i)), tile(i).line]);
        expect(said(own)).toEqual(said(whole));
      }
    });

    it("cuts one of the periods: nothing is compared, and the line goes by its own months", async () => {
      expect(await seen({ soldAt: { $gte: at(LAST.from) + 1 } })).toEqual([false, "other", true]);
      expect(await seen({ soldAt: { $lt: at("2026-10-08T00:00:00Z") } })).toEqual([
        false,
        "other",
        true,
      ]);
      expect(await seen(since("2025-10-15T00:00:00Z"))).toEqual([false, "other", false]);
      // A hole in the period before.
      const hole = {
        $or: [{ soldAt: { $lt: at("2025-02-01T00:00:00Z") } }, since("2025-02-02T00:00:00Z")],
      };
      expect(await seen(hole as FilterExpr)).toEqual([false, "other", true]);
      // It depends on another field.
      const mixed = { $or: [{ country: "DE" }, since("2020-01-01T00:00:00Z")] };
      expect(await seen(mixed as FilterExpr)).toEqual([false, "other", false]);
    });

    it("cuts the months of the line alone: the comparison stays", async () => {
      const filters = { soldAt: is("eq", "month") };
      const now = { compare: "before" } as const;
      const query = { forceFilters: since("2026-08-01T00:00:00Z") };
      const { load, tile, kpis } = await setup(now, { query, filters });
      await load();
      expect([
        !!tile(0).change,
        kpis.period.value!.why,
        tile(0).line,
        tile(0).loading.line,
      ]).toEqual([true, undefined, undefined, false]);
    });

    it("without a period of the user: a fixed one of the page is all time, one of the address is not", async () => {
      const query = { forceFilters: since("2025-06-01T00:00:00Z") };
      const { kpis, load, state } = await setup({}, { query, filters: {} });
      await load();
      const said = () => [kpis.period.value!.why, plain(kpis.period.value!.text)];
      expect(said()).toEqual(["all", "All time."]);
      state.residualFilters.value = [since("2025-06-30T22:00:00Z") as FilterExpr];
      state.grouped.settle();
      await settle();
      // It is a period like any other; the fixed one of the page cuts the year before.
      expect(said()).toEqual(["other", "Jul 1, 2025 – Oct 9, 2026."]);
      state.residualFilters.value = [
        { $or: [{ country: "DE" }, since("2025-07-01T00:00:00Z")] } as FilterExpr,
      ];
      state.grouped.settle();
      await settle();
      expect(said()).toEqual(["other", ""]);
    });
  });

  it("two bounds in an address are one period, and no other filter", async () => {
    const target = vi.fn(() => undefined);
    const tiles = [{ total: "revenue", target }, ...TILES.slice(1)];
    const month = await setup({ tiles }, { filters: { soldAt: is("eq", "2026-08") } });
    const bounds = await setup({ tiles }, { filters: { soldAt: is("gte", "2026-08-01") } });
    bounds.state.residualFilters.value = [{ soldAt: { $lt: "2026-09-01" } } as FilterExpr];
    const all = [];
    for (const { load, kpis } of [month, bounds]) {
      await load();
      expect(kpis.tiles.value[0]!.text).not.toBe("");
      const { start, end, isPeriodKnown, hasOtherConditions } = target.mock.lastCall![
        0 as never
      ] as KpiTargetFor;
      const told = { start, end, isPeriodKnown, hasOtherConditions };
      all.push([
        told,
        kpis.period.value,
        kpis.tiles.value.map(({ text, change }) => [text, change]),
      ]);
    }
    expect(all[1]).toEqual(all[0]);
    expect(month.kpis.period.value!.note).toBe("compared with August 2025.");
    expect(all[0]![0]).toMatchObject({ isPeriodKnown: true, hasOtherConditions: false });
  });

  it("without a date to go by the numbers stand alone, and a developer hears why", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { kpis, load, tile } = await setup({ date: "customerId" });
    await load();
    expect([tile(1).text !== "", kpis.period.value, tile(1).change, tile(1).line]).toEqual([
      true,
      undefined,
      undefined,
      undefined,
    ]);
    expect(warn.mock.calls.flat().join()).toContain('"customerId" is no date or timestamp');
  });
});

describe("a date as text", () => {
  /** The table has no other field with a time than `fields`. */
  const only = (...fields: string[]): TableDef => ({
    ...sales.def,
    columns: sales.def.columns.filter(
      ({ path }) => !path.startsWith("sold") || fields.includes(path),
    ),
  });
  const seen = (kpis: TableKpis) => [
    kpis.period.value,
    kpis.tiles.value.map(({ text, change, line }) => [text, change, line]),
  ];

  it.each([
    ["year", "year"],
    ["month", "before"],
    ["2026-08", "before"],
  ] as const)("an instant is as good as a timestamp: %s, %s", async (period, compare) => {
    const [at, iso] = await Promise.all(
      ["soldAt", "soldIso"].map(async (field) => {
        const filters = { [field]: is("eq", period) };
        const own = await setup({ compare }, { def: only(field), filters });
        await own.load();
        return own.kpis;
      }),
    );
    const [said, tiles] = seen(at!) as [KpiPeriod, unknown[][]];
    expect(tiles[0]![1]).toBeDefined();
    // But for the line: a server has no months of texts.
    expect(seen(iso!)).toEqual([
      { ...said, lines: "" },
      tiles.map((one) => [...one.slice(0, 2), undefined]),
    ]);
    expect(iso!.hasLines.value).toBe(false);
  });

  const inDays = (from: string, to: string) =>
    euros(rows.filter((row) => row.soldOn >= from && row.soldOn <= to));

  it("days are compared as whole ones, until today with today", async () => {
    const filters = { soldOn: is("eq", "month") };
    const { kpis, load, filter, tile, sent } = await setup(
      { compare: "before" },
      { def: only("soldOn"), filters },
    );
    await load();
    const said = () => [kpis.period.value!.text, kpis.period.value!.note].map(plain);
    expect(said()).toEqual(["Oct 1 – 9, 2026", "compared with Sep 1 – 9, 2026."]);
    // The sale of 14 October is still to come.
    expect(tile(0).value).toBeCloseTo(sum(inDays("2026-10-01", "2026-10-09"), "revenue"), 6);
    expect(tile(0).before).toBeCloseTo(sum(inDays("2026-09-01", "2026-09-09"), "revenue"), 6);
    expect(sent.some(({ query }) => str(query.filter).includes('"$lt":"2026-10-10"'))).toBe(true);
    expect([kpis.hasLines.value, kpis.period.value!.lines]).toEqual([false, ""]);

    await filter({ soldOn: is("eq", "today") });
    expect(said()).toEqual(["Oct 9, 2026", "compared with Oct 8, 2026."]);
    await filter({ soldOn: is("eq", "2026-08") });
    expect(said()).toEqual(["August 2026", "compared with July 2026."]);
    await filter({ soldOn: is("eq", "2027-01") });
    expect(said()).toEqual(["January 2027.", "There is nothing to compare yet."]);
    await filter({ soldOn: is("lte", "2026-08-31") });
    expect(said()[0]).toBe("Until Aug 31, 2026.");
  });

  it("today is that of the zone of the table, and a target has its moments there", async () => {
    const target = vi.fn((_of: KpiTargetFor) => 1);
    const { kpis, load, tile } = await setup(
      { compare: "year", tiles: [{ total: "revenue", target }] },
      {
        def: only("soldOn"),
        filters: { soldOn: is("eq", "month") },
        query: { timeZone: "Pacific/Kiritimati" },
      },
    );
    await load();
    expect(plain(kpis.period.value!.text)).toBe("Oct 1 – 10, 2026");
    expect(tile(0).target).toBe(1);
    expect(target.mock.lastCall![0]).toMatchObject({
      start: at("2026-09-30T10:00:00Z"),
      end: at("2026-10-10T10:00:00Z"),
      isPeriodKnown: true,
    });
  });

  it.each([true, false])("the data begin too late, with first and last: %s", async (hasFirst) => {
    const young = await openSales(rows.filter((row) => row.soldAt >= at("2025-03-14T12:00:00Z")));
    const { totals } = young.def;
    for (const field of ["soldOn", "soldIso"]) {
      const def = { ...only(field), totals: { ...totals!, firstLast: hasFirst || undefined } };
      const filters = { [field]: is("eq", "year") };
      const { kpis, load, filter } = await setup({}, { from: young, def, filters });
      await load();
      expect([kpis.period.value!.why, kpis.period.value!.note]).toEqual([
        "begins",
        // The instant has no mark: its first day cannot be asked for.
        hasFirst && field === "soldOn"
          ? "The data begin only on Mar 15, 2025, so nothing is compared."
          : "The data begin too late for a comparison.",
      ]);
      await filter({ [field]: is("eq", "2026-05") });
      expect(kpis.period.value!.why).toBeUndefined();
    }
  });

  it("without `date` a timestamp comes first, then the only one of the others", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const dateOf = async (def: TableDef, date?: string) => {
      const filters = { [date ?? "soldOn"]: is("eq", "month"), soldAt: is("eq", "2026-08") };
      const { kpis, load } = await setup({ date }, { def, filters });
      await load();
      return plain(kpis.period.value?.text).replace(/\.$/, "");
    };
    expect(await dateOf(only("soldAt", "soldOn", "soldIso"))).toBe("August 2026");
    expect(await dateOf(only("soldAt", "soldOn"), "soldOn")).toBe("Oct 1 – 9, 2026");
    expect(await dateOf(only("soldOn"))).toBe("Oct 1 – 9, 2026");
    const told = () => warn.mock.calls.flat().join();
    expect(told()).not.toContain("compared with nothing");
    // The day has a mark, the instant has none.
    const both = only("soldOn", "soldIso");
    expect(await dateOf(both)).toBe("Oct 1 – 9, 2026");
    const columns = both.columns.map((column) => ({ ...column, dimension: undefined }));
    expect(await dateOf({ ...both, columns }, "soldOn")).toBe("Oct 1 – 9, 2026");
    expect(await dateOf({ ...both, columns })).toBe("");
    expect(told()).toContain("the table has 2 dates to filter by");
    // A day that is only filtered by its value can say no period: it takes no range.
    const single = both.columns.map((column) =>
      column.path === "soldIso" ? column : { ...column, filterOps: ["$eq", "$in"] },
    );
    expect(await dateOf({ ...both, columns: single }, "soldOn")).toBe("");
  });
});

describe("good or bad", () => {
  /** One currency, and the two sums as they are given. */
  async function judged(now: number | null, then: number | null, tile: Partial<KpiTile>) {
    const [like] = saleRows();
    const row = (id: number, soldAt: string, revenue: number) => ({
      ...like,
      id,
      soldAt: at(soldAt),
      revenue: String(revenue),
      currency: "EUR",
    });
    const own = await openSales([
      row(1, "2024-01-02T10:00:00Z", 1),
      ...(now === null ? [] : [row(2, "2026-02-01T10:00:00Z", now)]),
      ...(then === null ? [] : [row(3, "2025-02-01T10:00:00Z", then)]),
      // The other tile has something before in any case.
      { ...row(4, "2025-03-01T10:00:00Z", 0), revenue: "0", currency: "USD" },
    ]);
    const tiles = [{ total: "revenue", ...tile }, { total: COUNT }];
    const { kpis, load, stop } = await setup({ tiles }, { from: own });
    await load();
    if (now === null) kpis.switches.value[0]!.set("EUR");
    stop();
    return says(kpis.tiles.value[0]!);
  }

  it("by the way that is better, and by how much", async () => {
    const more = { better: "more" } as const;
    expect(await judged(110, 100, more)).toEqual(["+10%", "good", "from €100.00"]);
    expect(await judged(95, 100, more)).toEqual(["-5.0%", "warning", "from €100.00"]);
    expect(await judged(94, 100, more)).toEqual(["-6.0%", "error", "from €100.00"]);
    expect(await judged(94, 100, { ...more, tolerance: 0.1 })).toEqual([
      "-6.0%",
      "warning",
      "from €100.00",
    ]);
    expect(await judged(100.4, 100, more)).toEqual(["+0.4%", "neutral", "from €100.00"]);
    expect(await judged(110, 100, { better: "less" })).toEqual(["+10%", "error", "from €100.00"]);
    expect(await judged(90, 100, { better: "less" })).toEqual(["-10%", "good", "from €100.00"]);
    expect(await judged(90, 100, {})).toEqual(["-10%", undefined, "from €100.00"]);
  });

  it("from a loss or from zero there is no percentage", async () => {
    const more = { better: "more" } as const;
    expect(await judged(50, -100, more)).toEqual(["+€150.00", "good", "from -€100.00"]);
    expect(await judged(-150, -100, more)).toEqual(["-€50.00", "error", "from -€100.00"]);
    expect(await judged(20, 0, more)).toEqual(["+€20.00", "good", "from €0.00"]);
    expect(await judged(20, null, more)).toEqual(["", undefined, "nothing before"]);
  });

  it("the page says it by itself; a function that throws says nothing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const status = vi.fn(() => ({ status: "info", text: "As planned" }) as const);
    expect(await judged(110, 100, { status, better: "less" })).toEqual([
      "+10%",
      "info",
      "from €100.00",
    ]);
    expect(status).toHaveBeenCalledWith({
      value: 110,
      before: 100,
      change: expect.closeTo(0.1, 9),
      target: undefined,
    });
    const broken = () => {
      throw new Error("no");
    };
    expect(await judged(110, 100, { status: broken })).toEqual(["+10%", undefined, "from €100.00"]);
    expect(error).toHaveBeenCalled();
  });

  it("a target stands in place of the change, as long as the page has one", async () => {
    const more = { better: "more" } as const;
    const target = (goal: number | undefined) => () => goal;
    expect(await judged(96, 100, { ...more, target: target(100) })).toEqual([
      "96%",
      "warning",
      "of the target €100.00",
    ]);
    expect(await judged(100, 50, { ...more, target: target(100) })).toEqual([
      "100%",
      "good",
      "of the target €100.00",
    ]);
    expect(await judged(80, 50, { ...more, target: target(100) })).toEqual([
      "80%",
      "error",
      "of the target €100.00",
    ]);
    // A budget.
    expect(await judged(80, 50, { better: "less", target: target(100) })).toEqual([
      "80%",
      "good",
      "of the target €100.00",
    ]);
    expect(await judged(110, 100, { ...more, target: target(undefined) })).toEqual([
      "+10%",
      "good",
      "from €100.00",
    ]);
    // Also with nothing before.
    expect(await judged(80, null, { target: target(100) })).toEqual([
      "80%",
      undefined,
      "of the target €100.00",
    ]);
  });

  it("a target is asked for with the currency, the period until now and the filters", async () => {
    const target = vi.fn(() => undefined);
    const filters = { ...YEAR, country: is("eq", "DE") };
    const { kpis, load } = await setup({ tiles: [{ total: "fee", target }] }, { filters });
    await load();
    expect(kpis.tiles.value[0]!.target).toBeUndefined();
    expect(target).toHaveBeenLastCalledWith({
      currency: "EUR",
      unit: undefined,
      start: at(THIS.from),
      end: at(THIS.to),
      isPeriodKnown: true,
      filters,
      search: "",
      hasOtherConditions: false,
    });
  });

  describe("a target while the period is", () => {
    const target = vi.fn<(of: KpiTargetFor) => number>(() => 1e6);
    const tiles: KpiTile[] = [{ total: "revenue", better: "more", target }];
    /** What the target hears, and the verdict. */
    async function verdicts(options: Partial<TableKpisOptions>, all: FieldFilters[], opts?: Setup) {
      const { load, filter, tile } = await setup({ tiles, ...options }, { filters: {}, ...opts });
      await load();
      const out: unknown[] = [];
      for (const filters of all) {
        await filter(filters);
        const { note, status } = tile(0).change!;
        expect(note).toBe("of the target €1,000,000");
        const { isPeriodKnown, start } = target.mock.lastCall![0];
        out.push([isPeriodKnown, start !== undefined, status?.status]);
      }
      return out;
    }

    it("known: one, or all time", async () => {
      const country = { country: is("eq", "DE") };
      const byDate = await verdicts({ compare: false }, [YEAR, {}, country]);
      expect(byDate).toEqual([
        [true, true, "error"],
        [true, false, "error"],
        [true, false, "error"],
      ]);
      // No timestamp to go by, and nothing filtered: all there is.
      vi.spyOn(console, "warn").mockImplementation(() => {});
      expect(await verdicts({ date: "nothing" }, [{}])).toEqual([[true, false, "error"]]);
    });

    it("not known: the part of the target stands without a verdict", async () => {
      const several = { soldAt: [...is("eq", "2026-01"), ...is("eq", "2026-03")] };
      const open = { soldAt: is("lte", "2026-05-01") };
      expect(await verdicts({}, [several, open])).toEqual([
        [false, false, undefined],
        [false, false, undefined],
      ]);
      // The page cuts the year.
      const forceFilters = { soldAt: { $gte: at("2026-03-01T00:00:00Z") } } as FilterExpr;
      expect(await verdicts({}, [YEAR], { query: { forceFilters } })).toEqual([
        [false, true, undefined],
      ]);
      // Without a timestamp any filter may be one of a month.
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const month = { country: is("eq", "DE") };
      expect(await verdicts({ date: "nothing" }, [month])).toEqual([[false, false, undefined]]);
      // The page can still say it by itself.
      const status = () => "good" as const;
      const own = await verdicts({ date: "nothing", tiles: [{ ...tiles[0]!, status }] }, [month]);
      expect(own).toEqual([[false, false, "good"]]);
    });
  });

  it("a page can leave out its target for a search, or for conditions of the address", async () => {
    const target = vi.fn((of: KpiTargetFor) =>
      of.search || of.hasOtherConditions ? undefined : 1000,
    );
    // What the page itself asks for is nothing new to it.
    const query = { forceFilters: { id: { $gte: 0 } } as FilterExpr };
    // The database of the test has no index to search by.
    const run: Sales["run"] = ({ filter, controls }) =>
      sales.run({ filter, controls: { ...controls, $search: undefined } } as AggregateQuery);
    const { load, state, gate, tile } = await setup(
      { tiles: [{ total: "revenue", target }] },
      { query, from: { ...sales, run } },
    );
    await load();
    expect(tile(0).target).toBe(1000);
    gate.close();
    state.searchTerm.value = "Bonn";
    state.grouped.settle();
    await settle();
    // The old number keeps its target until the new one is there.
    expect(tile(0).target).toBe(1000);
    gate.open();
    await settle();
    expect([tile(0).target, target.mock.lastCall![0].search]).toEqual([undefined, "Bonn"]);
    state.searchTerm.value = "";
    state.grouped.settle();
    await settle();
    expect(tile(0).target).toBe(1000);
    state.residualFilters.value = [{ $or: [{ country: "DE" }, { channel: "web" }] }];
    state.grouped.settle();
    await settle();
    expect([tile(0).target, target.mock.lastCall![0]]).toEqual([
      undefined,
      expect.objectContaining({ search: "", hasOtherConditions: true }),
    ]);
  });
});

describe("the line", () => {
  it("the twelve months that are over, whatever period is chosen", async () => {
    const { load, tile } = await setup({}, { filters: { ...YEAR, country: is("eq", "DE") } });
    await load();
    const { points, end, path } = tile(1).line!;
    expect(points).toHaveLength(12);
    expect([points[0]!.key, end.key, end.x]).toEqual(["2025-10-01", "2026-09-01", 99]);
    expect(path.split("L")).toHaveLength(12);
    const range = { from: "2026-08-31T22:00:00Z", to: "2026-09-30T22:00:00Z" };
    const count = rows.filter((row) => row.country === "DE" && inRange(range)(row)).length;
    expect(end.text).toBe(`Sep 2026: ${count}`);
  });

  it("begins with the first month that has rows; in between a sum is zero, an average is missing", async () => {
    const [like] = saleRows();
    const times = [
      "2026-02-10T10:00:00Z",
      "2026-04-10T10:00:00Z",
      "2026-05-10T10:00:00Z",
      "2026-09-10T10:00:00Z",
    ];
    const own = await openSales(
      times.map((time, i) => ({
        ...like,
        id: i + 1,
        soldAt: at(time),
        currency: "EUR",
        revenue: "10",
      })),
    );
    const { kpis, load, tile } = await setup({}, { from: own });
    await load();
    expect(tile(0).line!.points.map((point) => point.key)).toHaveLength(8);
    expect(tile(0).line!.points[1]!.text).toMatch(/^Mar 2026: €0/);
    expect(tile(2).line!.points.map((point) => point.key)).toEqual([
      "2026-02-01",
      "2026-04-01",
      "2026-05-01",
      "2026-09-01",
    ]);
    expect(kpis.period.value!.lines).toMatch(/Feb.*Sep 2026/);
  });

  it("none where the server has no periods at all: no request, no place, all else as ever", async () => {
    // As an OData service does: it totals, and does not group by a month.
    const columns = sales.def.columns.map((column) =>
      column.path === "soldAt" ? { ...column, period: undefined } : column,
    );
    const plain: TableDef = {
      ...sales.def,
      columns,
      totals: { ...sales.def.totals!, periods: [] },
    };
    const ungrouped = columns.map((c) =>
      c.path === "soldAt" ? { ...c, dimension: undefined } : c,
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const whole = await setup();
    await whole.load();
    for (const def of [plain, { ...plain, columns: ungrouped }]) {
      for (const date of [undefined, "soldAt"]) {
        const { kpis, load, sent } = await setup({ date }, { def });
        await load();
        expect([kpis.hasLines.value, kpis.error.value, kpis.period.value!.lines]).toEqual([
          false,
          null,
          "",
        ]);
        expect(sent.some(({ query }) => groupsOf(query).includes("by_"))).toBe(false);
        for (const [i, { line, loading, ...rest }] of kpis.tiles.value.entries()) {
          expect([line, loading.line]).toEqual([undefined, false]);
          const { text, change, before } = whole.tile(i);
          expect(rest).toMatchObject({ text, change, before });
        }
      }
    }
    expect(warn).not.toHaveBeenCalled();
    expect(whole.kpis.hasLines.value).toBe(true);
  });

  it("none where the database has no months", async () => {
    const def: TableDef = {
      ...sales.def,
      totals: { ...sales.def.totals!, periods: ["day", "year"] },
    };
    const { load, tile, kpis } = await setup({}, { def });
    await load();
    expect([tile(0).line, tile(0).loading.line, kpis.period.value!.lines]).toEqual([
      undefined,
      false,
      "",
    ]);
    expect(tile(0).change).toBeDefined();
  });
});

describe("one currency for the whole page", () => {
  it("that of most rows of all; one without rows stays in its place, and cannot be chosen", async () => {
    const { kpis, load, filter, tile } = await setup();
    await load();
    const [own] = kpis.switches.value;
    const refs = () =>
      kpis.switches.value[0]!.refs.map((one) => `${one.value}${one.isDisabled ? "-" : ""}`);
    expect([own!.label, own!.ref, own!.isList, refs()]).toEqual([
      "Currency",
      "EUR",
      false,
      ["EUR", "USD", "JPY", "GBP-"],
    ]);
    expect(kpis.tiles.value.map((one) => one.refText)).toEqual([
      "EUR",
      "all currencies",
      "EUR",
      "EUR",
    ]);
    own!.set("GBP");
    expect(kpis.switches.value[0]!.ref).toBe("EUR");
    own!.set("JPY");
    expect(tile(0).text).toMatch(/^¥/);
    // In the US there is nothing but dollars. Then the choice comes back.
    await filter({ ...YEAR, country: is("eq", "US") });
    expect([kpis.switches.value[0]!.ref, refs()]).toEqual(["USD", ["EUR-", "USD", "JPY-", "GBP-"]]);
    await filter(YEAR);
    expect(kpis.switches.value[0]!.ref).toBe("JPY");
  });

  it("the charts follow, without a switch, and ask only once", async () => {
    const { kpis, load, state, sent, filter, stopKpis } = await setup();
    const chart = createTableChart(state, () => ({ by: "country", total: "revenue" }));
    const units = createTableChart(state, () => ({ by: "country", total: "weight" }));
    chart.start();
    units.start();
    await load();
    const byCountry = () => sent.filter(({ query }) => groupsOf(query).startsWith("country"));
    expect([chart.ref.value, chart.refs.value, byCountry().length]).toEqual(["EUR", [], 2]);
    // Another field than the one of the tiles: as ever.
    expect(units.refs.value).toEqual([
      { value: "kg", text: "kg" },
      { value: "pcs", text: "pcs" },
    ]);
    sent.length = 0;
    kpis.switches.value[0]!.set("USD");
    await settle();
    expect([chart.ref.value, chart.points.value.map((p) => p.value), sent.length]).toEqual([
      "USD",
      ["US"],
      1,
    ]);
    // France sells no dollars: the tiles go to euros, and the chart with them.
    sent.length = 0;
    await filter({ ...YEAR, channel: is("eq", "web"), country: is("eq", "FR") });
    expect([kpis.switches.value[0]!.ref, chart.ref.value]).toEqual(["EUR", "EUR"]);
    expect(chart.points.value[0]!.label).toMatch(/^€/);
    expect(chart.error.value).toBeNull();
    expect(chart.loading.value).toBe(false);

    // Without the tiles it has its own switch again.
    stopKpis();
    await settle();
    expect(chart.refs.value.length).toBeGreaterThan(1);
  });

  it("a click in a chart moves the currency only when it has to", async () => {
    const { kpis, load, state } = await setup();
    const chart = createTableChart(state, () => ({ by: "country", total: COUNT }));
    chart.start();
    const revenue = createTableChart(state, () => ({ by: "country", total: "revenue" }));
    revenue.start();
    await load();
    expect(new Set(revenue.points.value.map((p) => p.value))).toEqual(new Set(["DE", "FR"]));
    chart.choose(chart.points.value.find((p) => p.value === "US")!);
    await settle();
    expect([kpis.switches.value[0]!.ref, revenue.ref.value]).toEqual(["USD", "USD"]);
    expect(revenue.points.value.map((p) => p.value)).toEqual(["US"]);
    chart.clear();
    await settle();
    expect([kpis.switches.value[0]!.ref, revenue.ref.value]).toEqual(["EUR", "EUR"]);
  });

  it.each([
    ["alone", undefined],
    ["beside a chart of an amount", "revenue"],
    ["beside a chart of a count", COUNT],
  ] as const)("changes together with the numbers, tiles %s", async (_, total) => {
    const { kpis, load, state, sent, gate, filter, tile } = await setup();
    const chart = total && createTableChart(state, () => ({ by: "country", total }));
    chart?.start();
    await load();
    const shown = () => {
      const [{ ref, refs }] = kpis.switches.value as [KpiSwitch];
      return {
        refs: refs.map((one) => `${one.value}${one.isDisabled ? "-" : ""}`),
        ref,
        tiles: kpis.tiles.value.map((one) => [one.refText, one.text, one.change?.text]),
        chart: chart?.ref.value,
      };
    };
    const before = shown();
    expect([before.ref, before.refs]).toEqual(["EUR", ["EUR", "USD", "JPY", "GBP-"]]);

    /** Asks for the US alone: the currencies are answered, the numbers are not. */
    async function begin(): Promise<void> {
      gate.close();
      sent.length = 0;
      await filter({ ...YEAR, country: is("eq", "US") });
      const isRefs = ({ controls }: AggregateQuery) =>
        controls.$groupBy?.join() === "currency" && !/revenue|fee/.test(str(controls.$select));
      const held = sent.map(({ query }) => isRefs(query));
      for (let i = held.length - 1; i >= 0; i--) if (held[i]) gate.answer(i);
      await settle();
    }
    // The old numbers fade, in their own currency.
    await begin();
    expect(gate.held()).toBeLessThan(sent.length);
    expect([shown(), kpis.outdated.value]).toEqual([before, true]);
    // Taken back before the new ones are there.
    await filter(YEAR);
    expect([shown(), kpis.loading.value]).toEqual([before, false]);
    expect(chart?.loading.value ?? false).toBe(false);
    gate.open();
    await settle();
    expect([shown(), kpis.loading.value]).toEqual([before, false]);

    // Now it stays. What was found is known by now, the numbers are not.
    await begin();
    expect([shown(), kpis.outdated.value]).toEqual([before, true]);
    gate.open();
    await settle();
    expect([shown().ref, tile(0).text[0], shown().chart]).toEqual([
      "USD",
      "$",
      total === "revenue" ? "USD" : undefined,
    ]);
    expect(shown().refs).toEqual(["EUR-", "USD", "JPY-", "GBP-"]);
    await filter(YEAR);
    expect([shown(), kpis.loading.value]).toEqual([before, false]);
  });

  it("tiles that come later, twice, and go: the charts follow, and one currency holds for all", async () => {
    const { state, load, sent } = await startSales(sales);
    const chart = createTableChart(state, () => ({ by: "country", total: "revenue" }));
    chart.start();
    await load();
    chart.setRef("USD");
    await settle();
    const make = (compare: "year" | "before") =>
      createTableKpis(state, () => ({ tiles: TILES, compare }));
    const [first, second] = [make("year"), make("before")];
    // As StrictMode does it.
    first.start()();
    const stops = [first.start(), second.start()];
    await settle();
    const shown = () => [first, second].map((one) => one.switches.value[0]!.ref);
    expect([...shown(), chart.ref.value, chart.refs.value]).toEqual(["EUR", "EUR", "EUR", []]);
    second.switches.value[0]!.set("JPY");
    await settle();
    expect([...shown(), chart.ref.value]).toEqual(["JPY", "JPY", "JPY"]);
    expect(chart.points.value[0]!.label).toMatch(/^¥/);
    stops[0]!();
    await settle();
    expect(chart.refs.value).toEqual([]);
    stops[1]!();
    await settle();
    // What was chosen in the chart itself before.
    expect([chart.refs.value.length, chart.ref.value]).toEqual([4, "USD"]);
    // Nothing is left that asks.
    sent.length = 0;
    state.filters.value = { country: is("eq", "FR") };
    state.grouped.settle();
    await settle();
    expect(sent.every(({ query }) => /^(currency|country)/.test(groupsOf(query)))).toBe(true);
  });

  it("a number of all currencies says so only when it has all of them", async () => {
    const { load, filter, tile } = await setup();
    await load();
    const named = async (filters: FieldFilters) => {
      await filter({ ...YEAR, ...filters });
      return tile(1).refText;
    };
    expect(await named({})).toBe("all currencies");
    expect(await named({ currency: is("eq", "JPY") })).toBe("JPY");
    expect(await named({ country: is("eq", "US") })).toBe("USD");
    // Those of the most rows first. One of them has no rows this year.
    const some = ["USD", "EUR", "GBP"].flatMap((code) => is("eq", code));
    expect(await named({ currency: some })).toBe("EUR, USD");
    // Two of three by another filter: of these rows there are no others.
    expect(await named({ country: is("eq", "DE") })).toBe("all currencies");
    // None of them at all.
    expect([await named({ currency: is("eq", "CHF") }), tile(1).text]).toEqual(["CHF", "0"]);
  });

  it("many or long names are left out", async () => {
    const codes = ["EUR", "USD", "JPY", "GBP", "CHF"];
    const own = await openSales(
      codes.map((currency, id) => ({ ...rows[0]!, id, currency }) as unknown as Row),
    );
    const { load, tile } = await setup(
      {},
      { from: own, filters: { currency: codes.slice(1).flatMap((code) => is("eq", code)) } },
    );
    await load();
    expect([tile(1).text, tile(1).refText]).toEqual(["4", ""]);
  });

  it("the line above the tiles goes once it is known that it has nothing to say", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const own = await openSales(rows.filter((row) => row.currency === "EUR"));
    const { kpis, load, gate, filter } = await setup(
      { date: "nothing" },
      { from: own, filters: {} },
    );
    expect(kpis.hasHead.value).toBe(true);
    gate.close();
    await load();
    // There may be more currencies yet.
    expect(kpis.hasHead.value).toBe(true);
    gate.open();
    await settle();
    expect(kpis.hasHead.value).toBe(false);
    await filter({ country: is("eq", "nowhere") });
    expect(kpis.hasHead.value).toBe(false);

    // A filter that leaves one of several currencies moves nothing.
    const several = await setup({ date: "nothing" }, { filters: { currency: is("eq", "EUR") } });
    await several.load();
    expect(several.kpis.hasHead.value).toBe(true);
    // A date always has something to say.
    const dated = await setup({ compare: false }, { from: own, filters: {} });
    await dated.load();
    expect([dated.kpis.hasHead.value, dated.kpis.period.value!.text]).toEqual([true, "All time."]);
    // Numbers of rows alone have no currency, which is known without any answer.
    const counts = await setup({ date: "nothing", tiles: [{ total: COUNT }] });
    counts.gate.close();
    await counts.load();
    expect(counts.kpis.hasHead.value).toBe(false);
  });

  it("one currency: no switch and no name for it", async () => {
    const own = await openSales(rows.filter((row) => row.currency === "EUR"));
    const { kpis, load } = await setup({}, { from: own });
    await load();
    expect([kpis.switches.value, kpis.tiles.value.map((one) => one.refText)]).toEqual([
      [],
      ["", "", "", ""],
    ]);
  });
});

describe("before the table knows its fields", () => {
  it("the tiles the page has written, all of them loading; with the fields the same ones go on", async () => {
    const tiles: KpiTile[] = [
      ...TILES,
      { total: "secret" },
      // The same total once more, for its target.
      { total: "revenue", label: "Plan", target: () => 1 },
    ];
    const { kpis, load, sent } = await setup({ tiles, total: "fee" });
    const early = kpis.tiles.value;
    expect(
      early.map(({ label, asked, column, isChosen }) => [label, asked, column, isChosen]),
    ).toEqual([
      ["", "revenue", undefined, false],
      ["Sales", COUNT, undefined, false],
      ["", TILES[2]!.total, undefined, false],
      ["", "fee", undefined, true],
      ["", "secret", undefined, false],
      ["Plan", "revenue", undefined, false],
    ]);
    for (const { text, exact, refText, change, line, value, loading } of early) {
      expect([text, exact, refText, change, line, value]).toEqual([
        "",
        "",
        "",
        undefined,
        undefined,
        null,
      ]);
      expect(loading).toEqual({ number: true, change: true, line: true });
    }
    expect([kpis.hasLines.value, kpis.hasNothing.value, kpis.loading.value]).toEqual([
      true,
      false,
      true,
    ]);
    expect([kpis.period.value, kpis.switches.value, kpis.error.value, sent]).toEqual([
      undefined,
      [],
      null,
      [],
    ]);
    const keys = early.map((one) => one.key);
    expect(new Set(keys).size).toBe(tiles.length);

    vi.spyOn(console, "warn").mockImplementation(() => {});
    await load();
    // The one this user may not see goes, and no other changes its key.
    expect(kpis.tiles.value.map((one) => one.key)).toEqual(keys.filter((_, i) => i !== 4));
    expect(kpis.tiles.value.map((one) => one.loading.number)).toEqual(Array(5).fill(false));
  });

  it("a definition that does not load is an error, in the place of all tiles", async () => {
    const { kpis, state } = await setup();
    state.metadataError.value = new Error("no access");
    await settle();
    expect([kpis.error.value?.message, kpis.loading.value, kpis.hasNothing.value]).toEqual([
      "no access",
      false,
      false,
    ]);
    expect([kpis.tiles.value.length, kpis.hasLines.value]).toEqual([TILES.length, true]);
  });

  it("a table without a grouping has no tiles", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { kpis, load } = await setup({}, { grouping: null });
    expect([kpis.tiles.value, kpis.hasLines.value]).toEqual([[], false]);
    await load();
    expect([kpis.tiles.value, kpis.loading.value]).toEqual([[], false]);
  });
});

describe("answers that come late or fail", () => {
  it("the number first; what is compared and the line keep their places", async () => {
    const { kpis, load, gate, sent, tile } = await setup();
    gate.close();
    await load();
    expect(kpis.tiles.value.map((one) => [one.label !== "", one.text, one.loading.number])).toEqual(
      TILES.map(() => [true, "", true]),
    );
    const isBefore = (query: AggregateQuery) => {
      const filter = JSON.stringify(query.filter);
      return filter.includes(String(at(LAST.to))) || groupsOf(query).startsWith("by_month");
    };
    let i = 0;
    for (const isLater of sent.map(({ query }) => isBefore(query))) {
      if (isLater) i++;
      else gate.answer(i);
    }
    await settle();
    expect([tile(0).text !== "", tile(0).change, tile(0).line]).toEqual([
      true,
      undefined,
      undefined,
    ]);
    expect(tile(0).loading).toEqual({ number: false, change: true, line: true });
    expect([kpis.loading.value, kpis.outdated.value]).toEqual([false, false]);
    gate.open();
    await settle();
    expect(tile(0).loading).toEqual({ number: false, change: false, line: false });
    expect([!!tile(0).change, !!tile(0).line]).toEqual([true, true]);
  });

  it.each(["first", "last"])(
    "an old answer never stands beside a new one: %s one first",
    async (which) => {
      const { kpis, load, gate, state, tile } = await setup();
      await load();
      const old = tile(1);
      gate.close();
      state.filters.value = { ...YEAR, country: is("eq", "FR") };
      state.grouped.settle();
      await settle();
      expect([kpis.outdated.value, tile(1).text, tile(1).change]).toEqual([
        true,
        old.text,
        old.change,
      ]);
      // And on to the next filter, before anything has come.
      state.filters.value = { ...YEAR, country: is("eq", "US") };
      state.grouped.settle();
      await settle();
      while (gate.held() > 0) {
        gate.answer(which === "first" ? 0 : gate.held() - 1);
        await settle();
        const { value, before } = tile(1);
        const country = value === old.value ? undefined : "US";
        const own = rows.filter((row) => !country || row.country === country);
        expect(value).toBe(own.filter(inRange(THIS)).length);
        expect([null, own.filter(inRange(LAST)).length]).toContain(before);
      }
      expect([kpis.outdated.value, tile(1).change !== undefined]).toEqual([false, true]);
    },
  );

  it("a silent refresh changes all at once, and one that fails nothing", async () => {
    const { kpis, load, gate, state, tile } = await setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await load();
    const before = kpis.tiles.value;
    gate.close();
    void state.query({ silent: true });
    await settle();
    expect(gate.held()).toBeGreaterThan(3);
    while (gate.held() > 1) {
      gate.answer(0);
      await settle();
      expect([kpis.loading.value, tile(0).loading.change, tile(0).change?.text]).toEqual([
        false,
        false,
        before[0]!.change!.text,
      ]);
    }
    gate.open();
    await settle();
    gate.fail(new Error("away"));
    void state.query({ silent: true });
    await settle();
    expect([kpis.error.value, tile(0).text, tile(0).change?.text]).toEqual([
      null,
      before[0]!.text,
      before[0]!.change!.text,
    ]);
  });

  it("after a silent refresh that has failed another comparison asks again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { kpis, load, gate, state, live, tile } = await setup(
      {},
      { filters: { soldAt: is("eq", "month") } },
    );
    await load();
    const year = [kpis.period.value!.note, tile(0).change!.text];
    gate.fail(new Error("away"));
    void state.query({ silent: true });
    await settle();
    gate.fail(null);
    live.value = { ...live.value, compare: "before" };
    await nextTick();
    // The user waits for it.
    expect(kpis.loading.value).toBe(true);
    await settle();
    const before = [kpis.period.value!.note, tile(0).change!.text];
    expect([before[0] === year[0], before[1] === year[1]]).toEqual([false, false]);
    expect([kpis.loading.value, tile(0).loading]).toEqual([
      false,
      { number: false, change: false, line: false },
    ]);
    live.value = { ...live.value, compare: false };
    await settle();
    expect([kpis.period.value!.note, tile(0).change]).toEqual(["", undefined]);
  });

  it("an error, also of a part, and again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { kpis, load, gate, tile } = await setup();
    gate.close();
    await load();
    gate.answer(gate.held() - 1, new Error("away"));
    await settle();
    gate.open();
    await settle();
    expect(kpis.error.value?.message).toBe("away");
    expect(tile(0).text).toBe("");
    kpis.refresh();
    await nextTick();
    expect(kpis.loading.value).toBe(true);
    await settle();
    expect([kpis.error.value, !!tile(0).change]).toEqual([null, true]);
  });

  it("a total this user does not have: the others stay, and it is reported", async () => {
    const { kpis, load, live } = await setup({
      tiles: [{ total: "revenue" }, { total: "secret" }],
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await load();
    expect(kpis.tiles.value.map((one) => one.key)).toEqual(["revenue"]);
    live.value = { ...live.value, tiles: [{ total: "secret" }] };
    await settle();
    expect([kpis.hasNothing.value, kpis.tiles.value]).toEqual([true, []]);
  });

  it("no rows at all: zero for a number of rows, nothing for an amount, and no error", async () => {
    const { kpis, load } = await setup({}, { query: { forceFilters: { id: 0 } } });
    await load();
    expect(kpis.tiles.value.map((one) => one.text)).toEqual(["–", "0", "–", "–"]);
    expect([kpis.error.value, kpis.period.value!.why]).toEqual([null, "nothing"]);
  });

  it("a new tile waits for its number, the others stay", async () => {
    const { kpis, load, live, gate } = await setup({ tiles: TILES.slice(0, 1) });
    await load();
    gate.close();
    live.value = { ...live.value, tiles: TILES };
    await settle();
    expect(kpis.tiles.value.map((one) => one.loading.number)).toEqual([false, true, true, true]);
    gate.open();
    await settle();
    expect(kpis.tiles.value.map((one) => one.loading.number)).toEqual([false, false, false, false]);
  });

  it("stopped, nothing is asked for", async () => {
    const { load, stopKpis, sent } = await setup();
    stopKpis();
    await load();
    expect(sent).toHaveLength(0);
  });
});

it("the zone of the table is that of the periods", async () => {
  const { load, sent } = await setup({}, { query: { timeZone: "America/Los_Angeles" } });
  await load();
  const filters = sent.map(({ query }) => JSON.stringify(query.filter)).join();
  expect(filters).toContain(String(at("2026-01-01T08:00:00Z")));
  expect(filters).toContain(String(at("2025-01-01T08:00:00Z")));
});
