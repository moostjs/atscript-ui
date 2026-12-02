import type { ColumnDef } from "@atscript/ui";
import { formatCellText, getCellValue, valueWords, type CellTextOptions } from "../cells/cell-text";
import type { ExportScalar } from "./csv";

/**
 * The scalar an export carries for `column` of `row`: the cell's words
 * (`formatCellText`) where the value has them, the value itself where a
 * spreadsheet wants it typed.
 *
 * - `null` / `undefined` → `null` (an empty CSV field).
 * - a value with words (`displayValue`, as the cell shows it) → the words, so
 *   the file reads like the screen: an option's **label** (union / enum),
 *   `Yes` / `No` for a boolean (since 0.1.207 also outside a boolean column),
 *   a code with its text, in its arrangement — a `@ui.valueLabel` sibling's
 *   (since 0.1.190), else the dictionary's (`opts.valueText`, since 0.1.207).
 * - arrays → their items' words (`formatCellItems`), comma-joined; other
 *   objects → JSON.
 * - `Date` → ISO 8601 (spreadsheet- and re-import-friendly, unlike a
 *   locale-formatted date).
 * - numbers and strings otherwise pass through untouched, so a spreadsheet
 *   keeps them numeric.
 *
 * `opts` are the cells' (`formatCellText`): a table's `state.textOptions`
 * words the file as its cells — `Yes` / `No` in the app's UI texts, codes with
 * their dictionary texts. Callers override per column (`formatters`) or
 * globally (`formatCell`) when they want different text. Takes the row and the
 * cells' options since 0.1.207 (before: the value, the column and the row).
 */
export function resolveExportValue(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts: CellTextOptions = {},
): ExportScalar {
  const value = getCellValue(row, column.path);
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
    return valueWords(column, value, opts, row) ?? value;
  }
  return formatCellText(column, row, opts);
}
