import { canonicalLong } from "@atscript/db/meta";
import { DB_VALIDATOR_MESSAGES } from "@atscript/db/validator";
import {
  formatValidatorMessage,
  VALIDATOR_MESSAGES,
  type TAtscriptAnnotatedType,
  type TAtscriptTypeArray,
  type TAtscriptTypeComplex,
  type TAtscriptTypeObject,
  type TError,
} from "@atscript/typescript/utils";
import { META_READONLY, UI_FORM_FN_OPTIONS, UI_FORM_OPTIONS } from "../shared/annotation-keys";
import { hasFieldMeta } from "../shared/field-resolver";
import { formatLocaleOf } from "../i18n/format-locale";
import { getUiTexts, type UiT } from "../i18n/ui-texts";
import { AS_UI_MESSAGES } from "../messages";
import { soleValueMember } from "./db-column";
import {
  enforceScale,
  formatDecimalForDisplay,
  joinDecimalString,
  splitDecimalString,
} from "./decimal-format";
import { amountInfo, minorAmountOf, resolveMeasurement, type MeasurementInfo } from "./measurement";
import { detectUnionVariant, getByPath, joinPath } from "./path-utils";
import {
  childFields,
  holdsFields,
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  type FormDef,
  type FormFieldDef,
} from "./types";
import { isEmptyMember } from "../value-help/extract-literals";

// Amounts stored in the smallest unit of their currency (`@db.amount.minor`): the data holds
// `1999`, the user sees and types `19.99`. The point moves in the text, never through a
// floating-point number, so a `long` stays exact.

const PLAIN_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/**
 * An amount stored in the smallest unit, in the main unit: `1999` with 2 digits is `"19.99"`, `5`
 * is `"0.05"`. What an average has beyond the smallest unit stays (`1999.5` → `"19.995"`).
 * `undefined` for what is no number.
 */
export function toMainUnit(stored: unknown, digits: number): string | undefined {
  const text = plainNumber(stored);
  if (text === undefined) return undefined;
  const { sign, integer, decimal } = splitDecimalString(text);
  const padded = integer.padStart(digits + 1, "0");
  const at = padded.length - digits;
  return joinDecimalString({
    sign,
    integer: padded.slice(0, at),
    decimal: padded.slice(at) + decimal,
  });
}

/**
 * An amount in the main unit as the whole number to store: `"19.99"` with 2 digits is `"1999"`.
 * `undefined` for what is no number, or has more digits than there are; `cut` leaves those out.
 */
export function toSmallestUnit(
  main: unknown,
  digits: number,
  opts?: { cut?: boolean },
): string | undefined {
  const text = plainNumber(main);
  if (text === undefined) return undefined;
  const { sign, integer, decimal } = splitDecimalString(text);
  if (!opts?.cut && /[1-9]/.test(decimal.slice(digits))) return undefined;
  const whole = splitDecimalString(sign + integer + enforceScale(`0.${decimal}`, digits).slice(2));
  return whole.sign + whole.integer;
}

function plainNumber(value: unknown): string | undefined {
  const text =
    typeof value === "number" || typeof value === "bigint" ? String(value) : (value as string);
  return typeof text === "string" && PLAIN_NUMBER.test(text) ? text : undefined;
}

/**
 * A whole number as a field holds it: text for a `long`, else a number. `undefined` when it does
 * not fit: a `long` beyond 64 bits, a number that would lose digits.
 *
 * @internal Shared with `@atscript/ui-table`.
 */
export function storedWhole(text: string, long: boolean): string | number | undefined {
  if (long) return canonicalLong(text);
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : undefined;
}

/**
 * {@link storedWhole}, and the text itself where it does not fit: no rule takes it, so it is
 * refused as too large and never stored as another number.
 */
const storedOrRefused = (text: string, long: boolean) => storedWhole(text, long) ?? text;

// ── Form fields ──────────────────────────────────────────────

