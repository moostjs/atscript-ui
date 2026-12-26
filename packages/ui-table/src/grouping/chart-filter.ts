import type { ColumnDef, PeriodUnit } from "@atscript/ui";
import { bucketLabel, type FilterExpr } from "@uniqu/core";
import { valuesOfExpr } from "../filters/amount-filter";
import { columnFilter } from "../filters/column-filter";
import { conditionToExpr } from "../filters/condition-to-expr";
import { isFilled } from "../filters/filter-conditions";
import type { FilterCondition } from "../filters/filter-types";
import { encodeFilterExpr } from "../filters/encode-expr";
import { filtersToUniqueryFilter } from "../filters/filters-to-uniquery";
import { filterExprFields } from "../filters/uniquery-to-filters";
import { formatDay, parseTemporal, wallTimeOf, type TemporalPeriod } from "../filters/temporal";
import { createColumnValueEncoder } from "../filters/value-encoder";
import { periodRange, periodWeekStart, periodZone, type PeriodClock } from "./group-filter";
import { timeKindOf, timeOfValue, type TimeKind } from "./time-column";
import { numberText } from "./totals-query";

// What a chart writes into the filter of its field when a point is chosen, and what it reads there.

type Conditions = readonly FilterCondition[];

export function sameConditions(a: Conditions, b: Conditions): boolean {
  const keyOf = (list: Conditions) =>
    JSON.stringify(list.map(({ type, value }) => [type, ...value]));
  return a === b || keyOf(a) === keyOf(b);
}

// ── Values ───────────────────────────────────────────────────

/** The text `""`: as the value of an "equals" it would be a condition not filled in yet. */
const EMPTY_TEXT = "^$";

/**
 * The values `conditions` choose, `null` for "is empty"; `undefined` when one of them is no plain
 * choice of a value: a range, a part of a text, a "not".
 */
export function chosenValues(column: ColumnDef, conditions: Conditions): unknown[] | undefined {
  const values = conditions.filter(isFilled).map((condition) => chosenValue(column, condition));
  return values.includes(undefined) ? undefined : values;
}

function chosenValue(column: ColumnDef, condition: FilterCondition): unknown {
  const { type, value } = condition;
  const [given] = value;
  if (type === "null") return null;
  if (type === "regex") return given === EMPTY_TEXT || given === `/${EMPTY_TEXT}/` ? "" : undefined;
  if (type !== "eq") return undefined;
  const { path } = column;
  // For the server a day or an instant is a range; it is one value where it is stored in this form.
  const { encoding } = columnFilter(column);
  const time = parseTemporal(given);
  if (encoding === "date" && time) return time.kind === "day" ? given : undefined;
  const encoded = createColumnValueEncoder([column])(path, condition);
  const plain = valuesOfExpr(encoded ?? conditionToExpr(path, condition), path);
  if (plain) return plain[0];
  const isStored =
    time?.kind === "instant" && encoding === "iso" && new Date(time.ms).toISOString() === given;
  return isStored ? given : undefined;
}

export function isSameValue(column: ColumnDef, a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const isExact = column.valueKind === "decimal" || column.valueKind === "long";
  return (
    isExact && typeof a === "string" && typeof b === "string" && numberText(a) === numberText(b)
  );
}

/** The filter that finds the rows with `value`; `undefined` when the column has none for it. */
export function valueConditions(column: ColumnDef, value: unknown): FilterCondition[] | undefined {
  let condition: FilterCondition;
  if (value === null) condition = { type: "null", value: [] };
  else if (value === "") condition = { type: "regex", value: [EMPTY_TEXT] };
  else if (["string", "number", "boolean"].includes(typeof value)) {
    condition = { type: "eq", value: [value as string] };
  } else return undefined;
  if (!isOffered(column, condition)) return undefined;
  const found = chosenValues(column, [condition]);
  return found && isSameValue(column, found[0], value) ? [condition] : undefined;
}

const isOffered = (column: ColumnDef, { type }: FilterCondition): boolean =>
  columnFilter(column).conditions.includes(type);

