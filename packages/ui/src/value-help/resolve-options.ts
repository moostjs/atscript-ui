import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeArray,
  TAtscriptTypeComplex,
  TAtscriptTypeFinal,
} from "@atscript/typescript/utils";
import type { TFormEntryOptions } from "./types";
import { UI_FORM_FN_OPTIONS, UI_FORM_OPTIONS } from "../shared/annotation-keys";
import { resolveFieldProp, asArray } from "../shared/field-resolver";
import { extractFieldLiteralOptions, extractLiteralOptions } from "./extract-literals";
import type { UiT } from "../i18n/ui-texts";
import { userText, type UserTextT } from "../i18n/model-texts";

/** Extracts the key from an option entry. */
export function optKey(opt: TFormEntryOptions): string {
  return typeof opt === "string" ? opt : opt.key;
}

/** Extracts the display label from an option entry. */
export function optLabel(opt: TFormEntryOptions): string {
  return typeof opt === "string" ? opt : opt.label;
}

/** Extracts the sentence that explains an option entry; `undefined` without one. */
export function optDescription(opt: TFormEntryOptions): string | undefined {
  return typeof opt === "string" ? undefined : opt.description || undefined;
}

/** A part of an option list: the options of one group, or some without any (no `group` key). */
export interface OptionGroup {
  group?: string;
  options: TFormEntryOptions[];
}

/**
 * An option list in its groups, for a control that shows them. A group stands where its first
 * option does, with all its options in their order; options without a group stay where they are,
 * between the groups. One part, or none for an empty list, when no option has a group.
 */
export function groupOptions(options: readonly TFormEntryOptions[] | undefined): OptionGroup[] {
  const parts: OptionGroup[] = [];
  const named = new Map<string, OptionGroup>();
  for (const option of options ?? []) {
    const group = typeof option === "string" ? undefined : option.group || undefined;
    let part = group ? named.get(group) : parts.at(-1);
    if (!part || part.group !== group) {
      part = group ? { group, options: [] } : { options: [] };
      parts.push(part);
      if (group) named.set(group, part);
    }
    part.options.push(option);
  }
  return parts;
}

const labelMaps = new WeakMap<object, Map<string, string>>();

/**
 * The display label of the option holding `value` (`@ui.literalLabel`) — of a
 * literal-union (or boolean) column, or of a form field's options (a plain
 * string option is its own label). `undefined` when there are no options or
 * none matches. Map-backed per options array, so rendering
 * a table does not scan the options per cell. The one lookup behind the table
 * cell, the filter chips, export, read-only form fields and a custom cell.
 */
export function optionLabel(
  holder: { options?: readonly TFormEntryOptions[] },
  value: unknown,
): string | undefined {
  const options = holder.options;
  if (!options?.length) return undefined;
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
    return undefined;
  }
  let labels = labelMaps.get(options);
  if (!labels) {
    labels = new Map(options.map((o) => [optKey(o), optLabel(o)]));
    labelMaps.set(options, labels);
  }
  return labels.get(String(value));
}

/**
 * Converts raw option annotation value to a normalized array. `t` translates
 * the labels (never the keys: an option without a value is its own key). None for no value.
 */
export function parseStaticOptions(raw: unknown, t?: UserTextT): TFormEntryOptions[] {
  const items = raw === undefined || raw === null ? [] : asArray<unknown>(raw);
  return items.map((item) => {
    if (typeof item === "object" && item !== null && "label" in item) {
      const { label, value } = item as { label: string; value?: string };
      const shown = userText(UI_FORM_OPTIONS, { label }, t).label;
      if (value !== undefined) return { key: value, label: shown };
      return shown === label ? label : { key: label, label: shown };
    }
    return String(item);
  });
}

/** The scalars a field may hold: its own, those of its union, or those of its items. */
function scalarsOf({ type }: TAtscriptAnnotatedType): TAtscriptTypeFinal[] {
  if (type.kind === "") return [type as TAtscriptTypeFinal];
  if (type.kind === "union") return (type as TAtscriptTypeComplex).items.flatMap(scalarsOf);
  return type.kind === "array" ? scalarsOf((type as TAtscriptTypeArray).of) : [];
}

/** `options` with the value to store at each whose key is not that itself: `1` in a `number`. */
function withValues(
  options: TFormEntryOptions[],
  prop: TAtscriptAnnotatedType,
): TFormEntryOptions[] {
  const scalars = scalarsOf(prop);
  const takes = new Set(scalars.map((one) => (one.value === undefined ? one.designType : "")));
  const valueOf = (key: string): unknown => {
    const literal = scalars.find(({ value }) => value !== undefined && String(value) === key);
    if (literal) return literal.value;
    if (takes.has("string") || takes.has("decimal") || takes.has("long")) return key;
    if (takes.has("number") && key.trim() && Number.isFinite(Number(key))) return Number(key);
    return takes.has("boolean") && (key === "true" || key === "false") ? key === "true" : key;
  };
  return options.map((option) => {
    if (typeof option === "object" && option.value !== undefined) return option;
    // A function without types may return a number as the key.
    const key = String(optKey(option));
    const value = valueOf(key);
    return typeof value === "number" || typeof value === "boolean"
      ? { ...(typeof option === "object" && option), key, label: optLabel(option), value }
      : option;
  });
}

/**
 * Resolves options from metadata with a fallback chain:
 * 1. `@ui.form.fn.options` (dynamic, compiled by ui-fns)
 * 2. `@ui.form.options` (static annotation)
 * 3. Literal union / boolean extraction (auto-derived from type); `labelsFrom`
 *    (`FormFieldDef.labelsFrom`) adds an enclosing prop's labels
 * 4. Future: dictionary / value-help lookup
 *
 * An option of 1 or 2 stores its key in the type of the field (`value`): `1`, not `"1"`, in a
 * `number` or a `number[]`.
 *
 * `t` words the default boolean labels (`UI_YES` / `UI_NO`); the active UI
 * texts when omitted — a component passes its app's (`useAsLocale().t`).
 * `text` translates the labels the model declares (`@ui.form.options`,
 * `@ui.literalLabel`); a computed option list is the fn's own to translate.
 */
export function resolveOptions(
  prop: TAtscriptAnnotatedType,
  scope: object,
  labelsFrom?: TAtscriptAnnotatedType,
  t?: UiT,
  text?: UserTextT,
): TFormEntryOptions[] | undefined {
  const resolved = resolveFieldProp<TFormEntryOptions[]>(
    prop,
    UI_FORM_FN_OPTIONS,
    UI_FORM_OPTIONS,
    scope,
    { transform: (raw) => parseStaticOptions(raw, text) },
  );
  if (resolved !== undefined) return resolved && withValues(resolved, prop);
  return labelsFrom
    ? extractLiteralOptions(prop, labelsFrom, t, text)
    : extractFieldLiteralOptions(prop, t, text);
}
