import type { PeriodUnit, TableTotalsSupport, TotalFn } from "./totals-types";
import type { MetaResponse } from "./types";

/** Every {@link TotalFn}, in the order a choice lists them. */
export const TOTAL_FNS: readonly TotalFn[] = ["sum", "avg", "min", "max", "count", "countDistinct"];

/** Every {@link PeriodUnit}, the shortest first. */
export const PERIOD_UNITS: readonly PeriodUnit[] = [
  "hour",
  "day",
  "week",
  "month",
  "quarter",
  "year",
];

/**
 * What a table can offer of the functions and periods the server lists; other names
 * (`first`, `last`) are left out. `undefined` when `/meta` lists no functions at all.
 */
export function totalsSupportOf(meta: MetaResponse): TableTotalsSupport | undefined {
  const { aggregateFns, bucketUnits } = meta;
  if (!aggregateFns) return undefined;
  return {
    fns: TOTAL_FNS.filter((fn) => aggregateFns.includes(fn)),
    periods: PERIOD_UNITS.filter((unit) => bucketUnits?.includes(unit)),
  };
}
