import type { ColumnDef } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import { isFilled } from "../filters/filter-conditions";
import type { FieldFilters, FilterCondition } from "../filters/filter-types";
import { decomposeUniqueryFilter } from "../filters/uniquery-to-filters";
import type { UrlQueryStateLike } from "../query/url-query";
import {
  ALL_TIME,
  commonRanges,
  rangeConditions,
  rangesOfConditions,
  valueConditions,
} from "./chart-filter";
import { periodRange, type PeriodClock } from "./group-filter";
import type { GroupStep } from "./types";

export interface GroupUrlOptions {
  columns: readonly ColumnDef[];
  clock: PeriodClock;
  /** A filter that no user has set, such as `forceFilters`: the address says it, too. */
  also?: FilterExpr;
}

/**
 * The part of a table's state that an address needs for the single rows of a group: `state` with the
 * group in its filters, in the words of a user, so that the table that reads it has a filter field
 * for each. `undefined`: no such words mean exactly these rows, as for the hour that comes twice or
 * for the rows without a period.
 */
export function groupUrlState(
  state: UrlQueryStateLike,
  path: readonly GroupStep[],
  { columns, clock, also }: GroupUrlOptions,
): UrlQueryStateLike | undefined {
  const filters: FieldFilters = { ...state.filters };
  for (const field of new Set(path.map((step) => step.field))) {
    const column = columns.find((one) => one.path === field);
    const steps = path.filter((step) => step.field === field);
    const conditions = column && conditionsOf(column, steps, state.filters[field] ?? [], clock);
    if (!conditions) return undefined;
    filters[field] = conditions;
  }
  const residualFilters = [...(state.residualFilters ?? []), ...(also ? [also] : [])];
  return residualFilters.every(isReadBack) ? { ...state, filters, residualFilters } : undefined;
}

/** An "equals" with an empty text is read back as a condition not filled in yet, and lets all rows through. */
const isReadBack = (expr: FilterExpr): boolean =>
  Object.values(decomposeUniqueryFilter(expr, { carry: true }).filters)
    .flat()
    .every(isFilled);

function conditionsOf(
  column: ColumnDef,
  steps: readonly GroupStep[],
  own: readonly FilterCondition[],
  clock: PeriodClock,
): FilterCondition[] | undefined {
  // All rows of the group have this value, so the filter of the user on it says nothing more.
  const plain = steps.find((step) => !step.period);
  if (plain) return valueConditions(column, plain.value);
  const filled = own.filter(isFilled);
  let ranges = filled.length > 0 ? rangesOfConditions(column, filled, clock) : ALL_TIME;
  for (const { period, value } of steps) {
    if (!ranges || typeof value !== "string") return undefined;
    ranges = commonRanges(ranges, [periodRange(value, period!, clock)]);
  }
  return ranges && rangeConditions(column, ranges, clock);
}
