import { mergeFilters, stableValueKey, type PeriodUnit } from "@atscript/ui";
import {
  BUCKET_MAX_INSTANT,
  BUCKET_MIN_INSTANT,
  bucketStartInstant,
  nextBucketLabel,
  WEEK_STARTS,
  type FilterExpr,
  type WeekStart,
} from "@uniqu/core";
import { conditionToExpr } from "../filters/condition-to-expr";
import type { TemporalOptions, TemporalPeriod } from "../filters/temporal";
import { getDateTimeFormat, getZoneFormat } from "../utils/intl-cache";
import type { GroupingField, GroupStep } from "./types";

/** The clock periods are counted on: the time zone and the first day of the week of the table. */
export type PeriodClock = Pick<TemporalOptions, "timeZone" | "weekStart">;

/** The zone the server is asked in; like the filters, the runtime's own for none or an unknown one. */
export function periodZone({ timeZone }: PeriodClock): string {
  if (timeZone && getZoneFormat(timeZone)) return timeZone;
  return getDateTimeFormat(undefined).resolvedOptions().timeZone || "UTC";
}

/** The first day of the week as the server names it. */
export function periodWeekStart({ weekStart = 1 }: PeriodClock): WeekStart {
  return WEEK_STARTS[Math.min(7, Math.max(1, Math.trunc(weekStart))) - 1]!;
}

const isEmpty = (field: string): FilterExpr => conditionToExpr(field, { type: "null", value: [] });

/** The rows without a period: no timestamp, or one outside the years the server has periods for. */
const noPeriod = (field: string): FilterExpr => ({
  $or: [
    isEmpty(field),
    { [field]: { $lt: BUCKET_MIN_INSTANT } },
    { [field]: { $gte: BUCKET_MAX_INSTANT } },
  ],
});

/** The rows of the periods `labels` (in their order); periods that follow each other are one range. */
function inPeriods(
  field: string,
  unit: PeriodUnit,
  labels: readonly string[],
  clock: PeriodClock,
): FilterExpr[] {
  const tz = periodZone(clock);
  const weekStart = periodWeekStart(clock);
  const ranges: { first: string; next: string }[] = [];
  for (const label of labels) {
    const next = nextBucketLabel(label, unit, { tz, weekStart });
    const last = ranges.at(-1);
    if (last?.next === label) last.next = next;
    else ranges.push({ first: label, next });
  }
  return ranges.map(({ first, next }) => {
    const { start, end } = between(first, next, tz);
    return { [field]: { $gte: start, $lt: end } };
  });
}

/** The time between the starts of two periods, within the years the server has periods for. */
const between = (first: string, next: string, tz: string): TemporalPeriod => ({
  start: Math.max(bucketStartInstant(first, tz), BUCKET_MIN_INSTANT),
  end: Math.min(bucketStartInstant(next, tz), BUCKET_MAX_INSTANT),
});

/** The time of the period `label`. */
export function periodRange(label: string, unit: PeriodUnit, clock: PeriodClock): TemporalPeriod {
  const tz = periodZone(clock);
  const next = nextBucketLabel(label, unit, { tz, weekStart: periodWeekStart(clock) });
  return between(label, next, tz);
}

/**
 * The rows of the groups `values` of one level.
 *
 * @internal
 */
export function groupsFilter(
  { field, period }: GroupingField,
  values: readonly unknown[],
  clock: PeriodClock,
): FilterExpr {
  const filled = values.filter((v) => v !== null && v !== undefined);
  const any: FilterExpr[] = [];
  if (period) any.push(...inPeriods(field, period, (filled as string[]).toSorted(), clock));
  else if (filled.length === 1) {
    any.push(conditionToExpr(field, { type: "eq", value: [filled[0] as string] }));
  } else if (filled.length > 1) any.push({ [field]: { $in: filled } } as FilterExpr);
  if (filled.length < values.length) any.push(period ? noPeriod(field) : isEmpty(field));
  return any.length === 1 ? any[0]! : { $or: any };
}

/**
 * The rows of none of the groups `values` of a field without periods. Databases differ in what
 * "none of these" does with a row without a value, so that is said apart.
 */
export function withoutGroupsFilter(field: string, values: readonly unknown[]): FilterExpr {
  const filled = values.filter((v) => v !== null && v !== undefined);
  const others = { [field]: { $nin: filled } } as FilterExpr;
  if (filled.length === values.length) return { $or: [others, { [field]: null }] };
  const notEmpty: FilterExpr = { [field]: { $ne: null } };
  return filled.length > 0 ? { $and: [notEmpty, others] } : notEmpty;
}

/**
 * The filter for the single rows of a group, from its path (the steps from the top level down): a
 * value, "is empty" for the empty group, and `>= start` and `< start of the next` for a period on
 * the clock of the query. Values keep their type. `undefined` for an empty path.
 */
export function groupFilter(
  path: readonly GroupStep[],
  clock: PeriodClock = {},
): FilterExpr | undefined {
  return mergeFilters(...path.map((step) => groupsFilter(step, [step.value], clock)));
}

/** A stable text for the path of a group, as the key of its row and of what is open. */
export function groupKey(path: readonly GroupStep[]): string {
  return stableValueKey(path.map(({ field, period, value }) => [field, period, value ?? null]));
}
