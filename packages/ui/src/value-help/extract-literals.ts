import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeArray,
  TAtscriptTypeComplex,
  TAtscriptTypeFinal,
} from "@atscript/typescript/utils";
import { UI_LITERAL_LABEL } from "../shared/annotation-keys";
import { getUiTexts, type UiT } from "../i18n/ui-texts";
import { userText, type UserTextT } from "../i18n/model-texts";
import { AS_UI_MESSAGES } from "../messages";
import { toMainUnit } from "../form/amount";
import { amountInfo, minorAmountOf } from "../form/measurement";

/**
 * One literal of a union: `key` / `label` are the string forms the UI keys
 * on; `value` is the typed literal (`true`, `3`, `'a'`) — what a filter or a
 * form must send to the server.
 */
export interface LiteralOption {
  key: string;
  label: string;
  value: string | number | boolean;
  /** The sentence that explains it (`@ui.literalLabel`'s third argument); no key without one. */
  description?: string;
}

/** An entry of `@ui.literalLabel`. */
interface LiteralLabel {
  value: string;
  label: string;
  description?: string;
}

/**
 * The English labels an unlabelled `boolean` value shows — in table cells,
 * filter chips, the filter picker, export and read-only form fields. They are
 * the UI texts `UI_YES` / `UI_NO` (`AS_UI_MESSAGES`), shown in the UI locale.
 */
export const DEFAULT_BOOLEAN_LABELS: Readonly<Record<"true" | "false", string>> = Object.freeze({
  true: AS_UI_MESSAGES.UI_YES,
  false: AS_UI_MESSAGES.UI_NO,
});

/**
 * Extracts options from a union of literal types (e.g. 'a' | 'b' | 'c') or a
 * `boolean` (the two values `true` / `false`, labelled
 * {@link DEFAULT_BOOLEAN_LABELS} unless `@ui.literalLabel` says otherwise).
 * `null` / `undefined` members of a union (`'a' | 'b' | null`, `boolean | null`)
 * are not values and are skipped. Returns undefined for anything else.
 *
 * Handles nested unions created by flattenAnnotatedType, which recurses
 * into union items and produces synthetic unions containing both individual
 * literals and the original union type as nested items.
 *
 * `text` translates the `@ui.literalLabel` labels and descriptions (the literals themselves
 * are data).
 */
export function extractLiteralOptions(
  prop: TAtscriptAnnotatedType,
  outer?: TAtscriptAnnotatedType,
  t: UiT = getUiTexts().t,
  text?: UserTextT,
): LiteralOption[] | undefined {
  const items =
    prop.type.kind === "union"
      ? (prop.type as TAtscriptTypeComplex).items
      : isBooleanPrimitive(prop)
        ? [prop]
        : undefined;
  const result = items && collectLiterals(items, new Set(), t);
  if (!result || result.length === 0) return undefined;
  // Amounts in the smallest unit (`500 | 1000` cents) are chosen in the main one.
  const digits = amountInfo(minorAmountOf(prop) ?? (outer && minorAmountOf(outer))).minorDigits;
  if (digits !== undefined) {
    for (const option of result) option.label = toMainUnit(option.value, digits) ?? option.label;
  }
  // `@ui.literalLabel`: a label per literal, raw text otherwise, and its description.
  // `mergeStrategy: "append"` lists the referenced type's labels first, then the prop's own,
  // so the later entry of a Map wins: for the same literal the prop's label overrides the type's.
  // `outer` is the array prop whose element type this is (`tags: Tag[]`): its own labels
  // are the prop's and win over the element type's. A description is replaced only by another
  // one: a prop that relabels a literal keeps the type's, and `''` takes it away.
  const labels = [prop, outer].flatMap(
    (node) =>
      userText(
        UI_LITERAL_LABEL,
        node?.metadata.get(UI_LITERAL_LABEL) as LiteralLabel[] | undefined,
        text,
      ) ?? [],
  );
  if (labels.length) {
    const byValue = new Map(result.map((option) => [option.key, option]));
    for (const { value, label, description } of labels) {
      const option = byValue.get(value);
      if (!option) continue;
      option.label = label;
      if (description) option.description = description;
      else if (description === "") delete option.description;
    }
  }
  return result;
}

