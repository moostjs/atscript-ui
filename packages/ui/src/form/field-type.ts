import { amountOf } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType, TAtscriptTypeFinal } from "@atscript/typescript/utils";
import {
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
import { isIntegerNumber } from "../shared/integer-number";
import { extractValueHelp } from "../value-help/extract-ref";
import { soleValueMember } from "./db-column";

/** Known atscript primitive extension tags that map directly to field types. */
const UI_TAGS = new Set(["action", "paragraph", "select", "radio", "checkbox"]);

/** The only value of a literal type (`'not_yet'`, `3`); `undefined` for any other type. */
export const fixedValueOf = ({ type }: TAtscriptAnnotatedType) =>
  type.kind === ""
    ? ((type as TAtscriptTypeFinal).value as string | number | boolean | undefined)
    : undefined;

/** The field types that edit a date or a time of day. */
const DATE_INPUT_TYPES = new Set(["date", "datetime", "time"]);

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
 * What adorns a number field: `"currency"` — `@db.amount.currency`,
 * `@db.amount.minor` or the `.ref` of one; `"other"` — a unit (`@db.unit` or its `.ref`), a `@ui.form.prefix` or
 * `@ui.form.suffix` (text, `.ref` or icon); else `undefined`. The one key list
 * behind a form field's type (money is `decimal`, an adorned `number` is
 * `number`) and `AsField`'s `hasAdornment`.
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function numberAdornment(prop: TAtscriptAnnotatedType): "currency" | "other" | undefined {
  if (amountOf(prop.metadata)) return "currency";
  return hasAny(prop, ADORNMENT_KEYS) ? "other" : undefined;
}

/**
 * The type of a field with no structure of its own (a primitive, an
 * intersection, …): its declared type; `ref` with a value help; a tag naming a
 * type (`select`, …); `decimal` for money (regardless of the design type: an
 * amount in cents is typed as `19.99`) and a
 * native `decimal`; `number` for an adorned number (`numberAdornment`);
 * a date type by tag ({@link dateTypeOfTags}); else `number`, `checkbox` or
 * `text` by design type. A `long` (exact integer text) is
 * `text`: the number inputs commit JS numbers, which a 64-bit integer does not
 * fit.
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
  return (
    dateTypeOfTags(tags) ?? (dt === "number" ? "number" : dt === "boolean" ? "checkbox" : "text")
  );
}

/**
 * The date type a scalar's tags name: `datetime` for `number.timestamp` (epoch
 * milliseconds) and `string.isoDate` (an ISO instant), `date`
 * for `string.day` and `string.date` (a calendar day); else `undefined`. The one
 * rule of a form field's type ({@link scalarFieldType}), of a table cell's and of what a
 * column stores.
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function dateTypeOfTags(
  tags: ReadonlySet<string> | undefined,
): "datetime" | "date" | undefined {
  if (tags?.has("timestamp") || tags?.has("isoDate")) return "datetime";
  return tags?.has("day") || tags?.has("date") ? "date" : undefined;
}

/**
 * Whether the form renders `prop`, a number or a string — or a `T | null` of
 * one — as a date or time input: its declared type, else its
 * {@link scalarFieldType}, is `date`, `datetime` or `time` (`number.timestamp`,
 * `string.day`, `string.date`, `string.isoDate`, or a declared one). Its structural `0` is
 * the epoch instant and its `""` no date: such an input shows either as no
 * date.
 */
export function isDateInput(prop: TAtscriptAnnotatedType): boolean {
  const value = soleValueMember(prop) ?? prop;
  const t = value.type;
  if (t.kind !== "" || (t.designType !== "number" && t.designType !== "string")) return false;
  const type =
    declaredFieldType(prop) ?? scalarFieldType(value, extractValueHelp(value) !== undefined);
  return DATE_INPUT_TYPES.has(type);
}

/**
 * The `step` of the browser's number input that edits `prop`: none for an integer, `"any"` for
 * every other number. Without it the browser counts in ones and refuses to submit a 12.5.
 */
export function numberStep(prop: TAtscriptAnnotatedType | undefined): "any" | undefined {
  return prop && isIntegerNumber(soleValueMember(prop) ?? prop) ? undefined : "any";
}
