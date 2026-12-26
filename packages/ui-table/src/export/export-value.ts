import { str, toDate, type ColumnDef } from "@atscript/ui";
import {
  cellMainUnit,
  formatCellText,
  getCellValue,
  valueWords,
  type CellTextOptions,
} from "../cells/cell-text";
import { formatDay, wallTimeOf } from "../filters/temporal";
import type { ExportScalar } from "./csv";
import { DATE_TYPES, storedText, wordsFor, type ExportValue } from "./export-values";

/**
 * The scalar an export carries for `column` of `row`: the cell's words
 * (`formatCellText`) where the value has them, the value itself where a
 * spreadsheet wants it typed.
 *
 * - `null` / `undefined` → `null` (an empty CSV field).
 * - a value with words (`displayValue`, as the cell shows it) → the words, so
 *   the file reads like the screen: an option's **label** (union / enum),
 *   `Yes` / `No` for a boolean (also outside a boolean column), a code with
 *   its text, in its arrangement — a `@ui.valueLabel` sibling's, else the
 *   dictionary's (`opts.valueText`).
 * - arrays → their items' words (`formatCellItems`), comma-joined; other
 *   objects → JSON.
 * - a date, also a `Date` of any column → {@link momentText}: `2026-10-05 12:30` on the clock of
 *   `opts.timeZone`; a day, or a moment in a `date` column → `2026-10-05`. Not set (`0`) → `null`.
 * - an amount stored in the smallest unit (`@db.amount.minor`) → the number in the
 *   main unit, without its currency (`1999` → `19.99`); as it is stored while the
 *   currency of the row is missing or unknown, as the cell shows it.
 * - numbers and strings otherwise pass through untouched, so a spreadsheet
 *   keeps them numeric.
 *
 * `opts` are the cells' (`formatCellText`): a table's `state.textOptions`
 * words the file as its cells — `Yes` / `No` in the app's UI texts, codes with
 * their dictionary texts. Callers override per column (`formatters`) or
 * globally (`formatCell`) when they want different text.
 */
export function resolveExportValue(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts: CellTextOptions = {},
): ExportScalar {
  const value = getCellValue(row, column.path);
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return dateScalar(column, value, opts);
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
    const words = valueWords(column, value, opts, row);
    if (words !== undefined) return words;
    if (DATE_TYPES.has(column.type)) return dateScalar(column, value, opts);
    return cellMainUnit(column, row, value) ?? value;
  }
  return formatCellText(column, row, opts);
}

/** The dates that an Excel file has as such; as there, a text that is none stays. */
function dateScalar(column: ColumnDef, value: unknown, opts: CellTextOptions): ExportScalar {
  const found = toDate(value);
  if (!found) return typeof value === "string" ? value : null;
  return found.dateOnly
    ? momentText(found.date, "UTC", true)
    : momentText(found.date, opts.timeZone, column.type === "date");
}

/**
 * `moment` as a file has it that knows no dates: `2026-10-05 12:30` on the clock of `timeZone`
 * (default: the runtime's), with its seconds unless they are 0, or the day alone. A spreadsheet
 * reads it as a date, and as a text it sorts in the order of time.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function momentText(moment: Date, timeZone?: string, isDay = false): string | null {
  const ms = moment.getTime();
  if (Number.isNaN(ms)) return null;
  const wall = wallTimeOf(ms, timeZone);
  const day = formatDay(wall);
  if (isDay) return day;
  const { h, mi, s } = wall;
  const clock = (s === 0 ? [h, mi] : [h, mi, s]).map((part) => String(part).padStart(2, "0"));
  return `${day} ${clock.join(":")}`;
}

/**
 * {@link resolveExportValue} for many rows, with what is to be written of each value.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function exportReader(
  column: ColumnDef,
  opts: CellTextOptions,
  value: ExportValue,
): (row: Record<string, unknown>) => ExportScalar {
  if (value === "raw") return (row) => storedScalar(getCellValue(row, column.path));
  const [own, words] = wordsFor(column, opts, value);
  return (row) => resolveExportValue(own, row, words);
}

function storedScalar(value: unknown): ExportScalar {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
    return value;
  }
  return typeof value === "object" ? storedText(value) : str(value);
}