/**
 * The literal options of a field: a literal union's or a boolean's,
 * or those of an array of one (`tags: Tag[]`, `flags: boolean[]`), where the array
 * prop's own `@ui.literalLabel` labels win over the element type's. `undefined` when
 * the field is neither.
 */
export function extractFieldLiteralOptions(
  prop: TAtscriptAnnotatedType,
  t: UiT = getUiTexts().t,
  text?: UserTextT,
): LiteralOption[] | undefined {
  if (prop.type.kind === "array") {
    return extractLiteralOptions((prop.type as TAtscriptTypeArray).of, prop, t, text);
  }
  return extractLiteralOptions(prop, undefined, t, text);
}

/** The `@ui.literalLabel` of `value` on one of `nodes`: a later one counts more. */
export function literalLabel(
  value: string | number | boolean,
  nodes: readonly TAtscriptAnnotatedType[],
): string | undefined {
  return nodes
    .flatMap((node) => (node.metadata.get(UI_LITERAL_LABEL) as LiteralLabel[] | undefined) ?? [])
    .findLast((entry) => entry.value === String(value))?.label;
}

/** A `null` / `undefined` member of a union (`T | null`): no value of its own. */
export function isEmptyMember(item: TAtscriptAnnotatedType): boolean {
  const dt = (item.type as TAtscriptTypeFinal).designType;
  return item.type.kind === "" && (dt === "null" || dt === "undefined");
}

/** A `boolean` (not a `true` / `false` literal). */
function isBooleanPrimitive(prop: TAtscriptAnnotatedType): boolean {
  const final = prop.type as TAtscriptTypeFinal;
  return prop.type.kind === "" && final.designType === "boolean" && final.value === undefined;
}

/** Returns true when the annotated type is a union composed entirely of literal values. */
export function isPureLiteralUnion(prop: TAtscriptAnnotatedType): boolean {
  if (prop.type.kind !== "union") return false;
  return checkAllLiterals((prop.type as TAtscriptTypeComplex).items);
}

/** Walks union items returning true only if every leaf is a literal value. */
function checkAllLiterals(items: TAtscriptAnnotatedType[]): boolean {
  for (const item of items) {
    if (item.type.kind === "" && (item.type as TAtscriptTypeFinal).value !== undefined) continue;
    if (item.type.kind === "union") {
      if (!checkAllLiterals((item.type as TAtscriptTypeComplex).items)) return false;
      continue;
    }
    return false;
  }
  return items.length > 0;
}

/**
 * Recursively collects literal values from union items: a literal is one value
 * (a `true` / `false` literal default-labelled like a boolean's), a `boolean` the
 * two (`true` / `false`, default-labelled), a `null` / `undefined`
 * member none. Returns null if any other item is found (no options).
 * Returns empty array when all items are valid but already seen (deduped).
 */
function collectLiterals(
  items: TAtscriptAnnotatedType[],
  seen: Set<string>,
  t: UiT,
): LiteralOption[] | null {
  const result: LiteralOption[] = [];
  const add = (raw: string | number | boolean) => {
    const val = String(raw);
    if (!seen.has(val)) {
      seen.add(val);
      // a `true` / `false` literal reads like a boolean's value
      const label = typeof raw === "boolean" ? t(raw ? "UI_YES" : "UI_NO") : val;
      result.push({ key: val, label, value: raw });
    }
  };
  for (const item of items) {
    const final = item.type as TAtscriptTypeFinal;
    if (item.type.kind === "" && final.value !== undefined) {
      add(final.value as string | number | boolean);
    } else if (isBooleanPrimitive(item)) {
      add(true);
      add(false);
    } else if (isEmptyMember(item)) {
      continue;
    } else if (item.type.kind === "union") {
      const nested = collectLiterals((item.type as TAtscriptTypeComplex).items, seen, t);
      if (nested === null) return null;
      result.push(...nested);
    } else {
      return null;
    }
  }
  return result;
}