/**
 * The amount in the smallest unit `field` holds — its own, or that of the list or union around it.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function fieldAmount(field: Pick<FormFieldDef, "prop" | "amountFrom">): MeasurementInfo {
  return amountInfo(minorAmountOf(field.amountFrom ?? field.prop));
}

/** The field that shows the value of `T | null`; a union with a choice has none. */
function soleItemField(field: FormFieldDef): FormFieldDef | undefined {
  if (!isUnionField(field)) return undefined;
  const variants = field.unionVariants.filter((variant) => !isEmptyMember(variant.type));
  return variants.length === 1 ? variants[0]!.itemField : undefined;
}

/**
 * Whether the input of `field` takes an amount in the main unit for a stored one in the smallest:
 * one field with a number of its own, not one picked from options or a dictionary.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function isTypedAmount(field: FormFieldDef): boolean {
  const inner = soleItemField(field);
  if (inner) return isTypedAmount(inner);
  const { prop, type } = field;
  return (
    !holdsFields(field) &&
    type !== "select" &&
    type !== "radio" &&
    !field.valueHelpInfo &&
    !hasFieldMeta(prop, UI_FORM_OPTIONS) &&
    !hasFieldMeta(prop, UI_FORM_FN_OPTIONS) &&
    fieldAmount(field).minor === true
  );
}

/**
 * What the input of a {@link isTypedAmount | typed amount} takes, as the number to store.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function typedAmount(field: FormFieldDef, main: unknown, digits: number): unknown {
  const text = toSmallestUnit(main, digits, { cut: true });
  return text === undefined
    ? main
    : storedOrRefused(text, isLong((soleItemField(field) ?? field).prop));
}

/**
 * Where the currency of the amount at `path` is looked for: next to it, or next to the list or the
 * union it is in (`amountFrom`).
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function amountPath(field: Pick<FormFieldDef, "amountFrom">, path: string): string {
  return field.amountFrom ? path.replace(/(?:\.\d+)+$/, "") : path;
}

function isLong(prop: TAtscriptAnnotatedType): boolean {
  const { type } = soleValueMember(prop) ?? prop;
  return type.kind === "" && type.designType === "long";
}

/**
 * An amount of a form whose digits are those of a currency beside it, which may change.
 *
 * @internal
 */
export interface RefAmount {
  field: FormFieldDef;
  path: string;
  /** The object or the list that holds the value, and its key there. */
  holder: object;
  key: string;
  value: unknown;
  /** `undefined` while the currency is missing or unknown. */
  digits: number | undefined;
}

const withRefAmounts = new WeakMap<FormFieldDef, boolean>();

function hasRefAmounts(field: FormFieldDef): boolean {
  let has = withRefAmounts.get(field);
  if (has === undefined) {
    // The fields of a recursive type are a circle.
    const seen = new Set([field]);
    for (const at of seen) for (const child of childFields(at)) seen.add(child);
    has = [...seen].some(followsCurrency);
    withRefAmounts.set(field, has);
  }
  return has;
}

function followsCurrency(field: FormFieldDef): boolean {
  if (!isTypedAmount(field)) return false;
  const { currencyRefField, minorDigits } = fieldAmount(field);
  return currencyRefField !== undefined && minorDigits === undefined;
}

