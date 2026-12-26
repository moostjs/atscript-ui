import { getNumberFormat, type ColumnDef } from "@atscript/ui";
import type { CellTextOptions } from "../cells/cell-text";
import { chartNumber, measureText } from "./chart-scale";
import { partText } from "./chart-shapes";
import { totalMeasure, totalText } from "./group-text";
import type { TotalEntry } from "./totals-query";
import type { GroupingTotal } from "./types";

/**
 * A total as the one large number of a tile: without cents from 1,000 on, and short from ten million
 * on (`€12.3M`). Below that it is `totalText`, which gives the exact value for any.
 */
export function largeText(
  total: GroupingTotal,
  column: ColumnDef | undefined,
  entry: TotalEntry,
  opts: CellTextOptions = {},
): string {
  const measure = totalMeasure(total, column, entry.refs, opts.locale);
  const number = chartNumber(entry.value, measure);
  if (number === null || Math.abs(number) < 1e3) return totalText(total, column, entry, opts);
  const format: Intl.NumberFormatOptions =
    Math.abs(number) < 1e7
      ? { minimumFractionDigits: 0, maximumFractionDigits: 0, useGrouping: true }
      : { minimumFractionDigits: 0, maximumFractionDigits: 1, notation: "compact" };
  return measureText(number, measure!, format, opts.locale);
}

/**
 * A change as a part of what was before (`0.032`), with its sign: `+3.2%`, `-23%`, `>+999%`. `-100%`
 * only when nothing is left, else `<-99%`.
 */
export function changePercent(change: number, locale?: string): string {
  const size = Math.abs(change);
  const digits = size < 0.0995 ? 1 : 0;
  const format = getNumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: "exceptZero",
  });
  if (change > -1 && change <= -0.995) return `<${format.format(-0.99)}`;
  if (size < 9.995) return format.format(change);
  return change > 0 ? `>${format.format(9.99)}` : `<${format.format(-9.99)}`;
}

/** A part of a target (`0.96`): `96%`, and `100%` only for exactly that. */
export function targetPercent(part: number, locale?: string): string {
  const text = partText(part * 100, locale);
  return part > 1 + 1e-9 && part < 1.005 ? `>${text}` : text;
}
