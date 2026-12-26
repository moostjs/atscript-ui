import type {
  FieldFilters,
  FilterCondition,
  GroupingField,
  GroupingTotal,
  GroupStep,
} from "@atscript/ui-table";
import { chartSlices, totalKey } from "@atscript/ui-table";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Row,
  type Sales,
} from "../../__tests__/sales-helpers";
import { createTableChart, type TableChart } from "./chart";
import { createTableGroups, type TableGroups } from "./groups";
import type { TotalCell } from "./texts";
import { createTableTotals, type TableTotals } from "./totals";

// Many short sessions of a user in random order, with answers that come late, in any order or not
// at all. Whatever is shown and not marked as old must be what the rows themselves add up to.

const SEEDS = 700;
const STEPS = 24;

/** The same numbers for the same seed. */
function createRandom(seed: number) {
  let state = seed * 0x9e3779b1;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (n: number) => Math.floor(next() * n);
  return { below, pick: <T>(list: readonly T[]): T => list[below(list.length)]! };
}
type Random = ReturnType<typeof createRandom>;

const base = saleRows()[0]!;
let nextId = 1;
const createRow = ({ pick, below }: Random): Row => ({
  ...base,
  id: nextId++,
  country: pick(["A", "AB", "B", "BC", "C", "", undefined]),
  channel: pick(["web", "shop"]),
  currency: pick(["EUR", "EUR", "USD"]),
  customerId: below(6),
  soldAt: Date.UTC(2026, below(4), 15),
  score: below(60) === 0 ? -5 : below(20),
  revenue: String(below(400) / 4),
  fee: below(3) === 0 ? undefined : below(500),
});

const contains = (value: string) => [{ type: "contains" as const, value: [value] }];
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
/** What a user filters by. */
const FILTERS: FieldFilters[] = [
  {},
  {},
  { channel: eq("web") },
  { currency: eq("USD") },
  // One currency is left, and the filter does not name it.
  { currency: contains("EU") },
  { currency: contains("US") },
  { country: eq("B") },
  { country: eq("Z") },
  // These limit the charts by these fields as well.
  { country: contains("B") },
  { soldAt: [{ type: "bw", value: ["2026-02", "2026-12"] }], country: eq("AB") },
];
/** `2026-01` to `2026-09` */
const MONTHS = Array.from({ length: 9 }, (_, i) => `2026-0${i + 1}`);
const monthOf = (row: Row) => new Date(row.soldAt).toISOString().slice(0, 7);
/** Which rows a condition means. */
function fits(row: Row, field: string, { type, value: [a, b] }: FilterCondition): boolean {
  const own = field === "soldAt" ? monthOf(row) : row[field];
  if (type === "null") return own === undefined;
  if (type === "regex") return own === "";
  if (type === "eq") return own === a;
  if (type === "bw") return own >= a! && own <= b!;
  return own?.includes(a);
}
const isIncluded = (row: Row, filters: FieldFilters): boolean =>
  Object.entries(filters).every(
    ([field, conditions]) =>
      conditions.length === 0 || conditions.some((one) => fits(row, field, one)),
  );
const isChoice = (conditions: FilterCondition[]) =>
  conditions.every(({ type }) => type !== "contains" && type !== "bw");
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const COUNT = { fn: "count", field: "*" } as const;
const SCORE = { fn: "sum", field: "score" } as const;
const REVENUE = { fn: "sum", field: "revenue" } as const;
const FEE = { fn: "max", field: "fee" } as const;
const TOTALS: GroupingTotal[][] = [[COUNT], [COUNT, REVENUE], [REVENUE, SCORE], [FEE, REVENUE]];
const LEVELS: GroupingField[][] = [
  [{ field: "country" }],
  [{ field: "country" }, { field: "channel" }],
  [{ field: "country" }, { field: "currency" }, { field: "customerId" }],
  [{ field: "customerId" }, { field: "soldAt", period: "month" }],
  [{ field: "currency" }, { field: "country" }],
  [],
];

// ── What the rows say ────────────────────────────────────────

