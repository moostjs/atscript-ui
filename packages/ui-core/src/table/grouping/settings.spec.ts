import type { TableGrouping, TableGroupingInput } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { openSales, saleRows, settle, startSales, type Sales } from "../../__tests__/sales-helpers";
import { createConfigDraft } from "../config-draft";
import { createTableGroups } from "./groups";
import { createGroupingLists, groupingListsOf } from "./lists";

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});

const COUNT = { fn: "count" as const, field: "*" };
const SCORE = { fn: "sum" as const, field: "score" };
const AVG = { fn: "avg" as const, field: "score" };

async function table(grouping: TableGroupingInput) {
  const { state, load } = await startSales(sales, { grouping });
  await load();
  return state;
}
const levelsOf = (grouping: TableGrouping | null) =>
  grouping!.by.map(({ field, period }) => (period ? `${field}:${period}` : field));

const totalsOf = (grouping: TableGrouping | null) =>
  grouping!.totals.map(({ fn, field }) => `${fn}(${field})`);
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

describe("the levels", () => {
  const start = { by: ["country", { field: "soldAt", period: "year" as const }], totals: [COUNT] };

  it("have their place and the free periods, and keep their ids", async () => {
    const state = await table(start);
    const { levels, pathText } = groupingListsOf(state);
    expect(groupingListsOf(state).levels).toBe(levels);
    const [country, soldAt] = levels.rows.value;
    expect(country).toMatchObject({
      id: "country",
      index: 1,
      periods: [],
      canMoveUp: false,
      canMoveDown: true,
    });
    expect(soldAt).toMatchObject({ periodText: "Year", canMoveUp: true, canMoveDown: false });
    expect(soldAt!.periods.map((p) => p.label)).toEqual(["Day", "Month", "Year"]);
    expect(pathText.value).toBe("Country › Year");

    expect(levels.add("soldAt")).toBe("soldAt#2");
    expect(levelsOf(state.grouping.value)).toEqual(["country", "soldAt:year", "soldAt:month"]);
    expect(levels.rows.value[1]!.periods.map((p) => p.value)).toEqual(["day", "year"]);
    levels.setPeriod("soldAt", "month");
    expect(levelsOf(state.grouping.value)[1]).toBe("soldAt:year");
    levels.setPeriod("soldAt", "day");
    levels.move("soldAt#2", -1);
    expect(ids(levels.rows.value)).toEqual(["country", "soldAt#2", "soldAt"]);
    expect(levelsOf(state.grouping.value)).toEqual(["country", "soldAt:month", "soldAt:day"]);
    levels.move("country", -1);
    levels.reorder("soldAt", "country", "before");
    expect(ids(levels.rows.value)).toEqual(["soldAt", "country", "soldAt#2"]);

    // Written from elsewhere: matched by what they are.
    const { by } = state.grouping.value!;
    state.grouping.value = { ...state.grouping.value!, by: [by[2]!, by[0]!] };
    expect(ids(levels.rows.value)).toEqual(["soldAt#2", "soldAt"]);
  });

  it("removing gives the row for the focus", async () => {
    const state = await table({ by: ["country", "channel", "soldAt"], totals: [COUNT] });
    const { levels } = groupingListsOf(state);
    expect(levels.remove("country")).toBe("channel");
    expect(levels.remove("soldAt")).toBe("channel");
    expect(levels.remove("channel")).toBeNull();
    expect(levels.remove("channel")).toBeNull();
    expect(state.grouping.value!.by).toEqual([]);
  });

  it("offers what is left, new fields first, and searches in it", async () => {
    const state = await table(start);
    const { levels } = groupingListsOf(state);
    const offered = () =>
      levels.addable.value.map(({ field, again }) => (again ? `${field} again` : field));
    expect(offered()).not.toContain("country");
    expect(offered().at(-1)).toBe("soldAt again");
    levels.search.value = " CHAN ";
    expect(offered()).toEqual(["channel"]);
    levels.search.value = "nothing";
    expect([offered(), levels.canAdd.value]).toEqual([[], true]);
    levels.search.value = "";
    levels.add("soldAt");
    levels.add("soldAt");
    expect(offered()).not.toContain("soldAt again");
    expect(levels.add("soldAt")).toBeNull();
    expect(state.grouping.value!.by).toHaveLength(4);
  });
});

