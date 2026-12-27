import type { ChartPick, TableCharts } from "./types";

/** What the key of a chart in an address begins with: `$chart.main`. */
export const CHART_KEY = "$chart.";

const SUM = /^sum\((.+)\)$/;
/** As in `$group` and `$totals`: the colon of a period stays. */
const encode = (text: string) => encodeURIComponent(text).replaceAll("%3A", ":");

/**
 * The choices in charts as the address has them: `$chart.main=country`, with another total
 * `country/quantity`, or `/avg(price)` when only that is another one. A sum is its field alone.
 */
export function chartsToUrl(charts: TableCharts): string {
  return Object.keys(charts)
    .toSorted()
    .map((name) => {
      const { by = "", total } = charts[name]!;
      const what = total === undefined ? "" : `/${encode(total.replace(SUM, "$1"))}`;
      return `${encodeURIComponent(CHART_KEY + name).replaceAll("%24", "$")}=${encode(by)}${what}`;
    })
    .join("&");
}

/** Reads them from the parsed controls of an address. Whether a chart offers them is for the chart. */
export function readChartsUrl(controls: object): TableCharts | undefined {
  const out: Record<string, ChartPick> = {};
  for (const [key, value] of Object.entries(controls)) {
    if (!key.startsWith(CHART_KEY) || typeof value !== "string") continue;
    const [by, total] = value.split("/");
    const pick: ChartPick = {
      ...(by && { by }),
      ...(total && { total: total.includes("(") ? total : `sum(${total})` }),
    };
    if (Object.keys(pick).length > 0) out[key.slice(CHART_KEY.length)] = pick;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
