import type { TableDef } from "@atscript/ui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  stopTime,
  type Sales,
} from "../../__tests__/sales-helpers";
import type { Unit } from "../../reactivity";
import { serverWaitOf } from "../server-wait";
import type { ReactiveTableState } from "../types";
import { createTableChart } from "./chart";
import { createTableGroups, type TableGroups } from "./groups";
import { createTableKpis } from "./kpis";
import type { BusyNotePart } from "./search-note";
import { createTableTotals } from "./totals";

let sales: Sales;
let def: TableDef;
beforeAll(async () => {
  sales = await openSales(saleRows());
  def = { ...sales.def, totals: { ...sales.def.totals!, search: false } };
});

const grouping = { by: ["country"], totals: [{ fn: "sum", field: "revenue" }] } as const;
const kpisOf = (state: ReactiveTableState, total = "revenue") =>
  createTableKpis(state, () => ({ tiles: [{ total }, { total: "fee" }], compare: false }));
const chartOf = (state: ReactiveTableState, total = "revenue") =>
  createTableChart(state, () => ({ by: "country", total }));

it("nothing is asked for while a text is searched, and one part says why", async () => {
  const { state, load, sent } = await startSales(sales, { def, grouping });
  const [kpis, chart, groups] = [kpisOf(state), chartOf(state), createTableGroups(state)];
  const totals = createTableTotals(state);
  for (const part of [chart, groups, kpis, totals]) part.start();
  const country = { country: [{ type: "eq" as const, value: ["DE"] }] };
  state.filters.value = country;
  await load();
  const parts = [kpis, chart, groups];
  const notes = () => parts.map((part) => part.searchNote.value);
  expect(notes()).toEqual([undefined, undefined, undefined]);
  const shown = () => [
    kpis.tiles.value.map(({ text }) => text),
    chart.points.value.map(({ label }) => label),
    groups.rows.value.map(({ key }) => key),
  ];
  const before = shown();
  expect(before[0]![0]).toMatch(/\d/);

  sent.length = 0;
  state.searchTerm.value = "tea";
  await nextTick();
  // At once, and at the same time.
  expect(notes()).toEqual(["says", "quiet", "quiet"]);
  expect(totals.searchNote.value).toBe("quiet");
  state.grouped.settle();
  await settle();
  kpis.refresh();
  await groups.refresh();
  await settle();
  expect(sent).toEqual([]);
  expect(kpis.tiles.value.map(({ label, text, loading }) => [label, text, loading.number])).toEqual(
    [
      ["Revenue", "–", false],
      ["Fee", "–", false],
    ],
  );
  expect([chart.points.value, groups.rows.value, groups.total.value]).toEqual([[], [], null]);
  // It is not that nothing was found, and nothing has failed.
  for (const part of [...parts, totals]) {
    expect([part.loading.value, part.error.value]).toEqual([false, null]);
  }
  expect([chart.isEmpty.value, groups.isEmpty.value]).toEqual([false, false]);
  expect(totals.numbers.value.map(({ lines }) => lines.map(({ text }) => text))).toEqual([["–"]]);

  chart.clearSearch();
  await settle();
  expect([state.searchTerm.value, state.filters.value]).toEqual(["", country]);
  expect(notes()).toEqual([undefined, undefined, undefined]);
  expect(shown()).toEqual(before);
});

it("the first one on the page says it; key figures take it over, and give it back", async () => {
  const { state, load, sent } = await startSales(sales, { def, grouping });
  state.searchTerm.value = "tea";
  // Of a total this user does not have: there is nothing on the page.
  const hidden = chartOf(state, "secret");
  const [first, second, kpis] = [chartOf(state), createTableGroups(state), kpisOf(state)];
  hidden.start();
  const stopFirst = first.start();
  second.start();
  await load();
  const notes = () => [first, second, kpis].map((part) => part.searchNote.value);
  expect(notes()).toEqual(["says", "quiet", "quiet"]);
  const stopKpis = kpis.start();
  expect(notes()).toEqual(["quiet", "quiet", "says"]);
  stopKpis();
  expect(notes()).toEqual(["says", "quiet", "quiet"]);
  stopFirst();
  expect(notes()).toEqual(["quiet", "says", "quiet"]);
  expect(sent).toEqual([]);
});

