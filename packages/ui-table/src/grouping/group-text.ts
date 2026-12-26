import {
  formatDecimalForDisplay,
  getUiTexts,
  NUMERIC_VALUE_KINDS,
  resolveMeasurement,
  splitDecimalString,
  str,
  toMainUnit,
  type ColumnDef,
} from "@atscript/ui";
import { formatCellText, measuredText, type CellTextOptions } from "../cells/cell-text";
import { parseTemporal } from "../filters/temporal";
import { formatWall } from "../filters/temporal-format";
import { getDateTimeFormat } from "../utils/intl-cache";
import type { GroupingTotal, GroupStep } from "./types";
import type { TotalEntry } from "./totals-query";

/**
 * The text of a group: a period in words (`March 2026`, `Q1 2026`, a week with its first day), any
 * other value as the cells of its column show it. The rows without a value and those with the text
 * `""` are two groups, each with a UI text of its own.
 */
export function groupText(
  step: GroupStep,
  column: ColumnDef | undefined,
  opts: CellTextOptions = {},
): string {
  const { value, period } = step;
  const t = opts.t ?? getUiTexts().t;
  if (value === null || value === undefined) return t("UI_FILTER_EMPTY");
  if (!period) {
    return (column && valueText(column, value, opts)) || str(value) || t("UI_GROUP_EMPTY_TEXT");
  }

  const day = parseTemporal(value);
  if (day?.kind !== "day" && day?.kind !== "minute") return str(value);
  const inUtc = (format: Intl.DateTimeFormatOptions) =>
    getDateTimeFormat(opts.locale, { ...format, timeZone: "UTC" }).format(
      new Date(Date.UTC(day.y, day.m - 1, day.d)),
    );
  switch (period) {
    case "week":
      return t("UI_GROUP_WEEK", { date: formatWall(day, opts.locale) });
    case "month":
      return inUtc({ month: "long", year: "numeric" });
    case "quarter":
      return t("UI_GROUP_QUARTER", {
        quarter: (day.m + 2) / 3,
        year: inUtc({ year: "numeric" }),
      });
    case "year":
      return inUtc({ year: "numeric" });
    default:
      return formatWall(day, opts.locale);
  }
}

/**
 * The text of one value of a total, in its own currency or unit: `€1,234.50`. `column` is that of
 * the total's field, `undefined` for the number of rows. An average is rounded to the digits its
 * column shows, else to as many as say something. Empty for a total without a value.
 */
export function totalText(
  total: GroupingTotal,
  column: ColumnDef | undefined,
  entry: TotalEntry,
  opts: CellTextOptions = {},
): string {
  return roundedText(total, column, entry, opts, total.fn === "avg" ? roundAverage : undefined);
}

function roundedText(
  { fn }: GroupingTotal,
  column: ColumnDef | undefined,
  { value, refs }: TotalEntry,
  opts: CellTextOptions,
  round: Rounding | undefined,
): string {
  if (typeof value !== "number" && typeof value !== "string") return "";
  const { locale } = opts;
  if (!column || fn === "count" || fn === "countDistinct") {
    const rounded = round ? round(value, undefined) : value;
    return formatDecimalForDisplay({ value: rounded, locale, useGrouping: true });
  }
  const isNumber = column.valueKind !== undefined && NUMERIC_VALUE_KINDS.has(column.valueKind);
  if (!isNumber) return valueText(column, value, opts);
  const number = typeof value === "number" ? withoutNoise(value) : value;
  return measuredText(column, number, (path) => refs?.[path], { locale, useGrouping: true, round });
}

/**
 * The text of a change of a total, with its sign: `+€1,234.50`, `-3`, and `€0.00` or `0` without one
 * for what is nothing in the digits shown: those of its column or currency, else two at most. `value`
 * is in the unit of {@link TotalEntry.value}.
 */
