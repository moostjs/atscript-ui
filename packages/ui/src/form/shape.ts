import { optKey } from "../value-help/resolve-options";
import type { TOptionalMode } from "./optional-mode";
import type { FormArrayFieldDef, TFormEntryOptions } from "./types";

/**
 * Whether an input shows the optional tri-state — the "Not set" placeholder and
 * the unset ×: an optional field in the `"technical"` mode. An
 * optional field without `optionalMode` is `"business"`: a plain input.
 */
export function isTriState(props: {
  optional?: boolean | undefined;
  optionalMode?: TOptionalMode | undefined;
}): boolean {
  return !!props.optional && props.optionalMode === "technical";
}

/**
 * Match the input shape on commit: `null`/`undefined` model → write the
 * canonical string (first-ever commit); pre-existing string → string;
 * pre-existing number → number (caller opted into float; the precision
 * loss is on them).
 *
 * @internal Shared with `@atscript/vue-form` (`useAsDecimal`).
 */
export function preserveShape(
  original: string | number | null | undefined,
  normalized: string,
): string | number {
  if (original === null || original === undefined) return normalized;
  if (typeof original === "string") return normalized;
  return Number(normalized);
}

/**
 * The one loaded row holding `value` in `field` — `undefined` when none does or
 * when several do (a dictionary whose key has more members than the committed
 * field): the value is then committed without a row, so no fill guesses one.
 */
export function soleRow(
  rows: readonly Record<string, unknown>[],
  field: string,
  value: unknown,
): Record<string, unknown> | undefined {
  let found: Record<string, unknown> | undefined;
  for (const row of rows) {
    if (row[field] !== value) continue;
    if (found) return undefined;
    found = row;
  }
  return found;
}

/** The `options` a multi-select's `values` hold, in the options' order. */
export function heldOptions(
  options: readonly TFormEntryOptions[] | undefined,
  values: unknown,
): TFormEntryOptions[] {
  if (!options || !Array.isArray(values) || values.length === 0) return [];
  const held = new Set(values.map(String));
  return options.filter((o) => held.has(optKey(o)));
}

/** A typed tag as an item of its array: a number when the array holds numbers. */
export function tagItem(
  text: string,
  field: Pick<FormArrayFieldDef, "numericItems"> | undefined,
): string | number {
  const trimmed = text.trim();
  return field?.numericItems && trimmed !== "" ? Number(trimmed) : trimmed;
}

/** `items` without what {@link tagItem} made of a text that is none: `""` and `NaN`. */
export function tagItems<T>(items: readonly T[]): T[] {
  return items.filter((v) => v !== "" && !Number.isNaN(v));
}
