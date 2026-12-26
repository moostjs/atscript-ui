/** A date value read by {@link toDate}. */
export interface DateValue {
  /** The instant; a date-only value's is midnight UTC of its day. */
  date: Date;
  /**
   * A calendar date — a value with no time part (`2026-10-05`): write it in UTC
   * (`timeZone: "UTC"`, the `getUTC*` getters), where `date` is its midnight.
   */
  dateOnly: boolean;
}

/** The numeric date-only shapes of `string.date`; the first one is that of `string.day`. */
const DAY_SHAPES = [
  /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})$/, // YYYY-MM-DD
  /^(?<m>\d{2})\/(?<d>\d{2})\/(?<y>\d{4})$/, // MM/DD/YYYY
  /^(?<d>\d{2})-(?<m>\d{2})-(?<y>\d{4})$/, // DD-MM-YYYY
];
/** `D Month YYYY`: `Date` reads the month's name. */
const NAMED_DAY = /^(?<d>\d{1,2}) [A-Za-z]+ (?<y>\d{4})$/;

/**
 * Midnight UTC of the day `y`-`m`-`d` (`m` 1–12); `undefined` when there is no
 * such day (month 13, February 30). A year below 100 is that year, not 19xx.
 *
 * @internal Shared with `@atscript/ui-table` (its temporal filter values).
 */
export function utcDay(y: number, m: number, d: number): Date | undefined {
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? date
    : undefined;
}

/**
 * Midnight UTC of a date-only text's day: `null` when the text has a date-only
 * shape but names no day (`2026-13-01`, `31 February 2026`); `undefined` for a
 * text of any other shape.
 */
function calendarDay(text: string): Date | null | undefined {
  for (const shape of DAY_SHAPES) {
    const g = shape.exec(text)?.groups;
    if (g) return utcDay(+g.y!, +g.m!, +g.d!) ?? null;
  }
  const g = NAMED_DAY.exec(text)?.groups;
  if (!g) return undefined;
  // `Date` names the month; a day it rolled over (`31 February` → 3 March) is none.
  const named = new Date(text);
  return (named.getDate() === +g.d! && utcDay(+g.y!, named.getMonth() + 1, +g.d!)) || null;
}

/**
 * A date value: a `Date`, epoch milliseconds, or a text `Date`
 * reads (an ISO instant, …); `undefined` when it is empty, no valid date or
 * the epoch instant — `0`, an unset numeric timestamp (the calendar date
 * `1970-01-01` is a date). The one date reader of the form's date inputs and
 * the table's date cells.
 *
 * The time-zone rule: a calendar date — a value with no time part, a `string.day` or the
 * `string.date` shapes `YYYY-MM-DD`, `MM/DD/YYYY`, `DD-MM-YYYY`, `D Month YYYY` —
 * is the same day in every time zone (`dateOnly`). The zone applies only to a
 * value that carries a time (a number, a `Date`, a text with a time): a form's
 * date input shows it on the local clock (the clock a native date input edits),
 * a table cell in the cell time zone (`provideCellLocale`, else the runtime's).
 */
export function toDate(value: unknown): DateValue | undefined {
  const day = typeof value === "string" ? calendarDay(value) : undefined;
  if (day !== undefined) return day ? { date: day, dateOnly: true } : undefined;
  const date =
    value instanceof Date
      ? value
      : typeof value === "number" || typeof value === "string"
        ? new Date(value)
        : undefined;
  const time = date?.getTime() ?? 0;
  return date && Number.isFinite(time) && time !== 0 ? { date, dateOnly: false } : undefined;
}