export function changeText(
  total: GroupingTotal,
  column: ColumnDef | undefined,
  { value, refs }: { value: number; refs?: TotalEntry["refs"] },
  opts: CellTextOptions = {},
): string {
  const textOf = (one: number) =>
    roundedText(total, column, { value: one, refs }, opts, roundChange);
  const none = textOf(0);
  if (textOf(Math.abs(value)) === none) return none;
  return value > 0 ? `+${textOf(value)}` : textOf(value);
}

/** What the values of a total are, as {@link totalText} writes them. */
export interface TotalMeasure {
  currency?: string;
  unit?: string;
  /** The digits of an amount stored in the smallest unit. */
  minorDigits?: number;
  /** There is nothing between two whole numbers. */
  isWhole?: boolean;
}

/**
 * The {@link TotalMeasure} of a total, its currency and unit from `refs` by field where another
 * field holds them; `undefined` when its values are no numbers.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function totalMeasure(
  { fn }: GroupingTotal,
  column: ColumnDef | undefined,
  refs?: Record<string, unknown>,
  locale?: string,
): TotalMeasure | undefined {
  if (!column || fn === "count" || fn === "countDistinct") return { isWhole: true };
  const { valueKind } = column;
  if (valueKind === undefined || !NUMERIC_VALUE_KINDS.has(valueKind)) return undefined;
  const read = (path: string) => refs?.[path];
  const { currency, unit, minorDigits } = resolveMeasurement(column, column.path, read, locale);
  const isInteger = valueKind === "integer" || valueKind === "long";
  return { currency, unit, minorDigits, isWhole: isInteger && fn !== "avg" && !minorDigits };
}

/**
 * A value as the cells of its column show it. There is no row with the text of its
 * `@ui.valueLabel`: that of the dictionary stands in the arrangement of the field.
 */
function valueText(column: ColumnDef, value: unknown, opts: CellTextOptions): string {
  const { valueLabel } = column;
  const textOf: CellTextOptions["valueText"] = (of, code) => {
    const found = opts.valueText?.(of, code);
    return found && valueLabel ? { ...found, arrangement: valueLabel.arrangement } : found;
  };
  const alone = { ...column, path: "value", valueLabel: undefined };
  return formatCellText(alone, { value }, { ...opts, valueText: textOf });
}

/** A sum of floating-point numbers has 15 digits to trust: `0.30000000000000004` is `0.3`. */
const withoutNoise = (value: number): number => Number(value.toPrecision(15));

/** `scale`: the digits after the point that the column or the currency has. */
type Rounding = (value: number | string, scale: number | undefined) => number | string;

const roundBy =
  (digitsOf: (text: string) => number): Rounding =>
  (value, scale) => {
    const text = typeof value === "number" ? decimalText(value) : value;
    if (!PLAIN_NUMBER.test(text)) return value;
    if (scale !== undefined) return roundText(text, scale);
    const rounded = roundText(text, digitsOf(text));
    return rounded.includes(".") ? rounded.replace(/\.?0+$/, "") : rounded;
  };
/** Two digits after the point, for less than 1 three that are not 0: `12.35`, `0.00123`. */
const roundAverage = roundBy((text) => {
  const { integer, decimal } = splitDecimalString(text);
  const zeros = integer === "0" ? decimal.search(/[1-9]/) : -1;
  return Math.max(2, zeros + 3);
});
const roundChange = roundBy(() => 2);

const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/;

/** A number without an exponent: `1e-7` is `0.0000001`. */
const decimalText = (value: number): string =>
  /e-/.test(String(value)) ? value.toFixed(20) : String(value);

/** Rounds half away from zero, on the text: an exact number stays exact. */
function roundText(text: string, digits: number): string {
  const { sign, integer, decimal } = splitDecimalString(text);
  if (decimal.length <= digits) return text;
  const whole = BigInt(integer + decimal.slice(0, digits)) + (decimal[digits]! >= "5" ? 1n : 0n);
  return toMainUnit(`${sign}${whole}`, digits)!;
}
