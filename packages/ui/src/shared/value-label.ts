import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { UI_VALUE_LABEL } from "./annotation-keys";
import { getFieldMeta } from "./field-resolver";

/**
 * How a code shows with its text (since 0.1.190): `textKey` — `Berlin (BER)`,
 * `keyText` — `BER (Berlin)`, `text` — `Berlin`.
 */
export type ValueLabelArrangement = "textKey" | "keyText" | "text";

/**
 * Where a code's text is, and how it shows: `@ui.valueLabel` of a field (the
 * sibling holding the text, since 0.1.190), or the label of a dictionary
 * (`ResolvedValueHelp.label`: a field of the dictionary, since 0.1.207).
 */
export interface ValueLabel {
  /** The field holding the text: a sibling's name, or a field of the dictionary. */
  field: string;
  arrangement: ValueLabelArrangement;
}

/** A code's text and the arrangement it shows in — what `arrangeText` renders. Since 0.1.207. */
export interface ValueText {
  text: string;
  arrangement: ValueLabelArrangement;
}

/** The field's `@ui.valueLabel`, the arrangement defaulted to `textKey`; `undefined` without one. */
export function valueLabelOf(prop: TAtscriptAnnotatedType): ValueLabel | undefined {
  const meta = getFieldMeta(prop, UI_VALUE_LABEL) as
    | { field: string; arrangement?: ValueLabelArrangement }
    | undefined;
  if (!meta?.field) return undefined;
  return { field: meta.field, arrangement: meta.arrangement ?? "textKey" };
}

/**
 * The one rendering of a code with its text (since 0.1.190) — a sibling's
 * (`@ui.valueLabel`) or a dictionary's (`valueHelpText`, since 0.1.207):
 * `textKey` (default) `text (key)`, `keyText` `key (text)`, `text` the text
 * alone. An empty text (`undefined`, `null`, `""`, or no scalar) yields the
 * key; an empty key yields `""` — a text without a code labels nothing.
 */
export function arrangeText(
  key: string,
  text: unknown,
  arrangement: ValueLabelArrangement = "textKey",
): string {
  if (key === "") return "";
  const label = codeOf(text);
  if (!label) return key;
  if (arrangement === "text") return label;
  return arrangement === "keyText" ? `${key} (${label})` : `${label} (${key})`;
}

/**
 * A value as a code (since 0.1.207): a non-empty string, or a finite number
 * written out; `undefined` for anything else. Only a code shows with a text
 * (`displayValue`, `arrangeText`) or is looked up in a dictionary
 * (`valueHelpText`).
 */
export function codeOf(value: unknown): string | undefined {
  if (typeof value === "string") return value === "" ? undefined : value;
  return typeof value === "number" && Number.isFinite(value) ? String(value) : undefined;
}
