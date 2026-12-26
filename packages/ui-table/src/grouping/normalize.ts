import {
  NUMERIC_VALUE_KINDS,
  parentPrefix,
  type ColumnDef,
  type PeriodUnit,
  type TotalFn,
} from "@atscript/ui";
import { levelKey, totalKey } from "./grouping-to-url";
import type {
  DroppedGrouping,
  GroupingField,
  GroupingSort,
  GroupingSource,
  GroupingTotal,
  TableGrouping,
  TableGroupingInput,
} from "./types";

/** The number of rows. */
export const ROW_COUNT: Readonly<GroupingTotal> = { fn: "count", field: "*" };

/**
 * Whether the values of `column` are moments that the server puts into no periods: each would be a
 * group of its own. A `string.isoDate` never has any.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function isBareMoment({ valueKind }: ColumnDef, { totals }: GroupingSource): boolean {
  return valueKind === "isoDate" || (valueKind === "timestamp" && !totals?.periods.length);
}

/** The columns the table can be grouped by: marked ones, a moment only with a period to use. */
export function groupingDimensions(source: GroupingSource): ColumnDef[] {
  if (!source.totals?.fns.length) return [];
  return source.columns.filter((c) => c.dimension && !isBareMoment(c, source));
}

/** The columns that can have a total: measures, and dimensions whose values can be counted. */
export function groupingMeasures(source: GroupingSource): ColumnDef[] {
  return source.columns.filter((c) => totalFnsOf(c, source).length > 0);
}

/**
 * The fields that say what the numbers of `column` are: its currency, its unit. The server totals
 * it only grouped by them.
 */
export function measureRefs(column: ColumnDef): string[] {
  const siblings = parentPrefix(column.path);
  const refs: string[] = [];
  if (column.currencyRefField) refs.push(siblings + column.currencyRefField);
  if (column.unitRefField) refs.push(siblings + column.unitRefField);
  return refs;
}

/** The totals `column` can have: those of the database that fit its type and its marks. */
export function totalFnsOf(column: ColumnDef, source: GroupingSource): TotalFn[] {
  if (!column.measure && !column.dimension) return [];
  // Without its currency among the dimensions the server refuses every total of an amount.
  const canGroup = (path: string) => source.columns.some((c) => c.path === path && c.dimension);
  if (!measureRefs(column).every(canGroup)) return [];
  const isNumber = column.valueKind !== undefined && NUMERIC_VALUE_KINDS.has(column.valueKind);
  return (source.totals?.fns ?? []).filter((fn) => {
    if (fn === "countDistinct") return true;
    return column.measure && (isNumber || (fn !== "sum" && fn !== "avg"));
  });
}

/**
 * The totals of a table that names none: one for each measure and each other field with a
 * `@ui.table.total`, then the number of rows. A function the database lacks gives way to another.
 */
export function defaultTotals(source: GroupingSource): GroupingTotal[] {
  const totals: GroupingTotal[] = [];
  for (const column of source.columns) {
    if (!column.total && !column.measure) continue;
    const own = column.total ?? "sum";
    const fns = totalFnsOf(column, source);
    if (fns.length > 0) totals.push({ fn: fns.includes(own) ? own : fns[0]!, field: column.path });
  }
  if (source.totals?.fns.includes("count")) totals.push({ ...ROW_COUNT });
  return totals;
}

/** The period a timestamp is grouped by at first; `undefined` for any other column. */
export function defaultPeriod(column: ColumnDef): PeriodUnit | undefined {
  return column.valueKind === "timestamp" ? (column.period ?? "month") : undefined;
}

/**
 * A grouping in full, as the state of a table holds it: what is missing comes from the columns, and
 * what this user or the database does not have is left out and listed in `dropped` (`null` when
 * nothing is). Of an entry given twice the first stays. A sort by a total that is not among these
 * goes, and is listed only when the table does not have it. The input is never changed.
 */
export function resolveGrouping(
  input: TableGroupingInput,
  source: GroupingSource,
): { grouping: TableGrouping; dropped: DroppedGrouping | null } {
  const dropped: DroppedGrouping = { by: [], totals: [] };
  const columns = new Map(source.columns.map((c) => [c.path, c]));
  const dimensions = new Set(groupingDimensions(source));

  const by = new Map<string, GroupingField>();
  for (const entry of input.by ?? []) {
    const asked: GroupingField = typeof entry === "string" ? { field: entry } : entry;
    const column = columns.get(asked.field);
    const period = column && defaultPeriod(column) && (asked.period ?? defaultPeriod(column));
    const isKnown = column && dimensions.has(column);
    if (!isKnown || (period && !source.totals!.periods.includes(period))) {
      dropped.by.push({ ...asked });
      continue;
    }
    const level: GroupingField = period ? { field: asked.field, period } : { field: asked.field };
    if (!by.has(levelKey(level))) by.set(levelKey(level), level);
  }

  const totals = new Map<string, GroupingTotal>();
  const hasTotal = ({ fn, field }: GroupingTotal): boolean => {
    const column = columns.get(field);
    if (column) return totalFnsOf(column, source).includes(fn);
    return fn === "count" && field === "*" && !!source.totals?.fns.includes(fn);
  };
  for (const { fn, field } of input.totals ?? defaultTotals(source)) {
    if (hasTotal({ fn, field })) totals.set(totalKey({ fn, field }), { fn, field });
    else dropped.totals.push({ fn, field });
  }

  const grouping: TableGrouping = { by: [...by.values()], totals: [...totals.values()] };
  const { sort } = input;
  if (sort?.total && !totals.has(totalKey(sort.total))) {
    if (!hasTotal(sort.total)) dropped.sort = copySort(sort);
  }
  // Ascending by the group itself is what a table without a sort does.
  else if (sort && (sort.total || sort.direction === "desc")) grouping.sort = copySort(sort);

  const isWhole = dropped.by.length === 0 && dropped.totals.length === 0 && !dropped.sort;
  return { grouping, dropped: isWhole ? null : dropped };
}

const copySort = ({ total, direction }: GroupingSort): GroupingSort =>
  total ? { total: { fn: total.fn, field: total.field }, direction } : { direction };

const sameList = <T>(a: readonly T[], b: readonly T[], keyOf: (x: T) => string): boolean =>
  a.length === b.length && a.every((x, i) => keyOf(x) === keyOf(b[i]!));

const sortKey = (sort: GroupingSort | undefined): string =>
  sort ? `${sort.direction} ${sort.total ? totalKey(sort.total) : ""}` : "asc ";

/** Whether two groupings show the same: levels, totals and their order. */
export function sameGrouping(a: TableGrouping, b: TableGrouping): boolean {
  return (
    a === b ||
    (sameList(a.by, b.by, levelKey) &&
      sameList(a.totals, b.totals, totalKey) &&
      sortKey(a.sort) === sortKey(b.sort))
  );
}
