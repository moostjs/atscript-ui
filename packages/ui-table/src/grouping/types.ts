import type { PeriodUnit, TableDef, TotalFn } from "@atscript/ui";

/** One level of groups: a field, for a timestamp with the calendar period. */
export interface GroupingField {
  field: string;
  period?: PeriodUnit;
}

/** One total: a function over a field; the number of rows is `{ fn: "count", field: "*" }`. */
export interface GroupingTotal {
  fn: TotalFn;
  field: string;
}

/** The order of the groups of each level: by a total, without one by the group itself. */
export interface GroupingSort {
  total?: GroupingTotal;
  direction: "asc" | "desc";
}

/** What a table with totals shows: its levels from the top down, the totals and their order. */
export interface TableGrouping {
  by: GroupingField[];
  totals: GroupingTotal[];
  /** Missing: by the group itself, ascending. */
  sort?: GroupingSort;
}

/**
 * {@link TableGrouping} as an app writes it: a field name alone takes the period of its column, and
 * without `totals` every measure has its own total, followed by the number of rows.
 */
export interface TableGroupingInput {
  by?: readonly (string | GroupingField)[];
  totals?: readonly GroupingTotal[];
  sort?: GroupingSort;
}

/** What {@link resolveGrouping} left out: no such field for this user, or the database cannot do it. */
export interface DroppedGrouping {
  by: GroupingField[];
  totals: GroupingTotal[];
  sort?: GroupingSort;
}

/** What the table and its database offer for groups: a `TableDef` fits. */
export type GroupingSource = Pick<TableDef, "columns" | "totals">;

/** A group of one level and its value: `null` for the empty group, a label for a period. */
export interface GroupStep extends GroupingField {
  value: unknown;
}

/** What the user has chosen in a chart, by key; what is missing is as at the start of the chart. */
export interface ChartPick {
  /** The field and its period: `country`, `soldAt:quarter`. */
  by?: string;
  /** `sum(revenue)` */
  total?: string;
}

/** The choices in the charts of a table, by the `name` of the chart. */
export type TableCharts = Readonly<Record<string, ChartPick>>;