describe("the totals", () => {
  it("a row is a column: its functions, past those that are taken", async () => {
    const state = await table({ by: [], totals: [AVG, SCORE, COUNT] });
    const { totals } = groupingListsOf(state);
    const [avg, sum, rows] = totals.rows.value;
    expect(avg).toMatchObject({ id: "score", key: "avg(score)", word: "Average", fn: "Average" });
    expect(avg!.fns.map(({ value, checked, taken }) => [value, checked, taken])).toEqual([
      ["sum", false, true],
      ["avg", true, false],
      ["min", false, false],
      ["max", false, false],
      ["count", false, false],
      ["countDistinct", false, false],
    ]);
    expect([avg!.previous?.word, avg!.next?.label]).toEqual(["Different", "Minimum"]);
    // With two columns a sum says so.
    expect(sum).toMatchObject({ id: "score#2", fn: "Sum", index: 2 });
    expect(rows).toMatchObject({ id: "*", word: "Count", fn: "", next: undefined });
    expect(rows!.canAddAnother).toBe(false);
    expect(totals.words.value).toEqual([
      "Sum",
      "Average",
      "Minimum",
      "Maximum",
      "Count",
      "Different",
    ]);
  });

  it("steps round, takes the sort along, and drops it with its total", async () => {
    const state = await table({
      by: ["country"],
      totals: [SCORE, AVG, COUNT],
      sort: { total: AVG, direction: "asc" },
    });
    const { totals, sort } = groupingListsOf(state);
    expect(sort.by.value).toBe("score#2");
    totals.step("score#2", -1);
    expect(totalsOf(state.grouping.value)).toEqual([
      "sum(score)",
      "countDistinct(score)",
      "count(*)",
    ]);
    expect(state.grouping.value!.sort).toEqual({
      total: { fn: "countDistinct", field: "score" },
      direction: "asc",
    });
    expect([sort.by.value, sort.direction.value]).toEqual(["score#2", "asc"]);
    totals.step("score#2", 1);
    expect(totalsOf(state.grouping.value)[1]).toBe("avg(score)");
    // Another total, and one that is taken.
    totals.setFn("score", "max");
    totals.setFn("score", "avg");
    totals.step("*", 1);
    expect(totalsOf(state.grouping.value)).toEqual(["max(score)", "avg(score)", "count(*)"]);
    expect(sort.by.value).toBe("score#2");
    expect(totals.remove("score#2")).toBe("*");
    expect(state.grouping.value!.sort).toBeUndefined();
    expect([sort.by.value, sort.direction.value]).toEqual(["group", "asc"]);
  });

  it("adds the usual function, then the next free one, next to its field", async () => {
    const state = await table({ by: [], totals: [SCORE, COUNT] });
    const { totals } = groupingListsOf(state);
    const again = () => totals.addable.value.filter((one) => one.again).map(({ field }) => field);
    expect(again()).toEqual(["score"]);
    expect(totals.add("weight")).toBe("weight");
    expect(totals.add("score")).toBe("score#2");
    expect(totals.addAnother("score")).toBe("score#3");
    expect(totals.addAnother("*")).toBeNull();
    expect(totalsOf(state.grouping.value)).toEqual([
      "sum(score)",
      "avg(score)",
      "min(score)",
      "count(*)",
      "sum(weight)",
    ]);
    totals.remove("score");
    totals.add("score");
    expect(totalsOf(state.grouping.value).slice(0, 3)).toEqual([
      "avg(score)",
      "min(score)",
      "sum(score)",
    ]);
    for (let n = 0; n < 3; n++) totals.add("score");
    expect([totals.add("score"), again()]).toEqual([null, ["weight"]]);
  });

  it("without totals the usual ones come back", async () => {
    const state = await table({ by: [], totals: [] });
    const { totals } = groupingListsOf(state);
    expect(totals.rows.value).toEqual([]);
    totals.addUsual();
    expect(totalsOf(state.grouping.value)).toEqual(
      state.grouped.offered.value.defaults.map(({ fn, field }) => `${fn}(${field})`),
    );
  });

  it("the arrow keys step and move, and nothing else is taken", async () => {
    const state = await table({ by: [], totals: [SCORE, COUNT] });
    const { totals } = groupingListsOf(state);
    const press = (key: string, init?: KeyboardEventInit) =>
      new KeyboardEvent("keydown", { key, cancelable: true, ...init });
    const word = document.createElement("button");
    word.addEventListener("keydown", (event) => totals.onWordKeydown("score", event));
    document.body.append(word);
    const send = (event: KeyboardEvent) => {
      word.dispatchEvent(event);
      return [event.defaultPrevented, totalsOf(state.grouping.value)[0]];
    };
    expect(send(press("ArrowRight"))).toEqual([true, "avg(score)"]);
    expect(send(press("ArrowDown"))).toEqual([false, "avg(score)"]);
    expect(send(press("ArrowRight", { metaKey: true }))).toEqual([false, "avg(score)"]);
    // From right to left the next one stands on the left.
    word.style.direction = "rtl";
    expect(send(press("ArrowLeft"))).toEqual([true, "min(score)"]);
    expect(send(press("ArrowRight"))).toEqual([true, "avg(score)"]);
    word.remove();
    totals.onGripKeydown("score", press("ArrowDown"));
    expect(totalsOf(state.grouping.value)).toEqual(["count(*)", "avg(score)"]);
  });
});