// ── Time ─────────────────────────────────────────────────────

/** Times apart from each other, in their order; `Infinity` for one without an end. */
export type TimeRanges = readonly TemporalPeriod[];

export const ALL_TIME: TimeRanges = [{ start: -Infinity, end: Infinity }];

function joinRanges(ranges: TimeRanges): TimeRanges {
  const out: TemporalPeriod[] = [];
  for (const { start, end } of ranges.toSorted((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (start >= end) continue;
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else out.push({ start, end });
  }
  return out;
}

/** The times that are in both. */
export const commonRanges = (a: TimeRanges, b: TimeRanges): TimeRanges =>
  a.flatMap((one) =>
    b
      .map((other) => ({
        start: Math.max(one.start, other.start),
        end: Math.min(one.end, other.end),
      }))
      .filter(({ start, end }) => start < end),
  );

/** Whether `inner` is something, and all of it is in `ranges`. */
export const hasRanges = (ranges: TimeRanges, inner: TimeRanges): boolean =>
  inner.length > 0 &&
  inner.every(({ start, end }) => ranges.some((one) => one.start <= start && end <= one.end));

/**
 * The times `conditions` let through on a column with a time, and `others` with them, such as a
 * second bound in an address; `undefined` when that is not certain. `now` of the clock is what "today"
 * goes by. Those of a column with days are in UTC (`reckoningOf`).
 */
export function rangesOfConditions(
  column: ColumnDef,
  conditions: Conditions,
  clock: PeriodClock & { now?: number },
  others: readonly FilterExpr[] = [],
): TimeRanges | undefined {
  const encode = createColumnValueEncoder([column], clock);
  const { now = Date.now() } = clock;
  const filters = { [column.path]: [...conditions] };
  const exprs = [
    filtersToUniqueryFilter(filters, { encode, now }),
    ...others.map((expr) => encodeFilterExpr(expr, encode, now)),
  ];
  return rangesOfExpr(
    { $and: exprs.filter((expr) => expr !== undefined) },
    column.path,
    kindOf(column),
  );
}

const kindOf = (column: ColumnDef): TimeKind => timeKindOf(column) ?? "timestamp";

function rangesOfExpr(
  expr: FilterExpr | undefined,
  field: string,
  kind: TimeKind,
): TimeRanges | undefined {
  let all = ALL_TIME;
  for (const [key, operand] of Object.entries((expr ?? {}) as Record<string, unknown>)) {
    let ranges: TimeRanges | undefined;
    if (key === "$and" || key === "$or") {
      const parts = (operand as FilterExpr[]).map((one) => rangesOfExpr(one, field, kind));
      const known = parts.filter((one) => one !== undefined);
      if (known.length === parts.length) {
        ranges = key === "$or" ? joinRanges(known.flat()) : known.reduce(commonRanges, ALL_TIME);
      }
    } else if (key === field) ranges = rangesOfOperand(operand, kind);
    if (!ranges) return undefined;
    all = commonRanges(all, ranges);
  }
  return all;
}

/**
 * The times a whole filter lets through on `field`, a timestamp unless `kind` says else, whatever it says of other fields;
 * `undefined` when that is not certain, or goes by another field.
 */
export function rangesOfFilter(
  expr: FilterExpr | undefined,
  field: string,
  kind: TimeKind = "timestamp",
): TimeRanges | undefined {
  let all = ALL_TIME;
  for (const [key, operand] of Object.entries((expr ?? {}) as Record<string, unknown>)) {
    const part = { [key]: operand } as FilterExpr;
    if (!filterExprFields(part).includes(field)) continue;
    const parts = key === "$and" ? (operand as FilterExpr[]) : undefined;
    const ranges = parts
      ? parts.map((one) => rangesOfFilter(one, field, kind))
      : [isNotEmpty(part[field as never]) ? ALL_TIME : rangesOfExpr(part, field, kind)];
    for (const one of ranges) {
      if (!one) return undefined;
      all = commonRanges(all, one);
    }
  }
  return all;
}

/** "Not empty" cuts nothing off a period: a row without a time is in none. */
const isNotEmpty = (operand: unknown): boolean =>
  JSON.stringify(operand) === JSON.stringify({ $ne: null });

function rangesOfOperand(operand: unknown, kind: TimeKind): TimeRanges | undefined {
  const ops = operand === null || typeof operand !== "object" ? { $eq: operand } : operand;
  let all = ALL_TIME;
  for (const [op, value] of Object.entries(ops)) {
    const ranges = op === "$exists" ? (value ? ALL_TIME : []) : rangesOfOp(op, value, kind);
    if (!ranges) return undefined;
    all = commonRanges(all, ranges);
  }
  return all;
}

function rangesOfOp(op: string, value: unknown, kind: TimeKind): TimeRanges | undefined {
  if ((op === "$in" || op === "$nin") && Array.isArray(value)) {
    const each = value.map((one) => rangesOfOp(op === "$in" ? "$eq" : "$ne", one, kind));
    if (!each.every((one) => one !== undefined)) return undefined;
    return op === "$in" ? joinRanges(each.flat()) : each.reduce(commonRanges, ALL_TIME);
  }
  const time = timeOfValue(kind, value);
  if (!time) return undefined;
  const { start: from, end: next } = time;
  switch (op) {
    case "$eq":
      return joinRanges([{ start: from, end: next }]);
    case "$ne":
      return joinRanges([
        { start: -Infinity, end: from },
        { start: next, end: Infinity },
      ]);
    case "$gt":
      return [{ start: next, end: Infinity }];
    case "$gte":
      return [{ start: from, end: Infinity }];
    case "$lt":
      return [{ start: -Infinity, end: from }];
    case "$lte":
      return [{ start: -Infinity, end: next }];
    default:
      return undefined;
  }
}

const isSameRange = (a: TimeRanges | undefined, b: TemporalPeriod): boolean =>
  a?.length === 1 && a[0]!.start === b.start && a[0]!.end === b.end;

/** Whether `conditions` say exactly one period of a chart: a month where it shows months. */
export function isOnePeriod(
  column: ColumnDef,
  conditions: Conditions,
  unit: PeriodUnit,
  clock: PeriodClock,
): boolean {
  const ranges = rangesOfConditions(column, conditions, clock);
  const start = ranges?.[0]?.start ?? -Infinity;
  if (!Number.isFinite(start)) return false;
  const label = bucketLabel(start, unit, periodZone(clock), periodWeekStart(clock));
  return label !== null && isSameRange(ranges, periodRange(label, unit, clock));
}

/**
 * The filter for the times `ranges` in the words of a user: a month, a day, from one day to another,
 * else with hours and minutes. `undefined` when these words mean another time: of an hour that comes
 * twice they mean the first one alone.
 */
export function rangeConditions(
  column: ColumnDef,
  ranges: TimeRanges,
  clock: PeriodClock,
): FilterCondition[] | undefined {
  const [range] = ranges;
  if (ranges.length !== 1 || !Number.isFinite(range!.start + range!.end)) return undefined;
  const wordsOf = (at: number) => {
    const wall = wallTimeOf(at, clock.timeZone);
    const time = [wall.h, wall.mi].map((n) => String(n).padStart(2, "0")).join(":");
    return { day: formatDay(wall), minute: `${formatDay(wall)}T${time}` };
  };
  const first = wordsOf(range!.start);
  const last = wordsOf(range!.end - 1);
  const said: FilterCondition[] = [
    { type: "eq", value: [first.day.slice(0, 7)] },
    { type: "eq", value: [first.day] },
    { type: "bw", value: [first.day, last.day] },
    { type: "bw", value: [first.minute, last.minute] },
  ];
  const right = said.find(
    (condition) =>
      isOffered(column, condition) &&
      isSameRange(rangesOfConditions(column, [condition], clock), range!),
  );
  return right && [right];
}
