import { fieldColumn, type TableDef } from "@atscript/ui";
import { formatCellText, getCellValue, itemText, type CellTextOptions } from "./cell-text";

/**
 * The text of the field at `path` of `row`, as a table of `type` shows it ({@link formatCellText}),
 * for a place without a table: a mail, a list of changes, a PDF. `type` is the compiled type of the
 * row; no `/meta` and no browser is needed. `""` for a value that is missing.
 *
 * The path leads into objects and, by an index, into lists: `"lines.0.amount"`. The currency, the
 * unit and the text of `@ui.valueLabel` come from the fields next to it, so `row` needs those too.
 *
 * On a server pass `locale`, `timeZone` and `t` each time: `t` words `Yes` / `No` and the labels of
 * the type (`@ui.literalLabel`), a label by its own text.
 *
 * @throws when the type has no field at `path`.
 *
 * @example
 * ```ts
 * formatFieldValue(Invoice, "amount", row, { locale: "nl-NL" }); // "€ 1.234,56"
 * ```
 */
export function formatFieldValue(
  type: TableDef["type"],
  path: string,
  row: object,
  options: CellTextOptions = {},
): string {
  const field = fieldColumn(type, path, options.t);
  if (!field) {
    throw new Error(
      `[atscript-ui] formatFieldValue: ${type.id ? `the type "${type.id}"` : "the type"} has no field "${path}".`,
    );
  }
  const { column, holder, item } = field;
  const record = row as Record<string, unknown>;
  const held = holder ? getCellValue(record, holder) : record;
  if (typeof held !== "object" || held === null) return "";
  const values = held as Record<string, unknown>;
  if (item === undefined) return formatCellText(column, values, options);
  const list = getCellValue(values, column.path);
  return Array.isArray(list) ? itemText(column, list[item], values, options) : "";
}
