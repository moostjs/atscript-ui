import {
  fieldColumn,
  joinPath,
  NUMERIC_VALUE_KINDS,
  resolveMeasurement,
  str,
  toDate,
  toMainUnit,
  userText,
  type ColumnDef,
  type TableDef,
} from "@atscript/ui";
import {
  formatCellText,
  getCellValue,
  itemText,
  valueWords,
  type CellTextOptions,
} from "../cells/cell-text";
import { CHAR_EM, computeDefaultColumnWidth } from "../columns/column-widths";
import { measureRefs } from "../grouping/normalize";
import {
  DATE_TYPES,
  exportParts,
  storedText,
  withRefs,
  wordsFor,
  type ExportValue,
  type ExportValues,
} from "./export-values";
import type { XlsxCell, XlsxColumn, XlsxFormat } from "./xlsx";

// What a value of a column is in an Excel file. The writer itself is `./xlsx`.

/**
 * The value of `column` in `row` for a cell of Excel: a number as a number with its currency, unit
 * and digits, a date as a date, and what the table shows with words as these words.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function exportCell(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts: CellTextOptions = {},
): XlsxCell {
  const value = getCellValue(row, column.path);
  if (value === null || value === undefined) return null;
  const isWords =
    (typeof value === "object" && !(value instanceof Date)) ||
    valueWords(column, value, opts, row) !== undefined;
  if (isWords) return formatCellText(column, row, opts);
  return numberCell(column, value, (path) => getCellValue(row, path), opts.locale);
}

/**
 * {@link exportCell} for many rows, with what is to be written of each value.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function exportCellReader(
  column: ColumnDef,
  opts: CellTextOptions,
  value: ExportValue,
): (row: Record<string, unknown>) => XlsxCell {
  if (value === "raw") return (row) => storedCell(column, getCellValue(row, column.path));
  const [own, words] = wordsFor(column, opts, value);
  return (row) => exportCell(own, row, words);
}

/**
 * `value` of `column` as it is stored: an amount in cents as these, a code without its text. A date
 * is a date, and a number a number without a format.
 *
 * @internal Shared with the totals of an export.
 */
export function storedCell(column: ColumnDef, value: unknown): XlsxCell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || DATE_TYPES.has(column.type)) {
    return numberCell(column, value, () => undefined);
  }
  if (typeof value === "object") return storedText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  return isNumeric(column) ? { value: str(value), format: {} } : str(value);
}

const isNumeric = ({ type, valueKind }: ColumnDef): boolean =>
  type === "number" || (valueKind !== undefined && NUMERIC_VALUE_KINDS.has(valueKind));

/**
 * A number, a date or a plain text of `column`; `read` gives its currency and unit.
 *
 * @internal Shared with the totals of an export.
 */
export function numberCell(
  column: ColumnDef,
  value: unknown,
  read: (path: string) => unknown,
  locale?: string,
): XlsxCell {
  const { type, valueKind } = column;
  if (value instanceof Date || DATE_TYPES.has(type)) {
    const found = toDate(value);
    // The epoch, which the table shows as no date.
    if (!found) return typeof value === "string" ? value : null;
    if (!found.dateOnly) {
      return { value: found.date, format: { date: type === "date" ? "day" : "time" } };
    }
    return { value: found.date.toISOString().slice(0, 10), format: { date: "day" } };
  }
  const number = typeof value === "number" ? value : str(value);
  if (!isNumeric(column)) return number;

  const measured = resolveMeasurement(column, column.path, read, locale);
  const { currency, unit, minorDigits } = measured;
  // Without its currency an amount in the smallest unit is a number as it is stored.
  let digits = column.minor && minorDigits === undefined ? undefined : measured.shownScale;
  if (valueKind === "integer" || valueKind === "long") digits ??= 0;
  const format: XlsxFormat = {
    ...(currency && { currency }),
    ...(unit && { unit }),
    ...(digits !== undefined && { digits }),
  };
  const shown = minorDigits === undefined ? number : (toMainUnit(number, minorDigits) ?? number);
  return { value: shown, format };
}

/** One character in the units of a column's width; in px that of a text of 13 px. */
const CHAR_IN: Record<string, number> = { em: CHAR_EM, rem: CHAR_EM, px: 8 };

/**
 * The width of a column in characters: `width` as a table has it, else what its type needs.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function sheetWidth(column: ColumnDef, width = computeDefaultColumnWidth(column)): number {
  const [, size, unit = ""] = /^([\d.]+)(px|r?em)$/.exec(width) ?? [];
  const chars = size ? Number(size) / CHAR_IN[unit]! : 20;
  // A number or a date that finds no room is shown as "####".
  const least = column.type === "datetime" || column.type === "relative" ? 17 : 12;
  return Math.min(60, Math.max(least, Math.round(chars)));
}

export interface TypedSheetOptions extends CellTextOptions {
  /** What stands in the file: `{ customerId: ["raw", "label"] }`, or a word for all. */
  values?: ExportValues;
}

/** The columns and the rows of an Excel sheet, made from a type. */
export interface TypedSheet {
  columns: XlsxColumn[];
  row: (row: object) => XlsxCell[];
}

/**
 * The fields of `type` as an Excel sheet, for a place without a table, such as a server: the labels,
 * and each value as the export of a table writes it. `paths` as in `formatFieldValue`.
 *
 * ```ts
 * const { columns, row } = typedSheet(Order, ["id", "due", "total"], { locale: "nl-NL", t });
 * const book = createXlsx({ timeZone: "Europe/Amsterdam" });
 * const sheet = book.sheet("Orders", columns);
 * for await (const orders of pages) await sheet.add(orders.map(row));
 * ```
 *
 * An amount whose currency is in another field has that field beside it, unless `paths` has it: read
 * it with the rows. On a server pass `locale` and `t` each time.
 *
 * @throws when the type has no field at a path.
 */
export function typedSheet(
  type: TableDef["type"],
  paths: readonly string[],
  { values, ...options }: TypedSheetOptions = {},
): TypedSheet {
  const find = (path: string) => {
    const field = fieldColumn(type, path, options.t);
    return field && { path, ...field };
  };
  const asked = paths.map((path) => {
    const field = find(path);
    if (!field) {
      const name = type.id ? `the type "${type.id}"` : "the type";
      throw new Error(`[atscript-ui] typedSheet: ${name} has no field "${path}".`);
    }
    return field;
  });
  const fields = withRefs(asked, {
    path: ({ path }) => path,
    refs: ({ column, holder, item }) =>
      item === undefined ? measureRefs(column).map((ref) => joinPath(holder, ref)) : [],
    create: find,
  });
  const parts = fields.flatMap(({ path, column, holder, item }) => {
    const label = userText("meta.label", column.label, options.t);
    return exportParts({ ...column, path, label }, values, options.t).map((part) => {
      const read = exportCellReader(column, options, part.value);
      const [own, words] = wordsFor(column, options, part.value);
      return {
        label: part.label,
        width: sheetWidth(column),
        read(record: Record<string, unknown>): XlsxCell {
          const held = holder ? getCellValue(record, holder) : record;
          if (typeof held !== "object" || held === null) return null;
          const row = held as Record<string, unknown>;
          if (item === undefined) return read(row);
          const list = getCellValue(row, column.path);
          if (!Array.isArray(list)) return null;
          return part.value === "raw"
            ? storedCell(column, list[item])
            : itemText(own, list[item], row, words);
        },
      };
    });
  });
  return {
    columns: parts.map(({ label, width }) => ({ label, width })),
    row: (row) => parts.map((part) => part.read(row as Record<string, unknown>)),
  };
}
