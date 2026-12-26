/** How the values of a measure become one number (`@ui.table.total`). */
export type TotalFn = "sum" | "avg" | "min" | "max" | "count" | "countDistinct";

/** The calendar periods a timestamp can be grouped by (`@ui.table.period`). */
export type PeriodUnit = "hour" | "day" | "week" | "month" | "quarter" | "year";

/** What the server's database can do with groups (`/meta` `aggregateFns`, `bucketUnits`). */
export interface TableTotalsSupport {
  fns: readonly TotalFn[];
  periods: readonly PeriodUnit[];
  /** It also reads the first and the last row of a group (`first`, `last`): no totals to choose. */
  firstLast?: boolean;
  /** `false`: it has none for the rows a search text finds. */
  search?: false;
}
