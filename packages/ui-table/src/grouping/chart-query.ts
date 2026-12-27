import { mergeFilters, PERIOD_UNITS, type PeriodUnit, type TableDef } from "@atscript/ui";
import { BUCKET_MAX_INSTANT, BUCKET_MIN_INSTANT, type AggregateQuery } from "@uniqu/core";
import { getCellValue } from "../cells/cell-text";
import type { SelectionQuery } from "../selection/selection-fns";
import { periodSeries } from "./chart-scale";
import { groupsFilter, withoutGroupsFilter } from "./group-filter";
import { ROW_COUNT } from "./normalize";
import { dayOfValue, timeFilter, timeKindOf } from "./time-column";
import {
  addressParts,
  createNames,
  loadTotals,
  type TotalsGroup,
  type TotalsInput,
  type TotalsSource,
} from "./totals-query";
import type { GroupingField } from "./types";

type Row = Record<string, unknown>;
type ChartSource = TotalsSource & Pick<TableDef, "totals">;
type Run = (query: AggregateQuery) => Promise<readonly Row[]>;

/**
 * What a chart loads. For an amount `scope` lets one currency and unit through, and `settled` names
 * their fields.
 */
export interface ChartInput extends Omit<TotalsInput, "by" | "limit" | "skip" | "parent"> {
  by: GroupingField;
}

const searchOf = ({ search, index }: SelectionQuery) =>
  search ? { $search: search, ...(index && { $index: index }) } : {};

/**
 * The first `limit` groups in the order of `sort`, and all others as one (`rest`), which the database
 * totals: an average cannot be made of those of the groups. A rest of one group is that group, unless
 * there are more than `max` then. With very long names there are fewer groups, as the request for the
 * rest has to name them.
 */
export async function loadTopGroups(
  source: TotalsSource,
  { limit, max = Infinity, ...input }: ChartInput & { limit: number; max?: number },
  run: Run,
): Promise<{ groups: TotalsGroup[]; rest?: TotalsGroup }> {
  const { groups, more } = await loadTotals(
    source,
    { ...input, limit: Math.min(limit + 1, max) },
    run,
  );
  if (!more) return { groups };
  const { by, scope, sort: _, ...others } = input;
  const shown = addressParts(groups.slice(0, limit))[0]!;
  const names = shown.map((group) => group.path[0]!.value);
  const filter = mergeFilters(scope.filter, withoutGroupsFilter(by.field, names));
  const all = await loadTotals(source, { ...others, scope: { ...scope, filter } }, run);
  return { groups: shown, rest: all.groups[0] };
}

/**
 * The last `limit` groups with a value, in the order of the groups themselves, and behind them those
 * without one (`null`, and the text `""`). `more`: there are groups before the first one.
 */
export async function loadLastGroups(
  source: TotalsSource,
  { limit, ...input }: Omit<ChartInput, "sort"> & { limit: number },
  run: Run,
): Promise<{ groups: TotalsGroup[]; more: boolean }> {
  const { by, scope, clock = {} } = input;
  const valueOf = (group: TotalsGroup) => group.path[0]!.value;
  const isEmpty = (group: TotalsGroup) => valueOf(group) === null || valueOf(group) === "";
  // Two places for the groups without a value: they stand at the end or, on some servers, first.
  const page = await loadTotals(
    source,
    { ...input, limit: limit + 2, sort: { direction: "desc" } },
    run,
  );
  const filled = page.groups.filter((group) => !isEmpty(group));
  let empty = page.groups.filter(isEmpty);
  if (page.more) {
    const kind = source.columns.find((column) => column.path === by.field)?.valueKind;
    const none = kind === undefined || kind === "string" ? ["", null] : [null];
    const filter = mergeFilters(scope.filter, groupsFilter(by, none, clock));
    empty = (await loadTotals(source, { ...input, scope: { ...scope, filter } }, run)).groups;
  }
  return {
    // Turned round, not sorted: the order of texts is that of the database.
    groups: [...filled.slice(0, limit).toReversed(), ...empty],
    more: page.more || filled.length > limit,
  };
}

export interface ChartPeriods {
  /** The period asked for, or a longer one that gives few enough. */
  period: PeriodUnit;
  /** In the order of time; the rows without a period stand last. */
  groups: TotalsGroup[];
  /** Every period from the first to the last one, also those without rows. */
  labels: string[];
  /** Even by the longest period they are too many: `labels` has only those with rows. */
  hasGaps: boolean;
  /** There are older ones: even the longest period of the database gives too many. */
  more: boolean;
}

/**
 * The groups of a timestamp by a period, at most `max` with the gaps between them. When they are
 * more, the next period that is long enough is taken. The first and the last timestamp tell it, in
 * three queries at most; a database that cannot give them is asked period by period. `onPeriod`
 * hears of a longer one before its groups are asked for.
 */
