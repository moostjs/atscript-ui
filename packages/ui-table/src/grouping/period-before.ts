import { bucketLabel } from "@uniqu/core";
import {
  addDays,
  formatDay,
  wallTimeOf,
  zonedWallTimeToEpoch,
  type TemporalPeriod,
  type WallDate,
} from "../filters/temporal";
import { getDateTimeFormat } from "../utils/intl-cache";
import type { TimeRanges } from "./chart-filter";
import { periodRange, periodZone, type PeriodClock } from "./group-filter";

/**
 * What a period is compared with: the same days one year earlier, or the period right before it.
 * `false`: with nothing.
 */
export type PeriodCompare = "year" | "before" | false;

/**
 * Why there is no period before: no filter on the time, one without a first day, several periods, a
 * filter that says no time, or a period that has not begun.
 */
export type NoPeriodBefore = "all" | "open" | "several" | "unclear" | "ahead";

export interface ComparedPeriods {
  /** The period of the filter, when it is a single one; a running one ends now, at the whole minute. */
  now?: TemporalPeriod;
  /** `now` is not all of the period of the filter. */
  isRunning?: boolean;
  before?: TemporalPeriod;
  /** Why there is no single period with a beginning, or none that has begun. */
  why?: NoPeriodBefore;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** A moment on the clock of the table; as the end of a period, midnight is 24:00 of the day before. */
interface Moment {
  day: WallDate;
  h: number;
  mi: number;
  /** What a filter by the second adds to the minute. */
  rest: number;
}

function createCalendar({ timeZone }: PeriodClock) {
  const at = ({ y, m, d }: WallDate, h = 0, mi = 0) =>
    zonedWallTimeToEpoch(y, m, d, h, mi, timeZone);
  /** The day `time` is the first moment of. Where the clock jumps at midnight that is not 0:00. */
  function dayBegunAt(time: number): WallDate | undefined {
    const { y, m, d } = wallTimeOf(time, timeZone);
    const day = { y, m, d };
    return at(day) === time ? day : undefined;
  }
  function momentOf(time: number, isEnd: boolean): Moment {
    const day = dayBegunAt(time);
    if (day)
      return isEnd
        ? { day: addDays(day, -1), h: 24, mi: 0, rest: 0 }
        : { day, h: 0, mi: 0, rest: 0 };
    const { y, m, d, h, mi } = wallTimeOf(time, timeZone);
    return { day: { y, m, d }, h, mi, rest: time - Math.floor(time / MINUTE) * MINUTE };
  }
  return { at, dayBegunAt, momentOf };
}

const dayNumber = ({ y, m, d }: WallDate): number => Date.UTC(y, m - 1, d) / DAY;
const monthNumber = ({ y, m }: WallDate): number => y * 12 + m - 1;
const isSameDay = (a: WallDate, b: WallDate): boolean => dayNumber(a) === dayNumber(b);

/** The first of the month `months` earlier. */
function firstOfMonth(day: WallDate, months: number): WallDate {
  const n = monthNumber(day) - months;
  return { y: Math.floor(n / 12), m: (((n % 12) + 12) % 12) + 1, d: 1 };
}

/**
 * The period that the filter `ranges` says and the one it is compared with, on the clock of the
 * table. Days and hours are those of the wall clock, so a change to summer time moves nothing.
 *
 * - A running period ends now, and the one before at the same time of its day.
 * - Whole months are compared with whole months, however long they are.
 * - `"year"`: the same days one year earlier. `"before"`: whole months go back by as many months,
 *   anything else by its length in days.
 * - A day the month does not have (29 February, 31 September) is its last one. A period that began
 *   before that day has all of it.
 */
export function comparePeriods(
  ranges: TimeRanges | undefined,
  compare: PeriodCompare,
  clock: PeriodClock & { now: number },
): ComparedPeriods {
  if (!ranges || ranges.length === 0) return { why: "unclear" };
  if (ranges.length > 1) return { why: "several" };
  const [{ start, end: fullEnd }] = ranges as [TemporalPeriod];
  if (start === -Infinity) return { why: fullEnd === Infinity ? "all" : "open" };
  const cut = Math.floor(clock.now / MINUTE) * MINUTE;
  if (start >= cut) {
    return { ...(fullEnd < Infinity && { now: { start, end: fullEnd } }), why: "ahead" };
  }
  const end = Math.min(fullEnd, cut);
  const out: ComparedPeriods = { now: { start, end }, isRunning: end < fullEnd };
  if (!compare) return out;
  return { ...out, before: periodBefore({ start, end }, fullEnd, compare, clock) };
}

function periodBefore(
  { start, end }: TemporalPeriod,
  fullEnd: number,
  compare: "year" | "before",
  clock: PeriodClock,
): TemporalPeriod {
  const { at, dayBegunAt, momentOf } = createCalendar(clock);
  const first = momentOf(start, false);
  const last = momentOf(end, true);
  const timeAt = ({ h, mi, rest }: Moment, day: WallDate) => at(day, h, mi) + rest;

  const firstDay = dayBegunAt(start);
  /** The day after a period of whole months: the first of the next one. */
  const monthsEnd = (time: number) => {
    const day = firstDay?.d === 1 && Number.isFinite(time) ? dayBegunAt(time) : undefined;
    return day?.d === 1 ? day : undefined;
  };
  const byMonths = (months: number): TemporalPeriod => {
    const after = monthsEnd(end);
    if (after)
      return { start: at(firstOfMonth(firstDay!, months)), end: at(firstOfMonth(after, months)) };
    const back = (day: WallDate) => {
      const month = firstOfMonth(day, months);
      const length = addDays(firstOfMonth(month, -1), -1).d;
      return { day: { ...month, d: Math.min(day.d, length) }, isShort: day.d > length };
    };
    const from = back(first.day).day;
    const to = back(last.day);
    const isWhole = to.isShort && !isSameDay(from, to.day);
    return { start: timeAt(first, from), end: isWhole ? at(to.day, 24) : timeAt(last, to.day) };
  };
  if (compare === "year") return byMonths(12);

  const after = monthsEnd(fullEnd);
  if (after) return byMonths(monthNumber(after) - monthNumber(firstDay!));
  const wallTime = ({ day, h, mi, rest }: Moment) =>
    dayNumber(day) * DAY + (h * 60 + mi) * MINUTE + rest;
  const length =
    wallTime(Number.isFinite(fullEnd) ? momentOf(fullEnd, true) : last) - wallTime(first);
  // Of an hour that comes twice the length may be nothing on the wall clock.
  const days = Math.max(1, Math.ceil(length / DAY));
  const back = (moment: Moment) => timeAt(moment, addDays(moment.day, -days));
  return { start: back(first), end: back(last) };
}

/**
 * A period in words: `2025`, `March 2026`, `Jan – Mar 2026`, `1 Jan – 9 Oct 2026`, a day, and with its
 * hours when it does not begin or end with a day. `isRunning`: its end is now, and only the day of it
 * is said. Without an end or a beginning the text is empty.
 */
export function periodText(
  { start, end }: TemporalPeriod,
  clock: PeriodClock,
  locale?: string,
  isRunning = false,
): string {
  if (!Number.isFinite(start + end)) return "";
  const { dayBegunAt } = createCalendar(clock);
  const first = dayBegunAt(start);
  const next = dayBegunAt(end);
  const last = wallTimeOf(end - 1, clock.timeZone);
  // The wall clock written as UTC: a zone the runtime does not know has one here, too.
  const utc = ({ y, m, d }: WallDate, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi);
  const text = (from: number, to: number, format: Intl.DateTimeFormatOptions) =>
    getDateTimeFormat(locale, { ...format, timeZone: "UTC" }).formatRange(from, to);
  if (first?.d === 1 && next?.d === 1) {
    const months = monthNumber(next) - monthNumber(first);
    const [from, to] = [utc(first), utc(last)];
    if (months === 12 && first.m === 1) return text(from, from, { year: "numeric" });
    if (months === 1) return text(from, from, { month: "long", year: "numeric" });
    return text(from, to, { month: "short", year: "numeric" });
  }
  const day = { day: "numeric", month: "short", year: "numeric" } as const;
  if (first && (next || isRunning)) return text(utc(first), utc(last), day);
  const from = wallTimeOf(start, clock.timeZone);
  const to = wallTimeOf(end, clock.timeZone);
  return text(utc(from, from.h, from.mi), utc(to, to.h, to.mi), {
    ...day,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** The day of `time`: `9 Oct 2026`. */
export function dayText(time: number, clock: PeriodClock, locale?: string): string {
  const day = wallTimeOf(time, clock.timeZone);
  return inUtc(day, { day: "numeric", month: "short", year: "numeric" }, locale);
}

/** The month of `label` in a few letters: `Oct 2025`. */
export function monthText(label: string, locale?: string): string {
  const [y, m] = label.split("-").map(Number) as [number, number];
  return inUtc({ y, m, d: 1 }, { month: "short", year: "numeric" }, locale);
}

const inUtc = ({ y, m, d }: WallDate, format: Intl.DateTimeFormatOptions, locale?: string) =>
  getDateTimeFormat(locale, { ...format, timeZone: "UTC" }).format(Date.UTC(y, m - 1, d));

/**
 * The last `count` months that are over, or those until the last one of a period that ended before
 * the present month. `labels` are those of the groups by month.
 */
export function lastMonths(
  count: number,
  clock: PeriodClock & { now: number },
  period?: TemporalPeriod,
): { labels: string[]; range: TemporalPeriod } | undefined {
  const labelOf = (time: number) => bucketLabel(time, "month", periodZone(clock));
  const present = labelOf(clock.now);
  if (!present) return undefined;
  const isOver = period && period.end <= periodRange(present, "month", clock).start;
  const next = isOver ? labelOf(period.end - 1) : present;
  if (!next) return undefined;
  const [y, m] = next.split("-").map(Number) as [number, number];
  // One further on where that month counts itself.
  const from = isOver ? count - 1 : count;
  const labels = Array.from({ length: count }, (_, i) =>
    formatDay(firstOfMonth({ y, m, d: 1 }, from - i)),
  );
  const rangeOf = (label: string) => periodRange(label, "month", clock);
  return {
    labels,
    range: { start: rangeOf(labels[0]!).start, end: rangeOf(labels.at(-1)!).end },
  };
}