describe("what a screen reader hears", () => {
  it("the last change, in the words of now, until something else changes the list", async () => {
    const state = await table({ by: ["country"], totals: [SCORE, COUNT] });
    const { levels, totals, message } = groupingListsOf(state);
    expect(message.value).toBe("");
    totals.step("score", 1);
    expect(message.value).toBe("Score Average, 1 of 2");
    levels.add("soldAt");
    expect(message.value).toBe("Sold At Month, 2 of 2");
    totals.move("score", 1);
    expect(message.value).toBe("Score Average, 2 of 2");
    totals.remove("score");
    expect(message.value).toBe("Score Average removed");
    state.grouping.value = { by: [], totals: [SCORE] };
    expect(message.value).toBe("");
  });
});

describe("the sort", () => {
  it("has the usual direction, and says why an amount cannot be chosen", async () => {
    const revenue = { fn: "sum" as const, field: "revenue" };
    const state = await table({ by: ["currency", "country"], totals: [revenue, COUNT] });
    const { sort, levels } = groupingListsOf(state);
    const reasons = () => sort.choices.value.map(({ reason }) => reason);
    // Below a currency there is one alone.
    expect(sort.choices.value.map(({ value }) => value)).toEqual(["group", "revenue", "*"]);
    expect(reasons()).toEqual([undefined, undefined, undefined]);
    levels.remove("currency");
    expect(reasons()).toEqual([undefined, "Filter by one currency first", undefined]);
    sort.set("*");
    expect(state.grouping.value!.sort).toEqual({ total: COUNT, direction: "desc" });
    sort.set("*", "asc");
    expect(sort.direction.value).toBe("asc");
    sort.set("nobody");
    expect(sort.by.value).toBe("*");
    sort.set("group");
    expect(state.grouping.value!.sort).toBeUndefined();
    sort.set("group", "desc");
    expect(state.grouping.value!.sort).toEqual({ direction: "desc" });
  });
});

