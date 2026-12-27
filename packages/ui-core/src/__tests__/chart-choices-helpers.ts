import type { TableDef } from "@atscript/ui";
import type { GroupingField, GroupingTotal } from "@atscript/ui-table";
import { shallowRef } from "../reactivity";
import { createTableChart, type TableChartOptions } from "../table/grouping/chart";
import { settle, startSales, type Sales, type SalesTableOptions } from "./sales-helpers";

export const MONTH: GroupingField = { field: "soldAt", period: "month" };
export const SCORE: GroupingTotal = { fn: "avg", field: "score" };
export const CHOICES: TableChartOptions = {
  byChoices: [MONTH, "country", "channel"],
  totalChoices: ["revenue", "weight", SCORE],
};

/** Charts with something to choose, over the sales of a test. */
export function choicesOver(salesOf: () => Sales) {
  async function setup(options: TableChartOptions, opts: SalesTableOptions = {}) {
    const table = await startSales(salesOf(), opts);
    const live = shallowRef(options);
    const chart = createTableChart(table.state, () => live.value);
    const stop = chart.start();
    await table.load();
    const by = () => chart.byChoices.value.map(({ key, isChosen }) => (isChosen ? `>${key}` : key));
    const totals = () =>
      chart.totalChoices.value.map(({ key, isChosen }) => (isChosen ? `>${key}` : key));
    const choose = async (key: string) => {
      if (chart.byChoices.value.some((one) => one.key === key)) chart.setBy(key);
      else chart.setTotal(key);
      await settle();
    };
    const marked = () => chart.points.value.filter((p) => p.isChosen).map((p) => p.value);
    return { ...table, live, chart, stopChart: stop, by, totals, choose, marked };
  }
  /** The page holds the choice, as `v-model:by` does. */
  async function held(options: TableChartOptions, opts: SalesTableOptions = {}) {
    const told: unknown[] = [];
    const setupOf = setup(
      {
        ...options,
        onByChange: (next) => {
          told.push(next);
          if (options.by !== undefined) table.live.value = { ...table.live.value, by: next };
        },
        onTotalChange: (next) => {
          told.push(next);
          if (options.total !== undefined) table.live.value = { ...table.live.value, total: next };
        },
      },
      opts,
    );
    const table = await setupOf;
    return { ...table, told };
  }

  /** The definition for a user who may not see these fields. */
  function without(...paths: string[]): TableDef {
    const { def } = salesOf();
    return { ...def, columns: def.columns.filter(({ path }) => !paths.includes(path)) };
  }
  return { setup, held, without };
}