// WHY: markup of an app that does not know the note would take it from the chart below, and nobody said it.
it("own totals say it only where no other part of the page does", async () => {
  const { state, load, sent } = await startSales(sales, { def, grouping });
  const secret = { fn: "sum" as const, field: "secret" };
  // Nothing to total for this user, and nothing to group by.
  const hidden = createTableTotals(state, () => ({ totals: [secret] }));
  const list = createTableTotals(state, () => ({ by: "secret" }));
  const [first, second, chart] = [
    createTableTotals(state),
    createTableTotals(state),
    chartOf(state),
  ];
  for (const part of [hidden, list]) part.start();
  const stopFirst = first.start();
  second.start();
  await load();
  const notes = () => [first, second, chart].map((part) => part.searchNote.value);
  expect(notes()).toEqual([undefined, undefined, undefined]);
  const before = first.numbers.value;
  expect(before[0]!.lines[0]!.text).toMatch(/\d/);

  state.searchTerm.value = "tea";
  await settle();
  sent.length = 0;
  expect(notes()).toEqual(["says", "quiet", "quiet"]);
  const stopChart = chart.start();
  expect(notes()).toEqual(["quiet", "quiet", "says"]);
  stopChart();
  stopFirst();
  expect(notes()).toEqual(["quiet", "says", "quiet"]);
  first.start();
  expect(notes()).toEqual(["quiet", "says", "quiet"]);
  expect(sent).toEqual([]);

  second.clearSearch();
  await settle();
  expect([state.searchTerm.value, notes()]).toEqual(["", [undefined, undefined, undefined]]);
  expect(first.numbers.value).toEqual(before);
});

it("a server that says nothing of it is asked, with the text", async () => {
  const { state, load, sent } = await startSales(sales, { grouping });
  const chart = chartOf(state);
  chart.start();
  state.searchTerm.value = "tea";
  await load();
  expect(chart.searchNote.value).toBeUndefined();
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every(({ query }) => query.controls.$search === "tea")).toBe(true);
});

// WHY: tiles and charts only turned pale for up to 30 seconds, and nothing said why.
describe("a server that is busy", () => {
  const BUSY = "The server is busy, waiting…";
  afterEach(() => void vi.useRealTimers());

  /** All parts have their numbers; then a filter asks for others, and the server refuses for 6 s. */
  async function refused(create: (state: ReactiveTableState) => (Unit & BusyNotePart)[]) {
    const { state, load } = await startSales(sales, { def, grouping });
    const parts = create(state);
    const stops = parts.map((part) => part.start());
    await load();
    const notes = () => parts.map((part) => part.busyNote.value);
    const none = parts.map(() => "");
    expect(notes()).toEqual(none);
    stopTime();
    const { aggregate } = state.grouped;
    state.grouped.aggregate = () =>
      Promise.reject(
        Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 6 } }] }),
      );
    state.filters.value = { country: [{ type: "eq", value: ["DE"] }] };
    state.grouped.settle();
    await vi.advanceTimersByTimeAsync(1900);
    expect(notes()).toEqual(none);
    await vi.advanceTimersByTimeAsync(500);
    const go = async () => {
      state.grouped.aggregate = aggregate;
      await vi.advanceTimersByTimeAsync(6000);
      expect(notes()).toEqual(none);
    };
    return { state, stops, notes, go };
  }

  it("after two seconds one part says it, key figures first, until the numbers are there", async () => {
    const { stops, notes, go } = await refused((state) => [
      chartOf(state),
      chartOf(state),
      createTableTotals(state),
      kpisOf(state),
    ]);
    expect(notes()).toEqual(["", "", "", BUSY]);
    stops[3]!();
    expect(notes()).toEqual([BUSY, "", "", ""]);
    stops[0]!();
    expect(notes()).toEqual(["", BUSY, "", ""]);
    stops[1]!();
    expect(notes()).toEqual(["", "", BUSY, ""]);
    await go();
  });

  it("groups that wait say it for all, in their note, and nobody else does", async () => {
    let groups!: TableGroups;
    const { notes, go, stops } = await refused((state) => {
      groups = createTableGroups(state);
      const busyNote = groups.note;
      return [kpisOf(state), { ...groups, busyNote }, chartOf(state)];
    });
    expect([notes(), groups.message.value]).toEqual([["", BUSY, ""], BUSY]);
    stops[1]!();
    expect(notes()).toEqual([BUSY, "", ""]);
    await go();
  });

  it("numbers that are there do not say it for others", async () => {
    const { notes, go } = await refused((state) => [
      // Without the filter of its own field it has nothing to wait for.
      createTableChart(state, () => ({ by: "country", total: "revenue", ownFilter: false })),
      createTableChart(state, () => ({ by: "channel", total: "revenue" })),
    ]);
    expect(notes()).toEqual(["", BUSY]);
    await go();
  });

  it("an export alone that waits is no matter of theirs", async () => {
    const { state, load } = await startSales(sales, { def, grouping });
    const chart = chartOf(state);
    chart.start();
    await load();
    stopTime();
    const wait = serverWaitOf(state);
    const { signal } = new AbortController();
    const refuse = () => Promise.reject(Object.assign(new Error("Busy"), { status: 429 }));
    const failed = wait.read(refuse, signal).catch(() => "failed");
    await vi.advanceTimersByTimeAsync(2500);
    expect([wait.isBusy.value, chart.busyNote.value]).toEqual([true, ""]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await failed).toBe("failed");
  });
});