describe("the settings", () => {
  async function setup(grouping: TableGroupingInput) {
    const state = await table(grouping);
    const draft = createConfigDraft(state);
    draft.start();
    state.showConfigDialog("groups");
    await nextTick();
    return { state, draft, lists: createGroupingLists(state, draft.grouping) };
  }

  it("change a copy until they are applied", async () => {
    const { state, draft, lists } = await setup({ by: ["country"], totals: [SCORE] });
    expect(draft.summary.value).toBeUndefined();
    const before = state.grouping.value;
    lists.totals.step("score", 1);
    lists.levels.remove("country");
    lists.sort.set("score");
    expect(state.grouping.value).toBe(before);
    draft.apply();
    expect(state.grouping.value).toEqual({
      by: [],
      totals: [AVG],
      sort: { total: AVG, direction: "desc" },
    });
  });

  it("cancelled or without a change nothing is written; without a grouping there is no copy", async () => {
    const { state, draft, lists } = await setup({ by: ["country"], totals: [COUNT] });
    const before = state.grouping.value;
    lists.levels.remove("country");
    draft.cancel();
    expect(state.grouping.value).toBe(before);
    await nextTick();
    state.showConfigDialog("groups");
    await nextTick();
    expect(draft.grouping.value).toBe(before);
    draft.apply();
    expect(state.grouping.value).toBe(before);

    const { state: plain, load } = await startSales(sales, { grouping: null });
    await load();
    plain.showConfigDialog("groups");
    expect(plain.configTabs.value).toEqual(["columns", "filters", "sorters"]);
    const other = createConfigDraft(plain);
    expect(other.grouping.value).toBeNull();
    other.apply();
    expect(plain.grouping.value).toBeNull();
  });

  it("have the tabs of the place they were opened from", async () => {
    const rows = ["columns", "filters", "sorters"];
    const groups = ["groups", "filters"];
    const opened = async (queryRows: boolean, ...args: [string?, string[]?]) => {
      const { state, load } = await startSales(sales, { query: { queryRows } });
      await load();
      state.showConfigDialog(...(args as Parameters<typeof state.showConfigDialog>));
      const { configTab, configTabs } = state;
      return [configTab.value, configTabs.value];
    };
    expect(await opened(false)).toEqual(["groups", groups]);
    expect(await opened(true)).toEqual(["columns", rows]);
    expect(await opened(true, "groups")).toEqual(["groups", groups]);
    expect(await opened(false, "filters")).toEqual(["filters", groups]);
    expect(await opened(false, "sorters")).toEqual(["sorters", rows]);
    const own = ["columns", "sorters"];
    expect(await opened(true, "columns", own)).toEqual(["columns", own]);
  });
});

describe("when the server is asked", () => {
  afterEach(() => void vi.useRealTimers());

  async function setup(totals: TableGrouping["totals"]) {
    const { state, load, sent, model } = await startSales(sales, {
      grouping: { by: ["country"], totals },
    });
    const groups = createTableGroups(state);
    groups.start();
    await load();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    sent.length = 0;
    const { totals: list } = groupingListsOf(state);
    return { state, sent, model, groups, list };
  }

  it("steps wait for the last one; the model has each at once", async () => {
    const { sent, model, groups, list } = await setup([SCORE, COUNT]);
    list.step("score", 1);
    await settle();
    vi.advanceTimersByTime(300);
    list.step("score", 1);
    expect(totalsOf(model.value as TableGrouping)).toEqual(["min(score)", "count(*)"]);
    await settle();
    // The number of before is not that of the new function.
    expect([groups.loading.value, groups.outdated.value]).toEqual([true, true]);
    expect(groups.total.value!.cells.map(({ lines }) => lines[0]!.text !== "")).toEqual([
      false,
      true,
    ]);
    vi.advanceTimersByTime(399);
    await settle();
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(1);
    await settle();
    expect(sent.length).toBeGreaterThan(0);
    expect(JSON.stringify(sent)).not.toContain("avg");
    expect(groups.loading.value).toBe(false);
    expect(groups.total.value!.cells[0]!.lines[0]!.text).not.toBe("");
  });

  it("back at the start nothing is asked", async () => {
    const { sent, groups, list } = await setup([SCORE]);
    list.step("score", 1);
    await settle();
    list.step("score", -1);
    await settle();
    vi.advanceTimersByTime(400);
    await settle();
    expect([sent.length, groups.loading.value]).toEqual([0, false]);
  });

  it("a choice, another column and the settings do not wait; another order asks for nothing", async () => {
    const { state, sent, list } = await setup([SCORE, COUNT]);
    const asked = async (act: () => void) => {
      sent.length = 0;
      act();
      await settle();
      return sent.length > 0;
    };
    expect(await asked(() => list.setFn("score", "max"))).toBe(true);
    expect(await asked(() => list.addAnother("score"))).toBe(true);
    expect(await asked(() => list.move("score", 1))).toBe(false);
    // The choice takes a step along that still waits.
    list.step("score", 1);
    await settle();
    expect(await asked(() => list.setFn("score", "countDistinct"))).toBe(true);

    state.showConfigDialog("groups");
    const draft = createConfigDraft(state);
    createGroupingLists(state, draft.grouping).totals.step("score", 1);
    expect(await asked(() => draft.apply())).toBe(true);
  });
});
