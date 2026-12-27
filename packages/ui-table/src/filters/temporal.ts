import { getUiTexts, utcDay, type UiT } from "@atscript/ui";
import { getZoneFormat } from "../utils/intl-cache";
import type { FilterCondition } from "./filter-types";

/**
 * Temporal filter values and the encoder that turns them into what the
 * server's filter guard accepts.
 *
 * The filter MODEL stays in calendar terms (`2026-10-05`, `today-6`, `month`):
 * URLs and presets keep that human-readable, relative form. A value is encoded
 * to epoch milliseconds / ISO strings / `YYYY-MM-DD` only when the query is
 * built, in the viewer's time zone — see `createColumnValueEncoder`.
 */

/** A half-open period `[start, end)` in epoch milliseconds. */
export interface TemporalPeriod {
  start: number;
  end: number;
}

export interface TemporalOptions {
  /** IANA time zone; the runtime's local zone when omitted (or invalid). */
  timeZone?: string;
  /** First day of the week, `1` = Monday … `7` = Sunday. Default `1`. */
  weekStart?: number;
  /** "Now" in epoch ms — `Date.now()` when omitted. Read per call. */
  now?: number;
}

// ── Value grammar ────────────────────────────────────────────

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MINUTE_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const RELATIVE_RE = /^(today|week|month|year)(?:-(\d{1,4}))?$/;
const INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

export type RelativeUnit = "today" | "week" | "month" | "year";

export type ParsedTemporal =
  | { kind: "day"; y: number; m: number; d: number }
  | { kind: "minute"; y: number; m: number; d: number; h: number; mi: number }
  | { kind: "month"; y: number; m: number }
  | { kind: "relative"; unit: RelativeUnit; n: number }
  | { kind: "instant"; ms: number }
  | { kind: "epoch"; ms: number };

/** Parse a temporal value; `undefined` when it is not one. @internal */
export function parseTemporal(v: unknown): ParsedTemporal | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? { kind: "epoch", ms: v } : undefined;
  if (typeof v !== "string") return undefined;
  let m = DAY_RE.exec(v);
  if (m) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    return utcDay(y, mo, d) ? { kind: "day", y, m: mo, d } : undefined;
  }
  m = MINUTE_RE.exec(v);
  if (m) {
    const [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], +m[4], +m[5]];
    return utcDay(y, mo, d) && h < 24 && mi < 60
      ? { kind: "minute", y, m: mo, d, h, mi }
      : undefined;
  }
  m = MONTH_RE.exec(v);
  if (m) {
    const [y, mo] = [+m[1], +m[2]];
    return mo >= 1 && mo <= 12 ? { kind: "month", y, m: mo } : undefined;
  }
  m = RELATIVE_RE.exec(v);
  if (m) return { kind: "relative", unit: m[1] as RelativeUnit, n: m[2] ? +m[2] : 0 };
  if (INSTANT_RE.test(v)) {
    const ms = Date.parse(v);
    return Number.isNaN(ms) ? undefined : { kind: "instant", ms };
  }
  return undefined;
}

/** Whether `v` names one day, or a moment in it: no month, week or year. @internal */
export function isOneDay(v: unknown): boolean {
  const p = parseTemporal(v);
  return !!p && p.kind !== "month" && !(p.kind === "relative" && p.unit !== "today");
}

/** The grammar kind of a temporal value (`"day"`, `"minute"`, …); `undefined` when it is not one. */
export function temporalKind(v: unknown): ParsedTemporal["kind"] | undefined {
  return parseTemporal(v)?.kind;
}

/**
 * Whether `v` is a temporal filter value: a day (`2026-10-05`), minute
 * (`2026-10-05T14:30`), month (`2026-10`), relative token (`today`,
 * `today-6`, `week`, `week-1`, `month`, `year`, …), ISO instant with `Z` or an
 * offset, or an epoch-millisecond number.
 */
export function isTemporalValue(v: unknown): boolean {
  return parseTemporal(v) !== undefined;
}

// ── Time-zone math ───────────────────────────────────────────

/** A usable zone name, or `undefined` for the runtime's local zone (an unknown zone warns once). */
function usableZone(tz: string | undefined): string | undefined {
  return tz && getZoneFormat(tz) ? tz : undefined;
}

// A zone's offset only changes at a transition, and every transition falls on
// a quarter hour of UTC, so one lookup per quarter hour is exact.
const QUARTER_MS = 900_000;
const DAY_MS = 86_400_000;
const LAST_INSTANT = 8.64e15;
const MAX_OFFSETS = 5000;
/** By zone, then by instant. */
const offsets = new Map<string, Map<number, number>>();
let offsetCount = 0;

