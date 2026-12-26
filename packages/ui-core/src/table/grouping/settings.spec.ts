import type { TableGrouping, TableGroupingInput } from "@atscript/ui-table";
import { beforeAll, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { openSales, saleRows, startSales, type Sales } from "../../__tests__/sales-helpers";
import { createConfigDraft } from "../config-draft";
import { createOrderableList } from "../orderable-list";
import { createGroupingBar } from "./bar";
import { createGroupingLists } from "./lists";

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
const levels = (grouping: TableGrouping | null) =>
  grouping!.by.map(({ field, period }) => (period ? `${field}:${period}` : field));

describe("the bar", () => {
  const start = { by: ["country", { field: "soldAt", period: "year" as const }], totals: [COUNT] };

  it("chips have the ways to go and the free periods, and keep their keys", async () => {
    const state = await table(start);
    const bar = createGroupingBar(state);
    const [country, soldAt] = bar.chips.value;
    expect(country).toMatchObject({
      key: "country",
      periods: [],
      canMoveUp: false,
      canMoveDown: true,
    });
    expect(soldAt).toMatchObject({ periodText: "Year", canMoveUp: true, canMoveDown: false });
    expect(soldAt!.periods.map((p) => p.label)).toEqual(["Day", "Month", "Year"]);

    bar.add("soldAt");
    expect(levels(state.grouping.value)).toEqual(["country", "soldAt:year", "soldAt:month"]);
    const keys = () => bar.chips.value.map(({ key }) => key);
    expect(keys()).toEqual(["country", "soldAt", "soldAt#2"]);
    expect(bar.chips.value[1]!.periods.map((p) => p.value)).toEqual(["day", "year"]);
    bar.move("soldAt#2", -1);
    expect([keys(), levels(state.grouping.value)]).toEqual([
      ["country", "soldAt#2", "soldAt"],
      ["country", "soldAt:month", "soldAt:year"],
    ]);
    bar.setPeriod("soldAt#2", "day");
    expect([keys()[1], levels(state.grouping.value)[1]]).toEqual(["soldAt#2", "soldAt:day"]);
    bar.reorder("soldAt", "country", "before");
    expect(keys()).toEqual(["soldAt", "country", "soldAt#2"]);

    // Written by somebody else, a level keeps its key too.
    const { by } = state.grouping.value!;
    state.grouping.value = { ...state.grouping.value!, by: [by[2]!, by[0]!] };
    expect(keys()).toEqual(["soldAt#2", "soldAt"]);
  });

  it("removing gives the chip for the focus; a single chip without a period has no menu", async () => {
    const state = await table({ by: ["country", "channel", "soldAt"], totals: [COUNT] });
    const bar = createGroupingBar(state);
    expect(bar.remove("country")).toBe("channel");
    expect(bar.remove("soldAt")).toBe("channel");
    expect(bar.chips.value[0]!.hasMenu).toBe(false);
    expect(bar.remove("channel")).toBeNull();
    expect(state.grouping.value!.by).toEqual([]);
  });

  it("offers the fields that are left, a timestamp while it has a free period", async () => {
    const state = await table(start);
    const bar = createGroupingBar(state);
    const paths = () => bar.addable.value.map((c) => c.path);
    expect(paths()).toContain("soldAt");
    expect(paths()).not.toContain("country");
    bar.add("soldAt");
    bar.add("soldAt");
    expect(paths()).not.toContain("soldAt");
    bar.add("soldAt");
    expect(state.grouping.value!.by).toHaveLength(4);
  });

  it("totals: the chosen ones, then the first one of each other field; still while the menu is open", async () => {
    const state = await table({ by: [], totals: [AVG, COUNT] });
    const bar = createGroupingBar(state);
    const shown = () => bar.totals.value.map(({ key, checked }) => (checked ? `[${key}]` : key));
    expect(shown()).toEqual([
      "[avg(score)]",
      "[count(*)]",
      "sum(revenue)",
      "sum(fee)",
      "sum(weight)",
    ]);
    expect(bar.totalCount.value).toBe(2);
    state.grouping.value = { ...state.grouping.value!, sort: { total: AVG, direction: "desc" } };
    bar.setTotalsOpen(true);
    bar.toggleTotal("avg(score)");
    bar.toggleTotal("sum(weight)");
    expect(shown()).toEqual([
      "avg(score)",
      "[count(*)]",
      "sum(revenue)",
      "sum(fee)",
      "[sum(weight)]",
    ]);
    // The sort goes with its total.
    expect(state.grouping.value).toEqual({
      by: [],
      totals: [COUNT, { fn: "sum", field: "weight" }],
    });
    bar.setTotalsOpen(false);
    expect(shown()).toEqual([
      "[count(*)]",
      "[sum(weight)]",
      "sum(revenue)",
      "sum(fee)",
      "sum(score)",
    ]);
  });
});

describe("the settings tab", () => {
  async function setup(grouping: TableGroupingInput) {
    const state = await table(grouping);
    const draft = createConfigDraft(state);
    draft.start();
    state.showConfigDialog("groups");
    await nextTick();
    return { state, draft, lists: createGroupingLists(state, draft.grouping) };
  }

  it("group by: an entry per field, two for one with two periods", async () => {
    const { state, draft, lists } = await setup({
      by: [
        { field: "soldAt", period: "year" },
        { field: "soldAt", period: "month" },
      ],
      totals: [COUNT],
    });
    const values = () => lists.levels.value.map(({ value }) => value);
    expect(values().filter((v) => v.startsWith("soldAt"))).toEqual(["soldAt", "soldAt#2"]);
    expect(lists.selectedLevels.value).toEqual(["soldAt", "soldAt#2"]);
    expect([lists.levelOf("soldAt#2"), lists.levelOf("country")]).toEqual([2, null]);
    expect(lists.periodsOf("soldAt#2").map((p) => p.value)).toEqual(["day", "month"]);
    expect(lists.periodsOf("country")).toEqual([]);
    const { count, total, text } = draft.summary.value;
    expect([count, total, text]).toEqual([
      2,
      state.dimensions.value.length + 1,
      "UI_GROUP_BY_CHOSEN",
    ]);

    const items = lists.levels.value;
    lists.setPeriod("soldAt#2", "day");
    lists.selectedLevels.value = ["country", "soldAt#2"];
    expect(levels(draft.grouping.value)).toEqual(["country", "soldAt:day"]);
    // The entry stays, so nothing jumps; chosen again, it has a period that is free.
    lists.selectedLevels.value = ["soldAt"];
    lists.selectedLevels.value = ["soldAt", "soldAt#2"];
    expect(lists.levels.value).toBe(items);
    expect(lists.selectedLevels.value).toEqual(["soldAt", "soldAt#2"]);
    expect([lists.periodOf("soldAt"), lists.periodOf("soldAt#2")]).toEqual(["year", "day"]);

    expect(levels(state.grouping.value)).toEqual(["soldAt:year", "soldAt:month"]);
    draft.apply();
    expect(levels(state.grouping.value)).toEqual(["soldAt:year", "soldAt:day"]);
  });

  it("totals: the chosen ones, the first one of each field, then the rest, in any order", async () => {
    const { state, draft, lists } = await setup({ by: [], totals: [AVG, COUNT] });
    draft.groupingPart.value = "totals";
    const { count, total } = draft.summary.value;
    expect([count, total]).toEqual([2, lists.totals.value.length]);

    const list = createOrderableList({
      items: () => lists.totals.value,
      valueOf: (item) => item.value,
      labelOf: (item) => `${item.label} ${item.fnName}`,
      model: lists.selectedTotals,
      disabled: () => undefined,
      keepOrder: () => true,
    });
    list.start();
    const values = list.shown.value.map(({ value }) => value);
    expect(values.slice(0, 6)).toEqual([
      "avg(score)",
      "count(*)",
      "sum(revenue)",
      "sum(fee)",
      "sum(weight)",
      "sum(score)",
    ]);
    expect(values).toContain("countDistinct(customerId)");

    list.selected.value = ["avg(score)", "count(*)", "sum(score)"];
    list.commit();
    list.moveBy(5, -1);
    list.moveTo(4, 0);
    expect(lists.selectedTotals.value).toEqual(["sum(score)", "avg(score)", "count(*)"]);
    draft.apply();
    expect(state.grouping.value!.totals).toEqual([SCORE, AVG, COUNT]);
  });

  it("cancelled or without a change nothing is written; without a grouping there is no copy", async () => {
    const { state, draft, lists } = await setup({ by: ["country"], totals: [COUNT] });
    const before = state.grouping.value;
    lists.selectedLevels.value = [];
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
    plain.showConfigDialog();
    const other = createConfigDraft(plain);
    expect(other.grouping.value).toBeNull();
    other.apply();
    expect(plain.grouping.value).toBeNull();
  });
});
