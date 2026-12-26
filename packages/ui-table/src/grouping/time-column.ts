import type { ColumnDef } from "@atscript/ui";
import { bucketLabel, type FilterExpr } from "@uniqu/core";
import {
  formatDay,
  parseTemporal,
  wallTimeOf,
  zonedWallTimeToEpoch,
  type TemporalPeriod,
} from "../filters/temporal";
import { periodZone, type PeriodClock } from "./group-filter";

// What a column with a time holds: moments (`number.timestamp`, `string.isoDate`), or whole days
// (`string.day`, `string.date`). Days have no zone: here each is that day in UTC, so that all reckoning
// with times holds for them on a clock in UTC.

export type TimeKind = "timestamp" | "isoDate" | "date";
type TimeColumn = Pick<ColumnDef, "path" | "valueKind">;

const DAY = 86_400_000;
/** The last day of four digits stands for no end. */
const LAST_DAY = "9999-12-31";
/** As the server compares texts, one with another offset or without a time is out of its order. */
const UTC_TEXT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

/** What `column` holds of time; `undefined` for any other column. */
export function timeKindOf({ valueKind }: Pick<ColumnDef, "valueKind">): TimeKind | undefined {
  return valueKind === "timestamp" || valueKind === "isoDate" || valueKind === "date"
    ? valueKind
    : undefined;
}

/**
 * The time a value of a filter says: a millisecond or a day. `undefined` when it is not certain what
 * the server compares it with.
 */
export function timeOfValue(kind: TimeKind, value: unknown): TemporalPeriod | undefined {
  if (kind === "timestamp") {
    if (typeof value !== "number") return undefined;
    return { start: Math.ceil(value), end: Math.floor(value) + 1 };
  }
  if (typeof value !== "string") return undefined;
  const time = parseTemporal(value);
  if (kind === "date") {
    if (time?.kind !== "day") return undefined;
    const start = Date.UTC(time.y, time.m - 1, time.d);
    return { start, end: value === LAST_DAY ? Infinity : start + DAY };
  }
  if (time?.kind !== "instant" || !UTC_TEXT.test(value)) return undefined;
  return { start: time.ms, end: time.ms + 1 };
}

const dayOf = (time: number): string => formatDay(wallTimeOf(time, "UTC"));

/** `time` as the column holds it: what our own filters send. */
function valueOfTime(kind: TimeKind, time: number): number | string {
  if (kind === "timestamp") return time;
  return kind === "date" ? dayOf(time) : new Date(time).toISOString();
}

/** The rows in a period. */
export function timeFilter(column: TimeColumn, { start, end }: TemporalPeriod): FilterExpr {
  const kind = timeKindOf(column)!;
  return {
    [column.path]: { $gte: valueOfTime(kind, start), $lt: valueOfTime(kind, end) },
  } as FilterExpr;
}

/** The rows until `time`, or on its day. */
export function untilFilter(column: TimeColumn, time: number): FilterExpr {
  const value = valueOfTime(timeKindOf(column)!, Math.floor(time));
  return { [column.path]: { $lte: value } } as FilterExpr;
}

/** The day of a value in a row, on the clock of the table; `undefined` for none, or no time. */
export function dayOfValue(kind: TimeKind, value: unknown, clock: PeriodClock): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (kind === "date") return parseTemporal(value)?.kind === "day" ? (value as string) : undefined;
  const at = kind === "timestamp" ? Number(value) : Date.parse(value as string);
  return Number.isNaN(at) ? undefined : (bucketLabel(at, "day", periodZone(clock)) ?? undefined);
}

export interface TimeReckoning {
  /** To compare and to name the times of the column by. */
  clock: PeriodClock & { now: number };
  /** What a running period ends with: now, or for days the end of today, which counts as a whole one. */
  end: number;
  /** The moment on the clock of the table: for a day its beginning there. */
  momentOf: (time: number) => number;
}

/** How to reckon with the times of `column`: see the top. */
export function reckoningOf(
  column: TimeColumn,
  clock: PeriodClock & { now: number },
): TimeReckoning {
  if (timeKindOf(column) !== "date") return { clock, end: clock.now, momentOf: (time) => time };
  const { y, m, d } = wallTimeOf(clock.now, clock.timeZone);
  const today = Date.UTC(y, m - 1, d);
  return {
    clock: { ...clock, timeZone: "UTC", now: today },
    end: today + DAY,
    momentOf(time) {
      const day = wallTimeOf(time, "UTC");
      return zonedWallTimeToEpoch(day.y, day.m, day.d, 0, 0, clock.timeZone);
    },
  };
}
