import type { ColumnDef } from "@atscript/ui";

/** Per-column width entry: `w` is the rendered width, `d` is the default. */
export interface ColumnWidthEntry {
  w: string;
  d: string;
}

/** Map keyed by `ColumnDef.path`. Always fully populated for every column. */
export type ColumnWidthsMap = Record<string, ColumnWidthEntry>;

/** Upper bound applied only to default-width computation. Annotation widths and manual resize are not capped. */
export const MAX_DEFAULT_COLUMN_WIDTH_PX = 320;

/** Width heuristic for one character of cell or header text. */
const CHAR_PX = 8;

/**
 * An amount of seven digits: 16 characters in the longest usual form (`CHF 1,234,567.00`), and
 * the cell's padding. The same for every currency, as the row or the locale decides its text.
 */
const AMOUNT_PX = 16 * CHAR_PX + 32;

/** The day and the time in the longest usual form (`28 de mar. de 2026, 22:48`), and the cell's padding. */
const DATETIME_PX = 25 * CHAR_PX + 32;

/**
 * What a header cell takes beyond its label: the `<th>` padding (`px-$m`,
 * 1em per side), the gap before the indicators (`$xs`, 0.382em) and one
 * 1em indicator (the column-menu chevron or the sort arrow) — 3.4em, 44px
 * at a 13px table font, rounded up.
 */
const HEADER_CHROME_PX = 48;

/**
 * Computes a sane default width for a column from its type, length annotation
 * and header label.
 *
 * Resolution order:
 *   1. col.width (`@ui.table.width` annotation) wins outright.
 *   2. Otherwise pick from a type-based table; `text` columns with `maxLen`,
 *      labelled booleans and enums derive from char-count × CHAR_PX.
 *   3. Widen to what the header needs to show `col.label` whole (`headerPx`),
 *      whatever the type.
 *   4. Clamp the result to 64px … MAX_DEFAULT_COLUMN_WIDTH_PX (does not apply
 *      to step 1).
 */
export function computeDefaultColumnWidth(col: ColumnDef): string {
  if (col.width) return col.width;
  return `${capDefault(Math.max(rawDefaultPx(col), headerPx(col)))}px`;
}

function rawDefaultPx(col: ColumnDef): number {
  switch (col.type) {
    case "boolean":
      // labelled values (`Yes` / `No`, `@ui.literalLabel`) fit without
      // truncation; `capDefault` supplies the 64px floor
      return longestLabel(col) * CHAR_PX + 32;
    case "number":
      return col.currencyCode || col.currencyRefField ? AMOUNT_PX : 96;
    case "datetime":
      return DATETIME_PX;
    case "ref":
      return 200;
    case "array":
    case "object":
      return 240;
    case "enum": {
      return col.options?.length ? Math.max(96, longestLabel(col) * CHAR_PX + 48) : 160;
    }
    case "text": {
      if (col.maxLen && col.maxLen > 0) {
        return Math.max(96, col.maxLen * CHAR_PX + 32);
      }
      return 200;
    }
    default:
      return 160;
  }
}

/** Width the header cell needs to show the column label without truncation. */
function headerPx(col: ColumnDef): number {
  return (col.label?.length ?? 0) * CHAR_PX + HEADER_CHROME_PX;
}

/** Character count of the longest option label (`0` without options). */
function longestLabel(col: ColumnDef): number {
  let longest = 0;
  for (const opt of col.options ?? []) {
    if (opt.label.length > longest) longest = opt.label.length;
  }
  return longest;
}

function capDefault(px: number): number {
  if (px < 64) return 64;
  if (px > MAX_DEFAULT_COLUMN_WIDTH_PX) return MAX_DEFAULT_COLUMN_WIDTH_PX;
  return px;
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