/**
 * Calls `visit` for each amount in `data`, a form's container `{ value }`, whose digits follow a
 * currency beside it. A read-only one is left out: the form does not write it, and it follows the
 * stored number. `lists: false`: those in the rows of a list too.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function visitRefAmounts(
  def: Pick<FormDef, "rootField">,
  data: Record<string, unknown>,
  visit: (amount: RefAmount) => void,
  opts?: { lists?: boolean },
): void {
  const read = (path: string) => getByPath(data, path);
  walk(def.rootField, "");

  function walk(field: FormFieldDef, path: string): void {
    if (!hasRefAmounts(field) || field.derived || field.inReadonly) return;
    if (hasFieldMeta(field.prop, META_READONLY)) return;
    if (followsCurrency(field)) {
      const dot = path.lastIndexOf(".");
      const holder = read(path.slice(0, Math.max(0, dot)));
      if (typeof holder !== "object" || holder === null) return;
      const { minorDigits } = resolveMeasurement(fieldAmount(field), amountPath(field, path), read);
      const key = path.slice(dot + 1);
      visit({ field, path, holder, key, value: read(path), digits: minorDigits });
      return;
    }
    const value = read(path);
    if (value === undefined || value === null) return;
    if (isObjectField(field)) {
      for (const child of field.objectDef.fields) walk(child, joinPath(path, child.path));
    } else if (isUnionField(field)) {
      const variant = field.unionVariants[detectUnionVariant(value, field.unionVariants)];
      for (const child of variant?.def?.fields ?? []) walk(child, joinPath(path, child.path));
      if (variant?.itemField) walk(variant.itemField, path);
    } else if (Array.isArray(value) && opts?.lists !== false) {
      value.forEach((_, i) => {
        const item = isTupleField(field)
          ? field.itemFields[i]
          : isArrayField(field) && field.itemField;
        if (item) walk(item, joinPath(path, String(i)));
      });
    }
  }
}

/**
 * The stored number of an amount whose currency has other digits now: the amount in the main unit
 * stays, cut where the new currency has fewer (19.99 € → 19 ¥). An empty one stays empty.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function withDigits(
  { field, value }: Pick<RefAmount, "field" | "value">,
  before: number,
  after: number,
): unknown {
  const main = toMainUnit(value, before);
  return main === undefined ? value : typedAmount(field, main, after);
}

// ── Errors ───────────────────────────────────────────────────

/**
 * The errors whose numbers are amounts: the validator's own that compare a value with a limit, and
 * those of Atscript DB for the result of `$inc`, `$dec` and `$mul`.
 */
const LIMIT_CODES = new Set([
  "MIN",
  "MAX",
  "EXCLUSIVE_MIN",
  "EXCLUSIVE_MAX",
  "INT",
  "FIELD_OP_MIN",
  "FIELD_OP_MAX",
  "FIELD_OP_EXCLUSIVE_MIN",
  "FIELD_OP_EXCLUSIVE_MAX",
]);
const templateOf = (code: string): string =>
  VALIDATOR_MESSAGES[code as keyof typeof VALIDATOR_MESSAGES] ??
  DB_VALIDATOR_MESSAGES[code as keyof typeof DB_VALIDATOR_MESSAGES];
/** What a value that does not fit its type fails with ({@link storedOrRefused}). */
const MISFIT_CODES = new Set(["TYPE", "LONG_FORMAT"]);

/** What is read of an error: the validator's own and an entry of a server's answer have it. */
export type AmountFailure = Pick<TError, "path" | "message" | "code" | "params" | "custom">;

/**
 * `error` of an amount in the smallest unit with its numbers as the user sees them ("Expected
 * minimum €1.00, got €0.50"); `value` is what failed. A message of the app's own stays.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function amountError<E extends AmountFailure>(
  error: E,
  value: unknown,
  amount: { currency?: string; digits: number },
  locale?: string,
): E {
  const { code, params } = error;
  if (error.custom || code === undefined) return error;
  if (MISFIT_CODES.has(code) && typeof value === "string" && /^-?\d+$/.test(value)) {
    return {
      ...error,
      code: "UI_FORM_AMOUNT_TOO_LARGE",
      params: {},
      message: AS_UI_MESSAGES.UI_FORM_AMOUNT_TOO_LARGE,
    };
  }
  if (!LIMIT_CODES.has(code) || !params) return error;
  const { currency, digits } = amount;
  const shown = Object.fromEntries(
    Object.entries(params).map(([name, stored]) => {
      const main = toMainUnit(stored, digits);
      const text =
        main === undefined
          ? stored
          : formatDecimalForDisplay({ value: main, scale: digits, currency, locale });
      return [name, text];
    }),
  );
  return { ...error, params: shown, message: formatValidatorMessage(templateOf(code), shown) };
}

/**
 * {@link amountError} for an error at its path in `data`, a value of `type`: the errors of a form,
 * and those a server sends (`error.errors`). An error elsewhere stays as it is.
 *
 * @internal Shared with `@atscript/moost-wf`.
 */
