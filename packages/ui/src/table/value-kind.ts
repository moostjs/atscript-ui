import { canonicalLong } from "@atscript/db/meta";
import type { TFormEntryOptions } from "../value-help/types";
import type { ColumnValueKind } from "./types";

/**
 * Storage kinds that hold numbers (a `timestamp` is epoch ms, but filters treat
 * it as a date). A `decimal` or `long` value is exact numeric text, not a JS
 * number.
 */
export const NUMERIC_VALUE_KINDS: ReadonlySet<ColumnValueKind> = new Set<ColumnValueKind>([
  "number",
  "integer",
  "decimal",
  "long",
]);

const NUMERIC_TEXT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Whether `raw` is plain decimal-number text (`12`, `-0.5`, `1e3`) — not `Infinity`, `0x1`, or `1_000`. Since 0.1.205. */
export function isNumericText(raw: string): boolean {
  return NUMERIC_TEXT.test(raw.trim());
}

/**
 * The typed value of numeric text — what a filter or a search sends for a
 * field of storage kind `valueKind` — or `undefined` when the text is no such
 * value:
 *
 * - an `integer` takes whole numbers only;
 * - a `decimal` keeps the text as a **string** (a JS number would round it);
 * - a `long` takes integer text within the 64-bit range, as canonical text
 *   (`" +007 "` → `"7"`);
 * - any other kind gets a finite number.
 *
 * Since 0.1.205 (`@atscript/ui-table`'s filter coercion before).
 */
export function coerceNumericText(
  raw: string,
  valueKind?: ColumnValueKind,
): string | number | undefined {
  if (!isNumericText(raw)) return undefined;
  const text = raw.trim();
  if (valueKind === "decimal") return text;
  if (valueKind === "long") return canonicalLong(text);
  const n = Number(text);
  if (!Number.isFinite(n)) return undefined;
  return valueKind === "integer" && !Number.isInteger(n) ? undefined : n;
}

/**
 * The typed value of an option — a column's or a form field's — the literal
 * itself (`true`, `3`, `'a'`), falling back to the string `key` for a hand-built
 * option that has no `value`; a plain string option is itself. What a filter
 * sends and what a select / radio / multiselect writes into the model.
 * Since 0.1.148; form options (`TFormEntryOptions`) since 0.1.165.
 */
export function optionValue(option: TFormEntryOptions): string | number | boolean {
  return typeof option === "string" ? option : (option.value ?? option.key);
}