/** `wall time as if UTC` minus the instant: the zone's UTC offset at `instant`, in ms. */
function zoneOffset(instant: number, zone: string): number {
  const day = Math.floor(instant / DAY_MS) * DAY_MS;
  const offset = offsetAt(day, zone);
  // WHY: no zone changes its clock twice within a day (a week is the least there ever was), so the
  // same offset at both ends holds for the whole day. A column of moments then asks the formatter,
  // which is slow, once a day and not for each quarter hour.
  if (offsetAt(Math.min(day + DAY_MS, LAST_INSTANT), zone) === offset) return offset;
  return offsetAt(Math.floor(instant / QUARTER_MS) * QUARTER_MS, zone);
}

function offsetAt(instant: number, zone: string): number {
  let known = offsets.get(zone);
  if (!known) offsets.set(zone, (known = new Map()));
  let offset = known.get(instant);
  if (offset === undefined) {
    const n: Record<string, number> = {};
    for (const p of getZoneFormat(zone)!.formatToParts(new Date(instant))) {
      if (p.type !== "literal") n[p.type] = +p.value;
    }
    offset = Date.UTC(n.year, n.month - 1, n.day, n.hour, n.minute, n.second) - instant;
    if (++offsetCount > MAX_OFFSETS) {
      offsets.clear();
      offsets.set(zone, (known = new Map()));
      offsetCount = 1;
    }
    known.set(instant, offset);
  }
  return offset;
}

/**
 * The instant at which `tz`'s wall clock reads `y-mo-d h:mi` (month 1-based;
 * overflowing fields normalize like `Date.UTC`). With no zone, the runtime's
 * local zone. A wall time skipped by a DST jump takes the later valid instant;
 * a repeated one the earlier.
 *
 * @internal
 */
export function zonedWallTimeToEpoch(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  tz?: string,
): number {
  const zone = usableZone(tz);
  if (!zone) {
    return new Date(y, mo - 1, d, h, mi).getTime();
  }
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const before = zoneOffset(guess - 86_400_000, zone);
  const after = zoneOffset(guess + 86_400_000, zone);
  const valid: number[] = [];
  for (const off of new Set([before, after])) {
    const t = guess - off;
    if (zoneOffset(t, zone) === off) valid.push(t);
  }
  // Two: the clock repeats (take the first). None: it jumps over (the offset
  // from before the jump lands on the later side).
  return valid.length > 0 ? Math.min(...valid) : guess - before;
}

/** @internal */
export interface WallDate {
  y: number;
  m: number;
  d: number;
}

interface WallTime extends WallDate {
  h: number;
  mi: number;
  s: number;
}

/** The wall-clock reading of `instant` on `tz`'s clock (the local zone when `tz` is unusable). @internal */
export function wallTimeOf(instant: number, tz: string | undefined): WallTime {
  const zone = usableZone(tz);
  const shifted = new Date(
    zone
      ? instant + zoneOffset(instant, zone)
      : instant - new Date(instant).getTimezoneOffset() * 60_000,
  );
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
    h: shifted.getUTCHours(),
    mi: shifted.getUTCMinutes(),
    s: shifted.getUTCSeconds(),
  };
}

/** A calendar date; `m` and `d` may run over (`m: 13` is January). `Date.UTC` reads the years 0–99 as 19xx. */
function calendarDate(y: number, m: number, d: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return date;
}

