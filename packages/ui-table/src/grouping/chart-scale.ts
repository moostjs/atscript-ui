import { getNumberFormat, toMainUnit, type PeriodUnit } from "@atscript/ui";
import { bucketSeries } from "@uniqu/core";
import { periodWeekStart, periodZone, type PeriodClock } from "./group-filter";
import type { TotalMeasure } from "./group-text";

/** The axis of a chart. Places and lengths are percents of it, counted from its smallest value. */
export interface ChartScale {
  /** Round numbers at equal distances, zero among them; none with `isExact`. */
  ticks: number[];
  /** The place of zero. */
  zero: number;
  placeOf: (value: number) => number;
  /** Where the bar of a value begins, at its smaller end, and how long it is. */
  barOf: (value: number | null) => { start: number; share: number };
}

export interface ChartScaleOptions {
  /** The axis ends at the farthest values, not at round ones. */
  isExact?: boolean;
  /** There is nothing between two whole numbers. */
  isWhole?: boolean;
}

const MAX_TICKS = 6;

/**
 * An axis from zero to the farthest values on both sides, with 3 to 6 ticks (2 for whole numbers up
 * to 1). Without a value there is no tick, and when all are zero it is the only one.
 */
export function chartScale(
  values: readonly (number | null)[],
  { isExact, isWhole }: ChartScaleOptions = {},
): ChartScale {
  let min = 0;
  let max = 0;
  let hasValue = false;
  for (const value of values) {
    if (value === null) continue;
    hasValue = true;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (min === max) {
    return {
      ticks: hasValue && !isExact ? [0] : [],
      zero: 0,
      placeOf: () => 0,
      barOf: () => ({ start: 0, share: 0 }),
    };
  }
  const { step, first, last } = isExact
    ? { step: max - min, first: min / (max - min), last: max / (max - min) }
    : roundSteps(min, max, isWhole);
  const span = last - first;
  const placeOf = (value: number) => percent((value / step - first) / span);
  const zero = placeOf(0);
  return {
    // A product is not always exact: 3 * 0.1.
    ticks: isExact
      ? []
      : Array.from({ length: span + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12))),
    zero,
    placeOf,
    barOf: (value) =>
      value
        ? {
            start: placeOf(Math.min(0, value)),
            share: percent(Math.abs(value) / step / span),
          }
        : { start: zero, share: 0 },
  };
}

const percent = (part: number): number => Math.round(part * 1e6) / 1e4;

/** The smallest round step without too many ticks; the first and the last tick as its multiples. */
function roundSteps(min: number, max: number, isWhole = false) {
  let power = Math.floor(Math.log10(max - min)) - 1;
  if (isWhole) power = Math.max(0, power);
  for (; ; power++) {
    for (const digit of [1, 2, 2.5, 5]) {
      if (isWhole && power === 0 && digit === 2.5) continue;
      // 10 ** 5 is exact, 10 ** -5 is not.
      const step = power < 0 ? digit / 10 ** -power : digit * 10 ** power;
      const first = Math.floor(min / step);
      const last = Math.ceil(max / step);
      if (last - first < MAX_TICKS) return { step, first, last };
    }
  }
}

/**
 * The number a bar is drawn with, in the main unit of a currency; `null` for no value. An exact text
 * may lose digits here: what the user reads comes from `totalText`.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function chartNumber(value: unknown, measure: TotalMeasure | undefined): number | null {
  if (!measure || (typeof value !== "number" && typeof value !== "string") || value === "") {
    return null;
  }
  const { minorDigits } = measure;
  const main = minorDigits === undefined ? undefined : toMainUnit(value, minorDigits);
  const number = Number(main ?? value);
  return Number.isFinite(number) ? number : null;
}

/** A tick in a few letters: `€1.2M`, `1.2K kg`. */
export function tickText(value: number, measure: TotalMeasure, locale?: string): string {
  // Three digits write every tick in full: it is a small multiple of a round step.
  return measureText(value, measure, { notation: "compact", maximumSignificantDigits: 3 }, locale);
}

/**
 * A number in its currency or unit, with the digits that `format` says.
 *
 * @internal Shared with the key figures.
 */
export function measureText(
  value: number,
  { currency, unit }: TotalMeasure,
  format: Intl.NumberFormatOptions,
  locale?: string,
): string {
  if (currency) {
    try {
      const money = { style: "currency", currency, currencyDisplay: "narrowSymbol" } as const;
      return getNumberFormat(locale, { ...format, ...money }).format(value);
    } catch {
      // Intl does not take every text as a currency.
    }
  }
  const text = getNumberFormat(locale, format).format(value);
  if (currency) return `${currency} ${text}`;
  return unit ? `${text} ${unit}` : text;
}

/**
 * Every period from that of `first` to that of `last`, on the clock of the table; `undefined` when
 * there are more than `max`.
 */
export function periodSeries(
  first: string,
  last: string,
  unit: PeriodUnit,
  clock: PeriodClock,
  max: number,
): string[] | undefined {
  try {
    return bucketSeries(first, last, unit, {
      tz: periodZone(clock),
      weekStart: periodWeekStart(clock),
      maxLength: max,
    });
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}
