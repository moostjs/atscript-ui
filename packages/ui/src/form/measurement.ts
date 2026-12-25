import { amountOf, currencyDigits, type TAmount } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType, TAtscriptTypeArray } from "@atscript/typescript/utils";
import { DB_COLUMN_PRECISION, DB_UNIT, DB_UNIT_REF } from "../shared/annotation-keys";
import { getFieldMeta } from "../shared/field-resolver";
import { soleValueMember } from "./db-column";
import { getCurrencyDecimals } from "./decimal-format";
import { parentPrefix } from "./path-utils";

/**
 * Resolved measurement annotations — currency / unit-of-measure / numeric
 * precision. Read once at form/table-def construction time and surfaced as
 * already-resolved values so downstream renderers (cells, default form
 * components, custom inputs) never re-read annotation metadata.
 */
export interface MeasurementInfo {
  /** Literal currency code from `@db.amount.currency 'EUR'` or `@db.amount.minor 'EUR'`. */
  currencyCode?: string;
  /**
   * Sibling-field path from `@db.amount.currency.ref 'fieldName'` or
   * `@db.amount.minor.ref 'fieldName'`.
   */
  currencyRefField?: string;
  /**
   * The number counts the smallest unit of its currency (`@db.amount.minor`):
   * `1999` is 19.99 euros. The data keeps that number; what the user sees and
   * types is the main unit.
   */
  minor?: true;
  /**
   * The digits after the decimal point of a {@link minor} amount, when the model
   * settles them: written in the annotation, or those of its fixed currency.
   * Without them they are those of the row's currency.
   */
  minorDigits?: number;
  /** Literal unit-of-measure from `@db.unit 'kg'`. */
  unitCode?: string;
  /** Sibling-field path from `@db.unit.ref 'fieldName'`. */
  unitRefField?: string;
  /** Decimal scale (fraction digits) — second arg of `@db.column.precision precision, scale`. */
  precisionScale?: number;
}

/**
 * The `@db.amount.minor` of a field: its own, else that of the one value of a `T | null` or of
 * the items of an array, which a reference to an amount (`Order.total | null`) puts there.
 */
export function minorAmountOf(prop: TAtscriptAnnotatedType): TAmount | undefined {
  let node: TAtscriptAnnotatedType | undefined = prop;
  // `(Order.total | null)[] | null` at most: the type of an array may be the array itself.
  for (let depth = 0; node && depth < 4; depth++) {
    const amount = amountOf(node.metadata);
    if (amount) return amount.minor ? amount : undefined;
    node =
      node.type.kind === "array" ? (node.type as TAtscriptTypeArray).of : soleValueMember(node);
  }
  return undefined;
}

/** The part of {@link MeasurementInfo} an amount says. */
export function amountInfo(amount: TAmount | undefined): MeasurementInfo {
  if (!amount) return {};
  const { currency, ref, minor, digits } = amount;
  return {
    currencyCode: currency,
    currencyRefField: ref,
    ...(minor && { minor }),
    ...(minor && digits !== undefined && { minorDigits: digits }),
  };
}

/**
 * Read measurement annotations off a single field prop. Returns `undefined`
 * for any annotation that's absent — callers can spread the result into a
 * larger record.
 */
export function extractMeasurement(prop: TAtscriptAnnotatedType): MeasurementInfo {
  const precisionMeta = getFieldMeta(prop, DB_COLUMN_PRECISION) as
    | { precision: number; scale: number }
    | undefined;
  return {
    ...amountInfo(amountOf(prop.metadata) ?? minorAmountOf(prop)),
    unitCode: getFieldMeta(prop, DB_UNIT) as string | undefined,
    unitRefField: getFieldMeta(prop, DB_UNIT_REF) as string | undefined,
    precisionScale: precisionMeta?.scale,
  };
}

/** A measured number's currency, unit and scale, as {@link resolveMeasurement} reads them. */
export interface Measurement {
  /** `currencyCode`, else the text of the `currencyRefField` sibling. */
  currency?: string;
  /** `unitCode`, else the text of the `unitRefField` sibling. */
  unit?: string;
  /** The fraction digits the number is typed with ({@link resolveMeasurement}). */
  scale?: number;
  /**
   * The fraction digits a number that is only shown is filled up to; more that it has stay.
   * Those of `Intl` for a currency, which writes some with fewer than are stored (`1 234 Ft`).
   */
  shownScale?: number;
  /**
   * Of an amount in the smallest unit (`MeasurementInfo.minor`): how many digits its decimal
   * point stands from the right. `undefined` while its currency is missing or unknown: the
   * number then shows as it is stored, without a currency.
   */
  minorDigits?: number;
}

/**
 * The text a `.ref` names: the field `ref` next to `path` (`price.currency` for
 * `price.amount`), read through `read`; only a non-empty string counts.
 *
 * @internal Shared with `@atscript/vue-form` (`AsField`'s `.ref` prefix / suffix).
 */
export function refText(
  path: string,
  ref: string | undefined,
  read: (path: string) => unknown,
): string | undefined {
  const v = ref ? read(parentPrefix(path) + ref) : undefined;
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

const min = (a: number | undefined, b: number | undefined): number | undefined =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b);

/**
 * The currency, unit and scale of the number at `path` — the one
 * rule a form field and a table cell write it by. A `.ref` names a sibling: the
 * field next to the number, read through `read` (`price.currency` for
 * `price.amount`); only a non-empty string counts. The scale is
 * `min(currency digits, precisionScale)`, the currency's digits alone, or
 * `precisionScale` alone: a column never shows more digits than it stores.
 * The currency's digits are those of ISO 4217 (`currencyDigits` of `@atscript/db/meta`),
 * the same in every browser. An amount in the smallest unit takes the digits of its
 * annotation, else its currency's.
 */
export function resolveMeasurement(
  info: MeasurementInfo,
  path: string,
  read: (path: string) => unknown,
  locale?: string,
): Measurement {
  const currency = info.currencyCode || refText(path, info.currencyRefField, read);
  const unit = info.unitCode || refText(path, info.unitRefField, read);
  const digits = currency ? currencyDigits(currency) : undefined;
  if (info.minor) {
    const minorDigits = info.minorDigits ?? digits;
    if (minorDigits === undefined) return { unit, scale: 0, shownScale: 0 };
    return { currency, unit, scale: minorDigits, shownScale: minorDigits, minorDigits };
  }
  const stored = info.precisionScale;
  const shown = currency ? getCurrencyDecimals(currency, locale) : undefined;
  return { currency, unit, scale: min(digits, stored), shownScale: min(shown, stored) };
}