const valueOf = (row: Row, { field, period }: GroupingField): string | number | null =>
  period ? `${new Date(row[field]).toISOString().slice(0, 7)}-01` : (row[field] ?? null);
const isIn = (row: Row, path: readonly GroupStep[]) =>
  path.every((step) => valueOf(row, step) === step.value);

function totalOf(rows: Row[], { fn, field }: GroupingTotal): number | null {
  if (fn === "count") return rows.length;
  const values = rows.flatMap((r) => (r[field] === undefined ? [] : [Number(r[field])]));
  if (values.length === 0) return null;
  return fn === "max" ? Math.max(...values) : values.reduce((sum, value) => sum + value, 0);
}
const hasCurrency = ({ field }: GroupingTotal) => field === "revenue" || field === "fee";

/** `sum(revenue): EUR 12, USD 3`, a text per total. */
const expectedCells = (rows: Row[], totals: readonly GroupingTotal[]): string[] =>
  totals.map((total) => {
    const codes = hasCurrency(total) ? ["EUR", "USD"] : [""];
    const texts = codes.flatMap((code) => {
      const value = totalOf(code ? rows.filter((r) => r.currency === code) : rows, total);
      return value === null ? [] : [`${code} ${value}`];
    });
    return `${totalKey(total)}: ${texts.join(", ")}`;
  });
const shownCells = (cells: readonly TotalCell[]): string[] =>
  cells.map(({ key, lines }) => {
    const texts = lines.flatMap(({ entry }) =>
      (entry?.value ?? null) === null
        ? []
        : [`${(entry!.refs?.currency as string) ?? ""} ${Number(entry!.value)}`],
    );
    return `${key}: ${texts.join(", ")}`;
  });

const compare = (a: string | number | null, b: string | number | null): number =>
  a === b ? 0 : a === null ? -1 : b === null ? 1 : a < b ? -1 : 1;

const isShown = (unit: TableTotals | TableGroups | TableChart) =>
  !unit.outdated.value && !unit.error.value;

// ── One session ──────────────────────────────────────────────

