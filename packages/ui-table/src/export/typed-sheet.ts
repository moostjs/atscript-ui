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
import { computeDefaultColumnWidth } from "../columns/column-widths";
import { measureRefs } from "../grouping/normalize";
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

const DATE_TYPES = new Set(["date", "datetime", "relative"]);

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
  const isNumeric =
    type === "number" || (valueKind !== undefined && NUMERIC_VALUE_KINDS.has(valueKind));
  if (!isNumeric) return number;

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

/**
 * `columns` with the currency or the unit beside each amount, where a field of the row holds it and
 * is not there anyway: nobody then adds euros to dollars unseen. Several amounts of one currency have
 * one such column, beside the first of them.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function withRefs<T>(
  columns: readonly T[],
  of: {
    path: (column: T) => string;
    /** The paths of the fields that say what its numbers are. */
    refs: (column: T) => readonly string[];
    /** The column at such a path; `undefined`: leave it out. */
    create: (path: string, column: T) => T | undefined;
  },
): T[] {
  const paths = new Set(columns.map(of.path));
  return columns.flatMap((column) => {
    const out = [column];
    for (const path of of.refs(column)) {
      if (paths.has(path)) continue;
      paths.add(path);
      const added = of.create(path, column);
      if (added) out.push(added);
    }
    return out;
  });
}

/**
 * The width of a column in characters: `width` in pixels, as a table has it, else what its type needs.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function sheetWidth(column: ColumnDef, width = computeDefaultColumnWidth(column)): number {
  const px = /^([\d.]+)px$/.exec(width)?.[1];
  // A number or a date that finds no room is shown as "####".
  const least = column.type === "datetime" || column.type === "relative" ? 17 : 12;
  return Math.min(60, Math.max(least, Math.round(Number(px ?? 160) / 8)));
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
  options: CellTextOptions = {},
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
  return {
    columns: fields.map(({ column }) => ({
      label: userText("meta.label", column.label, options.t),
      width: sheetWidth(column),
    })),
    row(row) {
      const record = row as Record<string, unknown>;
      return fields.map(({ column, holder, item }) => {
        const held = holder ? getCellValue(record, holder) : record;
        if (typeof held !== "object" || held === null) return null;
        const values = held as Record<string, unknown>;
        if (item === undefined) return exportCell(column, values, options);
        const list = getCellValue(values, column.path);
        return Array.isArray(list) ? itemText(column, list[item], values, options) : null;
      });
    },
  };
}
