import type { ColumnDef } from "@atscript/ui";

/** Per-column width entry: `w` is the rendered width, `d` is the default. */
export interface ColumnWidthEntry {
  w: string;
  d: string;
}

/** Map keyed by `ColumnDef.path`. Always fully populated for every column. */
export type ColumnWidthsMap = Record<string, ColumnWidthEntry>;

/**
 * The default widths are in `em`, so that they grow with the text of the table. The upper bound
 * is for them alone: neither `@ui.table.width` nor what the user pulls is capped.
 */
export const MAX_DEFAULT_COLUMN_WIDTH_EM = 24.6;
const MIN_WIDTH = 4.9;

/**
 * Room for one character of a cell or a header, in `em`: that of a digit in most fonts for
 * screens and in the monospaced ones (0.55 to 0.63), and more than most letters need.
 *
 * @internal Shared with the export.
 */
export const CHAR_EM = 0.615;

/** The padding of a cell (`px-$m`, 1em per side) and some air. */
const PADDING = 2.2;

/**
 * The same with a mark of 1em beside the text and the gap between them: the chevron of the menu or
 * the arrow of the sorting in a header, the icon of a status badge in a cell.
 */
const PADDING_AND_MARK = 3.69;

/** The longest usual form of each: `1,234,567`, `1,234,567.00` and `CHF 1,234,567.00`. */
const INTEGER_CHARS = 9;
const NUMBER_CHARS = 12;
const AMOUNT_CHARS = 16;

/** The width of a text without a length, by type. `date`, as any other type: `28 de mar. de 2026`. */
const TYPE_WIDTHS: Record<string, number> = {
  // `28 de mar. de 2026, 22:48`: mostly narrow letters.
  datetime: 16,
  text: 15.4,
  ref: 15.4,
  array: 18.5,
  object: 18.5,
};
const OTHER_WIDTH = 12.3;
const MIN_TEXT_WIDTH = 7.4;

/**
 * The default width of a column: `@ui.table.width` as it is, else in `em` what the type, the longest
 * label of a value or `@expect.maxLength` needs, and never less than the header's label.
 */
export function computeDefaultColumnWidth(col: ColumnDef): string {
  if (col.width) return col.width;
  const header = widthOf(col.label?.length ?? 0, PADDING_AND_MARK);
  const em = Math.min(Math.max(contentWidth(col), header, MIN_WIDTH), MAX_DEFAULT_COLUMN_WIDTH_EM);
  // Up, or the rounding cuts what just fits.
  return `${Math.ceil(em * 10 - 1e-6) / 10}em`;
}

const widthOf = (chars: number, beside: number): number => chars * CHAR_EM + beside;

function contentWidth(col: ColumnDef): number {
  const { type, options, maxLen = 0 } = col;
  if (type === "boolean") return widthOf(longestLabel(options), PADDING);
  if (type === "number") return widthOf(numberChars(col), PADDING);
  if (type === "enum" && options?.length) {
    return Math.max(MIN_TEXT_WIDTH, widthOf(longestLabel(options), PADDING_AND_MARK));
  }
  if (type === "text" && maxLen > 0) return Math.max(MIN_TEXT_WIDTH, widthOf(maxLen, PADDING));
  return TYPE_WIDTHS[type] ?? OTHER_WIDTH;
}

function numberChars(col: ColumnDef): number {
  if (col.currencyCode || col.currencyRefField) return AMOUNT_CHARS;
  const isInteger = col.valueKind === "integer" || col.valueKind === "long" || col.identifier;
  return isInteger ? INTEGER_CHARS : NUMBER_CHARS;
}

/** Character count of the longest label (`0` without options). */
function longestLabel(options: ColumnDef["options"] = []): number {
  let longest = 0;
  for (const { label } of options) if (label.length > longest) longest = label.length;
  return longest;
}

/**
 * Reconciles a current ColumnWidthsMap against the latest column list:
 *   - new columns get a fresh `{ w: d, d }` entry where `d = computeDefaultColumnWidth(col)`
 *   - existing columns refresh `d`; a resized `w` (one that differs from the old `d`) is kept,
 *     an unresized one follows the new default (a label or locale change moves the default)
 *   - paths no longer present are kept (preserves user widths if columns reappear)
 *
 * Returns a NEW map only when something actually changed; otherwise returns `current`
 * so a shallowRef writer can short-circuit.
 */
export function reconcileColumnWidthDefaults(
  allColumns: ColumnDef[],
  current: ColumnWidthsMap,
): ColumnWidthsMap {
  let next: ColumnWidthsMap = current;
  for (const col of allColumns) {
    const d = computeDefaultColumnWidth(col);
    const existing = current[col.path];
    if (!existing) {
      if (next === current) next = { ...current };
      next[col.path] = { w: d, d };
    } else if (existing.d !== d) {
      if (next === current) next = { ...current };
      next[col.path] = { w: existing.w === existing.d ? d : existing.w, d };
    }
  }
  return next;
}
