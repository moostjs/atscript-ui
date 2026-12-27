import type { ColumnDef, PeriodUnit } from "@atscript/ui";
import { parseTemporal } from "../filters/temporal";
import { periodSeries } from "./chart-scale";
import type { TotalsGroup } from "./totals-query";

// Months, days, quarters and years that a field holds as a text (`2026-11`) or as a whole number
// (`202611`), and that the page calls so: the value alone does not tell a month from a week.

/** One way to write a period. */
interface PeriodForm {
  /** Year, then the month, the quarter or nothing, then the day or nothing. */
  pattern: RegExp;
  write: (year: string, part: string, day: string) => string;
}

const FORMS: Partial<Record<PeriodUnit, readonly PeriodForm[]>> = {
  day: [
    { pattern: /^(\d{4})-(\d\d)-(\d\d)$/, write: (y, m, d) => `${y}-${m}-${d}` },
    { pattern: /^(\d{4})(\d\d)(\d\d)$/, write: (y, m, d) => `${y}${m}${d}` },
  ],
  month: [
    { pattern: /^(\d{4})-(\d\d)$/, write: (y, m) => `${y}-${m}` },
    { pattern: /^(\d{4})(\d\d)$/, write: (y, m) => `${y}${m}` },
  ],
  quarter: [
    { pattern: /^(\d{4})-Q([1-4])$/, write: (y, q) => `${y}-Q${q}` },
    { pattern: /^(\d{4})Q([1-4])$/, write: (y, q) => `${y}Q${q}` },
    { pattern: /^(\d{4})([1-4])$/, write: (y, q) => `${y}${q}` },
  ],
  year: [{ pattern: /^(\d{4})$/, write: (y) => y }],
};

const two = (n: number): string => String(n).padStart(2, "0");

/** The first day of the period that `value` is in this form. */
function dayOf(value: unknown, unit: PeriodUnit, { pattern }: PeriodForm): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const found = pattern.exec(String(value));
  if (!found) return undefined;
  const [, year, part = "01", day = "01"] = found;
  const month = unit === "quarter" ? two(Number(part) * 3 - 2) : part;
  const text = `${year}-${month}-${day}`;
  return parseTemporal(text)?.kind === "day" ? text : undefined;
}

/** Whether the values of `column` can be periods of this kind, by its type. */
export function canBePeriods({ valueKind }: ColumnDef, unit: PeriodUnit): boolean {
  if (!FORMS[unit]) return false;
  if (valueKind === "date") return unit === "day";
  return (
    valueKind === undefined ||
    valueKind === "string" ||
    valueKind === "integer" ||
    valueKind === "number"
  );
}

export interface TextPeriods {
  /** In the order of time, each with the first day of its period as its value; the others behind. */
  groups: TotalsGroup[];
  /** The first days of all periods from the first to the last one, also those without rows. */
  labels: string[];
  /** What the field holds for each label. */
  values: ReadonlyMap<string, unknown>;
  /** The last one is far from all others: `labels` has only those with rows. */
  hasGaps: boolean;
  /** Some of `groups` were older than the last `max` periods. */
  isCut: boolean;
}

/** The first day of the period `count` before that of `day`. */
function dayBefore(day: string, unit: PeriodUnit, count: number): string {
  const date = new Date(`${day}T00:00Z`);
  if (unit === "day") date.setUTCDate(date.getUTCDate() - count);
  else {
    const months = { month: 1, quarter: 3, year: 12 }[unit as "month" | "quarter" | "year"];
    date.setUTCMonth(date.getUTCMonth() - count * months);
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Reads the values of `groups` as periods, at most the last `max` with those between them. The form
 * of most values counts; a value that is none of these stands behind them as it is. `undefined` when
 * no value is a period.
 */
export function textPeriods(
  groups: readonly TotalsGroup[],
  unit: PeriodUnit,
  max: number,
): TextPeriods | undefined {
  const valueOf = (group: TotalsGroup) => group.path[0]!.value;
  let form: PeriodForm | undefined;
  let days = new Map<string, TotalsGroup>();
  for (const one of FORMS[unit] ?? []) {
    const found = new Map<string, TotalsGroup>();
    for (const group of groups) {
      const day = dayOf(valueOf(group), unit, one);
      if (day) found.set(day, group);
    }
    if (found.size > days.size) [form, days] = [one, found];
  }
  if (!form) return undefined;

  const known = [...days.keys()].toSorted();
  const last = known.at(-1)!;
  const start = dayBefore(last, unit, max - 1);
  const first = start > known[0]! ? start : known[0]!;
  // Such as `9999-12` for "no end": a chart of nothing but empty places would say less.
  const hasGaps = known.length > 1 && known.at(-2)! < first;
  // A day of the calendar is there in every zone.
  const all = hasGaps ? undefined : periodSeries(first, last, unit, { timeZone: "UTC" }, max);
  const labels = all ?? known.slice(-max);
  const isNumber = [...days.values()].some((group) => typeof valueOf(group) === "number");
  const values = new Map<string, unknown>();
  for (const label of labels) {
    const [year, month, day] = label.split("-") as [string, string, string];
    const part = unit === "quarter" ? String((Number(month) + 2) / 3) : month;
    const text = form.write(year, part, day);
    const group = days.get(label);
    values.set(label, group ? valueOf(group) : isNumber ? Number(text) : text);
  }
  const read = new Set(days.values());
  return {
    groups: [
      ...labels.flatMap((label) => {
        const group = days.get(label);
        return group ? [{ ...group, path: [{ ...group.path[0]!, value: label }] }] : [];
      }),
      ...groups.filter((group) => !read.has(group)),
    ],
    labels,
    values,
    hasGaps,
    isCut: labels[0]! > known[0]!,
  };
}
