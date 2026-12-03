import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  DB_COLUMN_PRECISION,
  DB_UNIT,
  DB_UNIT_REF,
  UI_FORM_PREFIX,
  UI_FORM_PREFIX_ICON,
  UI_FORM_PREFIX_REF,
  UI_FORM_SUFFIX,
  UI_FORM_SUFFIX_ICON,
  UI_FORM_SUFFIX_REF,
} from "../shared/annotation-keys";
import { getFieldMeta } from "../shared/field-resolver";
import { getCurrencyDecimals } from "./decimal-format";
import { parentPrefix } from "./path-utils";

/**
 * Resolved measurement annotations — currency / unit-of-measure / numeric
 * precision. Read once at form/table-def construction time and surfaced as
 * already-resolved values so downstream renderers (cells, default form
 * components, custom inputs) never re-read annotation metadata.
 */
export interface MeasurementInfo {
  /** Literal currency code from `@db.amount.currency 'EUR'`. */
  currencyCode?: string;
  /** Sibling-field path from `@db.amount.currency.ref 'fieldName'`. */
  currencyRefField?: string;
  /** Literal unit-of-measure from `@db.unit 'kg'`. */
  unitCode?: string;
  /** Sibling-field path from `@db.unit.ref 'fieldName'`. */
  unitRefField?: string;
  /** Decimal scale (fraction digits) — second arg of `@db.column.precision precision, scale`. */
  precisionScale?: number;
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
    currencyCode: getFieldMeta(prop, DB_AMOUNT_CURRENCY) as string | undefined,
    currencyRefField: getFieldMeta(prop, DB_AMOUNT_CURRENCY_REF) as string | undefined,
    unitCode: getFieldMeta(prop, DB_UNIT) as string | undefined,
    unitRefField: getFieldMeta(prop, DB_UNIT_REF) as string | undefined,
    precisionScale: precisionMeta?.scale,
  };
}

const CURRENCY_KEYS = [DB_AMOUNT_CURRENCY, DB_AMOUNT_CURRENCY_REF];
const ADORNMENT_KEYS = [
  DB_UNIT,
  DB_UNIT_REF,
  UI_FORM_PREFIX,
  UI_FORM_PREFIX_REF,
  UI_FORM_PREFIX_ICON,
  UI_FORM_SUFFIX,
  UI_FORM_SUFFIX_REF,
  UI_FORM_SUFFIX_ICON,
];
const hasAny = (prop: TAtscriptAnnotatedType, keys: readonly string[]) =>
  keys.some((key) => getFieldMeta(prop, key) !== undefined);

/**
 * What adorns a number field: `"currency"` — `@db.amount.currency` or its
 * `.ref`; `"other"` — a unit (`@db.unit` or its `.ref`), a `@ui.form.prefix` or
 * `@ui.form.suffix` (text, `.ref` or icon); else `undefined`. The one key list
 * behind a form field's type (money is `decimal`, an adorned `number` is
 * `number`) and `AsField`'s `hasAdornment`.
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function numberAdornment(prop: TAtscriptAnnotatedType): "currency" | "other" | undefined {
  if (hasAny(prop, CURRENCY_KEYS)) return "currency";
  return hasAny(prop, ADORNMENT_KEYS) ? "other" : undefined;
}

/** A measured number's currency, unit and scale, as {@link resolveMeasurement} reads them. */
export interface Measurement {
  /** `currencyCode`, else the text of the `currencyRefField` sibling. */
  currency?: string;
  /** `unitCode`, else the text of the `unitRefField` sibling. */
  unit?: string;
  /** The fraction digits the number is written with ({@link resolveMeasurement}). */
  scale?: number;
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

/**
 * The currency, unit and scale of the number at `path` (since 0.1.208) — the one
 * rule a form field and a table cell write it by. A `.ref` names a sibling: the
 * field next to the number, read through `read` (`price.currency` for
 * `price.amount`); only a non-empty string counts. The scale is
 * `min(currency digits, precisionScale)`, the currency's digits alone, or
 * `precisionScale` alone: a column never shows more digits than it stores.
 */
export function resolveMeasurement(
  info: MeasurementInfo,
  path: string,
  read: (path: string) => unknown,
  locale?: string,
): Measurement {
  const currency = info.currencyCode || refText(path, info.currencyRefField, read);
  const digits = currency ? getCurrencyDecimals(currency, locale) : undefined;
  const stored = info.precisionScale;
  return {
    currency,
    unit: info.unitCode || refText(path, info.unitRefField, read),
    scale: digits === undefined ? stored : stored === undefined ? digits : Math.min(digits, stored),
  };
}