async function play(seed: number): Promise<void> {
  const random = createRandom(seed);
  const { below, pick } = random;
  // Now and then the same in every month: a level trend at the edge of the axis.
  const rows: Row[] =
    seed % 8 === 0
      ? MONTHS.map((_, i) => ({ ...createRow(random), soldAt: Date.UTC(2026, i, 15), score: 10 }))
      : Array.from({ length: 8 + below(40) }, () => createRow(random));
  const sales: Sales = await openSales(rows);
  const pageSize = 1 + below(4);
  const chartOptions = { by: "country", ownFilter: false, limit: 3, totals: [REVENUE] };
  const isHeld = ref(false);
  const { state, stop, gate, sent, load } = await startSales(sales, {
    query: { blockQuery: () => isHeld.value },
    grouping: { by: pick(LEVELS), totals: pick(TOTALS) },
  });
  const groups = createTableGroups(state, () => ({ pageSize }));
  const numbers = createTableTotals(state);
  const chart = createTableTotals(state, () => chartOptions);
  const bars = createTableChart(state, () => ({ by: "country", total: REVENUE, limit: 3 }));
  const columns = createTableChart(state, () => ({ by: "soldAt", total: SCORE, trend: true }));
  const donut = createTableChart(state, () => ({
    by: "customerId",
    total: SCORE,
    type: "donut",
    limit: 3,
  }));
  const charts = [bars, columns, donut];
  const units = [groups, numbers, chart, ...charts];
  let stops = units.map((unit) => unit.start());

  const log: string[] = [];
  let before = FILTERS[0]!;
  /** What limits the chart by a field beside the filters on other fields. */
  let limits: FieldFilters = {};
  /** The currency the user has switched to. */
  let currency: string | undefined;
  /** Filters of a link, and nobody has changed one since. */
  let isAsLinked = true;
  let isStarted = false;
  /** The filter still waits for the user to stop typing. */
  let isTyping = false;
  /** Rows came in that the numbers need not know of yet. */
  let isDirty = false;
  /** How many requests there were when the table was held back. */
  let sentBefore = 0;

  // ── Checks ──

  const tell = (what: string) => `seed ${seed}, ${what}\n${log.join("\n")}`;
  const inScope = () => rows.filter((row) => isIncluded(row, state.filters.value));
  /** The rows of a chart by `field`. */
  const inChart = (field: string, own = limits[field] ?? []) =>
    rows.filter((row) => isIncluded(row, { ...state.filters.value, [field]: own }));

  function checkRows(isAtRest: boolean): void {
    const { by, totals, sort } = state.grouping.value!;
    const scope = inScope();
    const places = new Map<string, { path: readonly GroupStep[]; values: any[]; note?: string }>();
    for (const row of groups.rows.value) {
      const path = row.kind === "group" ? row.path.slice(0, -1) : row.path;
      const place = JSON.stringify(path);
      const level = places.get(place) ?? { path, values: [] };
      places.set(place, level);
      if (row.kind !== "group") {
        level.note = row.kind;
        if (isAtRest && row.kind === "more") expect(row.loading, tell("more")).toBe(false);
        continue;
      }
      level.values.push(row.value);
      if (isAtRest) expect([row.outdated, row.loading], tell(row.pathText)).toEqual([false, false]);
      if (row.outdated) continue;
      const own = scope.filter((r) => isIn(r, row.path));
      expect(shownCells(row.cells), tell(`group ${row.pathText}`)).toEqual(
        expectedCells(own, totals),
      );
    }
    if (!isAtRest || groups.error.value || by.length === 0) return;
    expect(places.size > 0, tell("no groups")).toBe(scope.length > 0);
    for (const { path, values, note } of places.values()) {
      const here = scope.filter((r) => isIn(r, path));
      const level = by[path.length]!;
      const all = [...new Set(here.map((r) => valueOf(r, level)))].toSorted(compare);
      const { total, direction = "asc" } = sort ?? {};
      const sign = direction === "desc" ? -1 : 1;
      const isOne =
        path.some((step) => step.field === "currency") ||
        new Set(scope.map((r) => r.currency)).size === 1;
      if (!total) all.sort((a, b) => sign * compare(a, b));
      else if (!hasCurrency(total) || isOne) {
        const valueIn = (value: unknown) =>
          totalOf(
            here.filter((r) => valueOf(r, level) === value),
            total,
          )!;
        all.sort((a, b) => sign * (valueIn(a) - valueIn(b)) || compare(a, b));
      }
      const where = tell(`the level in ${JSON.stringify(path)}`);
      expect(values, where).toEqual(all.slice(0, values.length));
      if (note === "failed") continue;
      expect(note === "more", where).toBe(values.length < all.length);
      expect(values.length, where).toBeGreaterThanOrEqual(Math.min(pageSize, all.length));
    }
  }

  function checkTotals(isAtRest: boolean): void {
    const { totals } = state.grouping.value!;
    const scope = inScope();
    if (isAtRest) {
      const marks = units.map((unit) => [unit.loading.value, unit.outdated.value]);
      expect(marks, tell("at rest")).toEqual(units.map(() => [false, false]));
    }
    if (isShown(groups) && groups.total.value) {
      const shown = shownCells(groups.total.value.cells);
      expect(shown, tell("the line")).toEqual(expectedCells(scope, totals));
    }
    if (isShown(numbers) && numbers.rows.value.length > 0) {
      const shown = shownCells(numbers.rows.value[0]!.cells);
      expect(shown, tell("the numbers")).toEqual(expectedCells(scope, totals));
    }
    if (isShown(chart) && !chart.loading.value) {
      const all = inChart("country", []);
      const names = [...new Set(all.map((r) => (r.country as string) ?? null))].toSorted(compare);
      const bars = names.slice(0, 3).map((name) => [
        name,
        expectedCells(
          all.filter((r) => (r.country ?? null) === name),
          [REVENUE],
        ),
      ]);
      const shown = chart.rows.value.map((row) => [row.value, shownCells(row.cells)]);
      expect(shown, tell("the chart")).toEqual(bars);
      expect(chart.more.value, tell("the chart")).toBe(names.length > 3);
    }
  }

  function checkBars(isAtRest: boolean): void {
    if (!isShown(bars) || bars.loading.value) return;
    const scope = inChart("country");
    const countOf = (code: string) => scope.filter((r) => r.currency === code).length;
    const codes = ["EUR", "USD"].filter(countOf).toSorted((a, b) => countOf(b) - countOf(a));
    if (isAtRest) expect(bars.isEmpty.value, tell("bars")).toBe(codes.length === 0);
    if (codes.length === 0) return expect(bars.points.value, tell("bars")).toEqual([]);
    const refs = bars.refs.value.map((one) => one.value);
    expect(refs, tell("currencies")).toEqual(codes);
    const shown = bars.ref.value!;
    expect(codes, tell("the currency")).toContain(shown);
    if (!isStarted && isAsLinked && !currency) {
      const linked = isChoice(state.filters.value.country ?? []) ? inScope() : [];
      const its = (code: string) => linked.filter((r) => r.currency === code).length;
      const [best] = codes.toSorted((a, b) => its(b) - its(a) || compare(a, b));
      const first = its(best!) > 0 ? best : codes[0];
      expect(shown, tell("the first currency")).toBe(first);
    }
    isStarted = true;
    if (currency && codes.includes(currency)) expect(shown, tell("the currency")).toBe(currency);
    const own = scope.filter((r) => r.currency === shown);
    const sums = [...new Set(own.map((r) => valueOf(r, { field: "country" })))]
      .toSorted(compare)
      .map((name) => {
        const its = own.filter((r) => valueOf(r, { field: "country" }) === name);
        return { name, size: totalOf(its, REVENUE)! };
      })
      .toSorted((a, b) => b.size - a.size);
    const chosen = state.filters.value.country ?? [];
    const expected: unknown[] = sums.slice(0, sums.length > 4 ? 3 : 4).map(({ name, size }) => {
      const row = { country: name ?? undefined };
      const isIn = isChoice(chosen) && chosen.some((one) => fits(row, "country", one));
      return [name, size, isIn];
    });
    if (sums.length > 4) {
      expected.push([undefined, sums.slice(3).reduce((sum, { size }) => sum + size, 0), false]);
    }
    const points = bars.points.value.map((p) => [p.value, p.size, p.isChosen]);
    expect(points, tell(`bars in ${shown}`)).toEqual(expected);
  }

  function checkColumns(): void {
    if (!isShown(columns) || columns.loading.value) return;
    const scope = inChart("soldAt");
    const months = scope.map(monthOf).toSorted();
    const chosen = state.filters.value.soldAt ?? [];
    const expected = MONTHS.slice(
      MONTHS.indexOf(months[0]!),
      MONTHS.indexOf(months.at(-1)!) + 1,
    ).map((month) => [
      `${month}-01`,
      totalOf(
        scope.filter((r) => monthOf(r) === month),
        SCORE,
      ) ?? 0,
      chosen.some(({ type, value }) => type === "eq" && value[0] === month),
    ]);
    const points = columns.points.value.map((p) => [p.value, p.size, p.isChosen]);
    expect(points, tell("columns")).toEqual(months.length > 0 ? expected : []);
    const sizes = expected.map(([, size]) => size as number);
    const { trend } = columns;
    if (months.length === 0 || sizes.length < 3) {
      return expect(trend.value, tell("trend")).toBeUndefined();
    }
    const x = (sizes.length - 1) / 2;
    const y = sizes.reduce((a, b) => a + b, 0) / sizes.length;
    const up = sizes.reduce((all, size, i) => all + (i - x) * (size - y), 0);
    const across = sizes.reduce((all, _, i) => all + (i - x) ** 2, 0);
    const { from, to, perStep } = trend.value!;
    expect(perStep, tell("trend")).toBeCloseTo(up / across, 9);
    for (const place of [from.x, from.y, to.x, to.y]) {
      expect(place >= 0 && place <= 100, tell(`an end of the trend at ${place}`)).toBe(true);
    }
    if (new Set(sizes).size === 1) {
      const middle = 50 / sizes.length;
      expect(from.x, tell("a level trend")).toBeCloseTo(middle, 3);
      expect(to, tell("a level trend")).toEqual({ x: expect.closeTo(100 - middle, 3), y: from.y });
    }
  }

  function checkDonut(): void {
    if (!isShown(donut) || donut.loading.value) return;
    const scope = inChart("customerId");
    const points = donut.points.value;
    const sums = [0, 1, 2, 3, 4, 5].flatMap((id) => {
      const its = scope.filter((r) => r.customerId === id);
      return its.length > 0 ? [totalOf(its, SCORE)!] : [];
    });
    sums.sort((a, b) => b - a);
    const rest = sums.length > 4 ? [sums.slice(3).reduce((a, b) => a + b, 0)] : [];
    const sizes = [...sums.slice(0, rest.length > 0 ? 3 : 4), ...rest];
    expect(
      points.map((p) => p.size),
      tell("donut"),
    ).toEqual(sizes);
    const whole = sizes.reduce((a, b) => a + b, 0);
    const hasParts = whole > 0 && sizes.every((size) => size >= 0);
    // Before the first numbers it is what it is to be.
    if (scope.length > 0) expect(donut.type.value, tell("type")).toBe(hasParts ? "donut" : "bars");
    expect(donut.whole.value?.value, tell("whole")).toBe(hasParts ? whole : undefined);
    if (!hasParts) return;
    const parts = points.reduce((all, { part }) => all + part!, 0);
    expect(parts, tell("parts")).toBeCloseTo(100, 9);
    expect(chartSlices(points, 0.6).at(-1)!.to, tell("slices")).toBe(360);
  }

  function check(isAtRest: boolean): void {
    if (isHeld.value) {
      expect(sent, tell("held back")).toHaveLength(sentBefore);
      const marks = units.map((unit) => unit.loading.value || unit.outdated.value);
      expect(marks, tell("held back")).toEqual(units.map(() => false));
      return;
    }
    if (isDirty || isTyping) return;
    checkRows(isAtRest);
    checkTotals(isAtRest);
    checkBars(isAtRest);
    checkColumns();
    checkDonut();
  }

  /** All answers have come and nobody types. */
  async function rest(): Promise<void> {
    isHeld.value = false;
    await nextTick();
    stopTyping();
    gate.open();
    for (let quiet = 0, count = -1; quiet < 2; quiet = sent.length === count ? quiet + 1 : 0) {
      count = sent.length;
      await settle();
    }
  }

  // ── What a user does ──

  const setFilter = (next: FieldFilters) => {
    const now = state.filters.value;
    if (next !== now) isTyping = true;
    isAsLinked = false;
    before = now;
    for (const field of ["country", "soldAt", "customerId"]) {
      const own = next[field] ?? [];
      if (!isSame(own, now[field] ?? [])) limits = { ...limits, [field]: isChoice(own) ? [] : own };
    }
    state.filters.value = next;
  };
  /** A click on a point, or a choice taken back. */
  const inOneChart = (act: (one: TableChart) => void) => {
    const now = state.filters.value;
    act(pick(charts));
    if (state.filters.value === now) return;
    isAsLinked = false;
    // A change that still waits goes along.
    isTyping = false;
    before = now;
  };
  const click = (one: TableChart): void => {
    const points = one.points.value.filter((p) => p.canChoose);
    if (points.length === 0) return;
    const field = one === bars ? "country" : one === columns ? "soldAt" : "customerId";
    const point = pick(points);
    const now = state.filters.value[field] ?? [];
    const row = {
      country: point.value ?? undefined,
      soldAt: Date.parse(String(point.value)),
      customerId: point.value,
    };
    const isTakenBack =
      now.length === 1 && isChoice(now) && point.isChosen && fits(row, field, now[0]!);
    one.choose(point);
    const next = state.filters.value[field] ?? [];
    if (isTakenBack) return expect(next, tell("taken back")).toEqual(limits[field] ?? []);
    expect([next.length, fits(row, field, next[0]!)], tell("chosen")).toEqual([1, true]);
  };
  const setGrouping = (next: object) => {
    // It takes a filter along that still waits.
    state.grouping.value = { ...state.grouping.value!, ...next };
  };
  const noteRows = () => groups.rows.value.filter((row) => row.kind !== "group");
  const answer = (error?: Error) => gate.held() > 0 && gate.answer(below(gate.held()), error);
  const stopTyping = () => {
    vi.advanceTimersByTime(500);
    isTyping = false;
  };
  const actions: Record<string, () => unknown> = {
    filter: () => setFilter(pick(FILTERS)),
    "filter back": () => setFilter(before),
    "filter at once": async () => {
      setFilter(pick(FILTERS));
      await nextTick();
      stopTyping();
    },
    "filter back at once": async () => {
      setFilter(before);
      await nextTick();
      stopTyping();
    },
    "stop typing": stopTyping,
    "type on": () => vi.advanceTimersByTime(200),
    sort: () => groups.sortBy(pick([...state.grouping.value!.totals, "group"])),
    "click a point": () => inOneChart(click),
    "click another": () => inOneChart(click),
    "take the choice back": () => inOneChart((one) => one.clear()),
    "another currency": () => {
      if (bars.refs.value.length === 0) return;
      currency = pick(bars.refs.value).value;
      bars.setRef(currency);
    },
    totals: () => setGrouping({ totals: pick(TOTALS), sort: undefined }),
    levels: () => setGrouping({ by: pick(LEVELS) }),
    toggle: () => groups.rows.value.length > 0 && groups.toggle(pick(groups.rows.value)),
    "toggle one more": () => actions.toggle!(),
    "open all": () => void groups.openAll(),
    "close all": () => groups.closeAll(),
    more: () => noteRows().length > 0 && void groups.loadMore(pick(noteRows())),
    refresh: () => void groups.refresh(),
    "refresh numbers": () => numbers.refresh(),
    query: () => state.query(),
    "silent query": () => state.query({ silent: true }),
    "a sale": async () => {
      const row = createRow(random);
      isDirty = true;
      isAsLinked = false;
      await sales.insert([row]);
      rows.push(row);
    },
    restart: () => {
      for (const end of stops) end();
      stops = units.map((unit) => unit.start());
    },
    "leave and come back": async () => {
      for (const end of stops) end();
      await settle();
      stops = units.map((unit) => unit.start());
    },
    "hold back": () => {
      if (!isHeld.value) sentBefore = sent.length;
      isHeld.value = true;
    },
    "go on": () => {
      // A filter goes along.
      if (isHeld.value) isTyping = false;
      isHeld.value = false;
    },
    answer: () => answer(),
    "another answer": () => answer(),
    "all answers so far": () => {
      while (gate.held() > 0) answer();
    },
    "an error": () => answer(new Error("down")),
    rest: async () => {
      await rest();
      gate.close();
      check(true);
    },
  };
  // After a sale nothing is certain until the last refresh.
  const names = Object.keys(actions).filter((name) => name !== "a sale" || seed % 4 === 0);

  gate.close();
  if (seed % 2 === 0) {
    setFilter(pick(FILTERS));
    isTyping = false;
    isAsLinked = true;
    log.push(`a link: ${JSON.stringify(state.filters.value)}`);
  }
  await load();
  for (let i = 0; i < STEPS; i++) {
    const name = pick(names);
    log.push(name);
    await actions[name]!();
    if (/filter|click|choice/.test(name)) log.push(`  = ${JSON.stringify(state.filters.value)}`);
    await settle();
    check(false);
  }
  log.push("the end");
  await rest();
  check(true);
  log.push("a last refresh");
  state.query({ silent: groups.error.value === null && below(2) === 0 });
  await rest();
  isDirty = false;
  check(true);
  const failed = units.filter((unit) => unit.error.value);
  expect(failed, tell("errors")).toEqual([]);

  for (const end of stops) end();
  stop();
}

beforeEach(() => {
  // The database tells of each table.
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it(`${SEEDS} random sessions show no number that the rows do not add up to`, async () => {
  const failures: string[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    try {
      await play(seed);
    } catch (error) {
      failures.push((error as Error).message);
    }
    vi.clearAllTimers();
  }
  expect(failures.length, failures.slice(0, 3).join("\n\n")).toBe(0);
}, 60_000);
