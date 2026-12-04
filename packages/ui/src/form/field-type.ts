import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  DB_UNIT,
  DB_UNIT_REF,
  UI_FORM_PREFIX,
  UI_FORM_PREFIX_ICON,
  UI_FORM_PREFIX_REF,
  UI_FORM_SUFFIX,
  UI_FORM_SUFFIX_ICON,
  UI_FORM_SUFFIX_REF,
} from "../shared/annotation-keys";
import { declaredFieldType, getFieldMeta } from "../shared/field-resolver";
import { extractValueHelp } from "../value-help/extract-ref";
import { soleValueMember } from "./db-column";

/** Known atscript primitive extension tags that map directly to field types. */
const UI_TAGS = new Set(["action", "paragraph", "select", "radio", "checkbox"]);

/** The field types that edit a date or a time of day. */
const DATE_INPUT_TYPES = new Set(["date", "datetime", "time"]);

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

/**
 * The type of a field with no structure of its own (a primitive, an
 * intersection, …): its declared type; `ref` with a value help; a tag naming a
 * type (`select`, …); `decimal` for money (regardless of the design type) and a
 * native `decimal`; `number` for an adorned number (`numberAdornment`);
 * `datetime` for `number.timestamp` (epoch milliseconds — the cell-side
 * `inferDisplayType` rule too); else `number`, `checkbox` or `text` by design
 * type. A `long` (exact integer text, since 0.1.205) is `text`: the number
 * inputs commit JS numbers, which a 64-bit integer does not fit.
 */
export function scalarFieldType(prop: TAtscriptAnnotatedType, valueHelp: boolean): string {
  const declared = declaredFieldType(prop);
  if (declared !== undefined) return declared;
  if (valueHelp) return "ref";
  const t = prop.type;
  if (t.kind !== "") return "text";
  const tags = t.tags as ReadonlySet<string> | undefined;
  const uiTag = tags && [...tags].find((tag) => UI_TAGS.has(tag));
  if (uiTag) return uiTag;
  const dt = t.designType;
  const adornment = numberAdornment(prop);
  if (adornment === "currency" || dt === "decimal") return "decimal";
  if (adornment && dt === "number") return "number";
  if (tags?.has("timestamp")) return "datetime";
  return dt === "number" ? "number" : dt === "boolean" ? "checkbox" : "text";
}

/**
 * Whether the form renders `prop`, a number — or a `T | null` of one — as a
 * date or time input: its declared type, else the number's
 * {@link scalarFieldType}, is `date`, `datetime` or `time` (`number.timestamp`,
 * or a declared one). Its structural `0` is the epoch instant, which such an
 * input shows as no date. Since 0.1.209.
 */
export function isNumberDateInput(prop: TAtscriptAnnotatedType): boolean {
  const value = soleValueMember(prop) ?? prop;
  const t = value.type;
  if (t.kind !== "" || t.designType !== "number") return false;
  const type =
    declaredFieldType(prop) ?? scalarFieldType(value, extractValueHelp(value) !== undefined);
  return DATE_INPUT_TYPES.has(type);
}