function wallDate(y: number, m: number, d: number): WallDate {
  const date = calendarDate(y, m, d);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

/** @internal */
export const addDays = (date: WallDate, days: number): WallDate =>
  wallDate(date.y, date.m, date.d + days);

const dayOfWeek = (date: WallDate): number => calendarDate(date.y, date.m, date.d).getUTCDay() || 7;

/** `YYYY-MM-DD` of a calendar date. @internal */
export function formatDay(date: WallDate): string {
  return `${String(date.y).padStart(4, "0")}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

// ── Periods ──────────────────────────────────────────────────

/** What a period needs besides the value: the zone, the week start and "today" (resolved on first use). @internal */
export interface PeriodContext {
  tz?: string;
  weekStart?: number;
  today: () => WallDate;
}

/** Calendar days, from `first` until the day before `next`. @internal */
export interface CalendarPeriod {
  first: WallDate;
  next: WallDate;
}

/**
 * The days a day, a month or a relative value denotes: the same in every zone, but for which day
 * is "today". `undefined` for a moment (a minute, an instant, an epoch number). @internal
 */
export function calendarPeriodOf(
  p: ParsedTemporal,
  ctx: PeriodContext,
): CalendarPeriod | undefined {
  const days = (first: WallDate, count: number) => ({ first, next: addDays(first, count) });
  const months = (y: number, m: number, count: number) => ({
    first: wallDate(y, m, 1),
    next: wallDate(y, m + count, 1),
  });
  if (p.kind === "day") return days(wallDate(p.y, p.m, p.d), 1);
  if (p.kind === "month") return months(p.y, p.m, 1);
  if (p.kind !== "relative") return undefined;
  const today = ctx.today();
  switch (p.unit) {
    case "today":
      return days(addDays(today, -p.n), 1);
    case "week": {
      const weekStart = Math.min(7, Math.max(1, Math.trunc(ctx.weekStart ?? 1)));
      const back = (dayOfWeek(today) - weekStart + 7) % 7;
      return days(addDays(today, -back - 7 * p.n), 7);
    }
    case "month":
      return months(today.y, today.m - p.n, 1);
    default:
      return months(today.y - p.n, 1, 12);
  }
}

/** The period an already parsed temporal value denotes. @internal */
export function periodOf(p: ParsedTemporal, ctx: PeriodContext): TemporalPeriod {
  if (p.kind === "instant" || p.kind === "epoch") return { start: p.ms, end: p.ms + 1 };
  if (p.kind === "minute") {
    const start = zonedWallTimeToEpoch(p.y, p.m, p.d, p.h, p.mi, ctx.tz);
    return { start, end: start + 60_000 };
  }
  const { first, next } = calendarPeriodOf(p, ctx)!;
  const midnight = ({ y, m, d }: WallDate) => zonedWallTimeToEpoch(y, m, d, 0, 0, ctx.tz);
  return { start: midnight(first), end: midnight(next) };
}

/** The period context for `opts`: "today" is read from `now` (or the clock) once, when first needed. @internal */
export function periodContext(opts: TemporalOptions, now = opts.now ?? Date.now()): PeriodContext {
  let today: WallDate | undefined;
  return {
    tz: opts.timeZone,
    weekStart: opts.weekStart,
    today: () => (today ??= wallTimeOf(now, opts.timeZone)),
  };
}

/**
 * The period a temporal value denotes in the given zone; `undefined` when it
 * is not temporal.
 *
 * @internal
 */
export function resolveTemporalPeriod(
  v: string | number,
  opts: TemporalOptions = {},
): TemporalPeriod | undefined {
  const parsed = parseTemporal(v);
  return parsed && periodOf(parsed, periodContext(opts));
}

/**
 * A temporal value as the text a native date input holds: the start of the
 * period it denotes on the zone's clock — `YYYY-MM-DD` (`"day"`) or
 * `YYYY-MM-DDTHH:mm` (`"minute"`). Used to turn a relative token or an epoch
 * number into something editable. `undefined` for a non-temporal value.
 *
 * @internal Shared with `@atscript/vue-table`.
 */
export function temporalInputValue(
  v: string | number,
  precision: "day" | "minute",
  opts: TemporalOptions = {},
): string | undefined {
  const period = resolveTemporalPeriod(v, opts);
  if (!period) return undefined;
  const t = wallTimeOf(period.start, opts.timeZone);
  const day = formatDay(t);
  return precision === "day"
    ? day
    : `${day}T${String(t.h).padStart(2, "0")}:${String(t.mi).padStart(2, "0")}`;
}

// ── Shortcuts ────────────────────────────────────────────────

/** A one-click temporal filter. Its conditions use relative tokens, so a saved filter stays relative. */
export interface TemporalShortcut {
  id: string;
  label: string;
  conditions: FilterCondition[];
}

const eq = (v: string): FilterCondition => ({ type: "eq", value: [v] });
const bw = (a: string, b: string): FilterCondition => ({ type: "bw", value: [a, b] });

/**
 * The shortcuts by id, each with its label's UI text code.
 *
 * @internal Shared with `temporal-format`.
 */
export const TEMPORAL_SHORTCUTS: readonly {
  id: string;
  code: string;
  condition: FilterCondition;
}[] = [
  { id: "today", code: "UI_DATE_TODAY", condition: eq("today") },
  { id: "yesterday", code: "UI_DATE_YESTERDAY", condition: eq("today-1") },
  { id: "last-7-days", code: "UI_DATE_LAST_7_DAYS", condition: bw("today-6", "today") },
  { id: "last-30-days", code: "UI_DATE_LAST_30_DAYS", condition: bw("today-29", "today") },
  { id: "this-week", code: "UI_DATE_THIS_WEEK", condition: eq("week") },
  { id: "last-week", code: "UI_DATE_LAST_WEEK", condition: eq("week-1") },
  { id: "this-month", code: "UI_DATE_THIS_MONTH", condition: eq("month") },
  { id: "last-month", code: "UI_DATE_LAST_MONTH", condition: eq("month-1") },
  { id: "this-year", code: "UI_DATE_THIS_YEAR", condition: eq("year") },
];

/**
 * Quick temporal filters for a date or date-time filter (both offer the same). They carry relative
 * tokens (`today-6`…`today`), so "Last 7 days" means the last 7 days whenever
 * the filter is applied — in a preset or a shared link too. Labels are UI
 * texts (`UI_DATE_*`) read with `t` — the active UI locale's by default.
 *
 * Replaces the absolute {@link dateShortcuts}.
 */
export function temporalShortcuts(t: UiT = getUiTexts().t): TemporalShortcut[] {
  return TEMPORAL_SHORTCUTS.map(({ id, code, condition }) => ({
    id,
    label: t(code),
    conditions: [{ type: condition.type, value: [...condition.value] }],
  }));
}