export async function loadPeriods(
  source: ChartSource,
  { max, ...input }: ChartInput & { max: number },
  run: Run,
  onPeriod?: (period: PeriodUnit) => void,
): Promise<ChartPeriods> {
  const { by, clock = {} } = input;
  let period = by.period!;
  let longer = PERIOD_UNITS.slice(PERIOD_UNITS.indexOf(period) + 1).filter((unit) =>
    source.totals?.periods.includes(unit),
  );
  for (;;) {
    const page = await loadTotals(
      source,
      {
        ...input,
        by: { ...by, period },
        limit: max,
        // Of too many years the last ones are shown.
        sort: { direction: longer.length > 0 ? "asc" : "desc" },
      },
      run,
    );
    const { more } = page;
    const { labels, groups } = inOrder(page.groups);
    if (labels.length === 0) return { period, groups, labels, more, hasGaps: false };
    let first = labels[0]!;
    let last = labels.at(-1)!;
    const all = periodSeries(first, last, period, clock, max);
    if ((all && !more) || longer.length === 0) {
      return { period, groups, labels: all ?? labels, more, hasGaps: !all };
    }

    if (more && source.totals?.firstLast) {
      [first, last] = (await loadRange(source, input, run)) ?? [first, last];
    }
    // One place less: the rows without a period may take it.
    const fitting = longer.findIndex((unit) => periodSeries(first, last, unit, clock, max - 1));
    const at = fitting < 0 ? longer.length - 1 : fitting;
    period = longer[at]!;
    longer = longer.slice(at + 1);
    onPeriod?.(period);
  }
}

function inOrder(groups: readonly TotalsGroup[]) {
  const byLabel = new Map<string, TotalsGroup>();
  const empty: TotalsGroup[] = [];
  for (const group of groups) {
    const { value } = group.path[0]!;
    if (value === null) empty.push(group);
    else byLabel.set(value as string, group);
  }
  // As text they are in the order of time.
  const labels = [...byLabel.keys()].toSorted();
  return { labels, groups: [...labels.map((label) => byLabel.get(label)!), ...empty] };
}

/** The day of the first time in `scope`; `undefined` when there is none, or nobody can tell. */
export async function loadFirstDay(
  source: ChartSource,
  input: Pick<ChartInput, "scope" | "by" | "clock">,
  run: Run,
): Promise<string | undefined> {
  return source.totals?.firstLast ? (await loadRange(source, input, run))?.[0] : undefined;
}

/** The days of the first and the last timestamp with a period. */
async function loadRange(
  source: TotalsSource,
  { scope, by: { field }, clock = {} }: Pick<ChartInput, "scope" | "by" | "clock">,
  run: Run,
): Promise<[string, string] | undefined> {
  const nameOf = createNames(source);
  const names = [nameOf("first", field), nameOf("last", field)] as const;
  const column = source.columns.find((one) => one.path === field);
  const kind = (column && timeKindOf(column)) ?? "timestamp";
  const range = timeFilter(
    { path: field, valueKind: kind },
    { start: BUCKET_MIN_INSTANT, end: BUCKET_MAX_INSTANT },
  );
  const [row] = await run({
    filter: mergeFilters(scope.filter, range)!,
    controls: {
      $groupBy: [],
      $select: [
        { $fn: "first", $field: field, $as: names[0] },
        { $fn: "last", $field: field, $as: names[1] },
      ],
      $rowOrder: { [field]: 1 },
      ...searchOf(scope),
    },
  });
  const [first, last] = names.map((name) => {
    return dayOfValue(kind, row?.[name], clock);
  });
  return first && last ? [first, last] : undefined;
}

/**
 * The currencies or units in the rows of `scope`, by the `fields` that hold them: those of the most
 * rows first. One and the same query for every chart that has to know them.
 */
export async function loadRefs(
  source: ChartSource,
  scope: SelectionQuery,
  fields: readonly string[],
  run: Run,
): Promise<Row[]> {
  const name = createNames(source)("count", "rows");
  const canCount = !!source.totals?.fns.includes("count");
  const rows = await run({
    filter: scope.filter ?? {},
    controls: {
      $groupBy: [...fields],
      $select: [
        ...fields,
        ...(canCount ? [{ $fn: "count" as const, $field: ROW_COUNT.field, $as: name }] : []),
      ],
      $sort: Object.fromEntries(fields.map((field) => [field, 1 as const])),
      ...searchOf(scope),
    },
  });
  const sizeOf = (row: Row) => Number(row[name] ?? 0);
  return rows
    .toSorted((a, b) => sizeOf(b) - sizeOf(a))
    .map((row) => Object.fromEntries(fields.map((f) => [f, getCellValue(row, f) ?? null])));
}