export function amountErrorIn<E extends AmountFailure>(
  error: E,
  type: TAtscriptAnnotatedType,
  data: unknown,
  locale?: string,
): E {
  const read = (path: string) => getByPath({ value: data }, path);
  const found = error.path ? amountAt(type, error.path) : undefined;
  if (!found) return error;
  const { currency, minorDigits } = resolveMeasurement(found.info, found.path, read);
  if (minorDigits === undefined) return error;
  return amountError(error, read(error.path), { currency, digits: minorDigits }, locale);
}

/** The data {@link amountErrors} got the errors of, and how to word them. */
export interface TErrorsOf {
  /** The type of the data: a form's `def` has it. */
  type: TAtscriptAnnotatedType;
  /** The data that was refused, unwrapped (`formData.value`). */
  data: unknown;
  /** The app's texts. The active UI texts when omitted. */
  t?: UiT;
  /** The app's locale. Numbers are written as `formatLocaleOf` says for it. That of the active UI texts when omitted. */
  locale?: string;
}

/**
 * The `errors` a server answers with, where those of amounts stored in the smallest unit
 * (`@db.amount.minor`) say their numbers as the user sees them: "Expected minimum €1.00, got
 * €0.50", not "100, got 50". For `validatorErrorsToMap(amountErrors(error.errors, { type:
 * def.type, data }))`. An error without its `code`, and a text of the app's own, stay.
 */
export function amountErrors<E extends AmountFailure>(errors: readonly E[], of: TErrorsOf): E[] {
  const texts = getUiTexts();
  const { type, data, t = texts.t, locale = texts.locale() } = of;
  return errors.map((error) => {
    const said = amountErrorIn(error, type, data, formatLocaleOf(locale));
    if (said === error) return error;
    const text = t(said.code!, said.params);
    return { ...said, message: text === said.code ? said.message : text };
  });
}

/** The amount in the smallest unit at `path` in `type`, and the path its currency is next to. */
function amountAt(
  type: TAtscriptAnnotatedType,
  path: string,
): { info: MeasurementInfo; path: string } | undefined {
  const found = propertyAt(type, path);
  const amount = found && minorAmountOf(found.prop);
  return amount && { info: amountInfo(amount), path: found.path };
}

/**
 * The property of `type` that holds `path`, for a path into a list that of the list; `undefined`
 * where the type has no such path. The number of a row may be missing (`lines.sku`).
 *
 * @internal Shared with `server-errors`.
 */
export function propertyAt(
  type: TAtscriptAnnotatedType,
  path: string,
): { prop: TAtscriptAnnotatedType; path: string } | undefined {
  let node: TAtscriptAnnotatedType | undefined = type;
  let property = "";
  let found: TAtscriptAnnotatedType | undefined;
  let at = "";
  for (const key of path.split(".")) {
    const row: TAtscriptAnnotatedType | undefined = /^\d+$/.test(key)
      ? undefined
      : itemOf(node, "0");
    const inObject: TAtscriptTypeObject | undefined =
      objectWith(node, key) ?? (row && objectWith(row, key));
    at = joinPath(at, key);
    node = inObject ? inObject.props.get(key) : itemOf(node, key);
    if (!node) return undefined;
    if (inObject) {
      found = node;
      property = at;
    }
  }
  return found && { prop: found, path: property };
}

/** The object with the property `key` that `node` is, or that a union has. */
function objectWith(node: TAtscriptAnnotatedType, key: string): TAtscriptTypeObject | undefined {
  const { type } = node;
  if (type.kind === "object") {
    return (type as TAtscriptTypeObject).props.has(key) ? (type as TAtscriptTypeObject) : undefined;
  }
  if (type.kind !== "union" && type.kind !== "intersection") return undefined;
  for (const item of (type as TAtscriptTypeComplex).items) {
    const found = objectWith(item, key);
    if (found) return found;
  }
  return undefined;
}

function itemOf(node: TAtscriptAnnotatedType, index: string): TAtscriptAnnotatedType | undefined {
  const { type } = node;
  if (type.kind === "array") return (type as TAtscriptTypeArray).of;
  if (type.kind === "tuple") return (type as TAtscriptTypeComplex).items[Number(index)];
  if (type.kind !== "union") return undefined;
  for (const item of (type as TAtscriptTypeComplex).items) {
    const found = itemOf(item, index);
    if (found) return found;
  }
  return undefined;
}
