import { getUiTexts, type ColumnDef, type UiT } from "@atscript/ui";
import { scalarText, type CellTextOptions } from "../cells/cell-text";

/**
 * What an export writes for a value:
 *
 * - `"cell"`: as the table shows it, `Customer 8 (8)`, `Paid`, `19.99`, a date as `2026-10-05 12:30`;
 * - `"label"`: a code as its text alone, `Customer 8`; all else as `"cell"`;
 * - `"raw"`: as it is stored, `8`, `paid`, `1999`, a `number.timestamp` in milliseconds. In an Excel
 *   file dates stay dates.
 */
export type ExportValue = "cell" | "label" | "raw";

/**
 * {@link ExportValue} for the whole file, or by the path of a column. Several for one column make a
 * column of each: `{ customerId: ["raw", "label"] }`. A column that is not named is a `"cell"`.
 */
export type ExportValues =
  | ExportValue
  | Readonly<Record<string, ExportValue | readonly ExportValue[] | undefined>>;

/**
 * The types of the columns whose values are dates.
 *
 * @internal Shared with `typedSheet`.
 */
export const DATE_TYPES: ReadonlySet<string> = new Set(["date", "datetime", "relative"]);

const KNOWN: ReadonlySet<unknown> = new Set<ExportValue>(["cell", "label", "raw"]);

/**
 * What the column at `path` is written as, once at least. What it does not know, as from settings
 * that a server has kept, is a `"cell"`.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function exportValuesOf(values: ExportValues | undefined, path: string): ExportValue[] {
  const asked = typeof values === "object" && values !== null ? values[path] : values;
  const list = [...new Set(Array.isArray(asked) ? asked : [asked])].filter((one) => KNOWN.has(one));
  return list.length > 0 ? list : ["cell"];
}

/** Of a code: "Customer Id" for the key, "Customer" for its text. */
const ID_END = /[\s_-]+id$/i;

/**
 * The columns of a file that `column` makes, each with its heading: "Customer ID" and "Customer".
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function exportParts(
  column: ColumnDef,
  values: ExportValues | undefined,
  t: UiT = getUiTexts().t,
): { value: ExportValue; label: string }[] {
  const label = column.label || column.path;
  const list = exportValuesOf(values, column.path);
  const isCode = column.valueHelpInfo !== undefined || column.valueLabel !== undefined;
  const name = isCode && list.length > 1 ? label.replace(ID_END, "") : label;
  return list.map((value) => {
    if (value === "raw") {
      if (isCode)
        return { value, label: ID_END.test(label) ? label : t("UI_EXPORT_ID", { label }) };
      if (list.length === 1) return { value, label };
      const isChoice = column.options?.some((option) => typeof option.value !== "boolean");
      return { value, label: t(isChoice ? "UI_EXPORT_CODE" : "UI_EXPORT_RAW", { label }) };
    }
    const isSecond = value === "label" && list.includes("cell");
    return { value, label: isSecond ? t("UI_EXPORT_TEXT", { label: name }) : name };
  });
}

/**
 * `column` and the options of its cells so that they write `value`, which is not `"raw"`.
 *
 * @internal Shared with `typedSheet`.
 */
export function wordsFor(
  column: ColumnDef,
  opts: CellTextOptions,
  value: ExportValue,
): [ColumnDef, CellTextOptions] {
  if (value !== "label") return [column, opts];
  const { valueLabel } = column;
  const { valueText } = opts;
  return [
    valueLabel ? { ...column, valueLabel: { ...valueLabel, arrangement: "text" } } : column,
    {
      ...opts,
      valueText:
        valueText &&
        ((of, code) => {
          const found = valueText(of, code);
          return found && { ...found, arrangement: "text" };
        }),
    },
  ];
}

/**
 * A list or an object as text, with the values as they are stored.
 *
 * @internal Shared with `typedSheet`.
 */
export const storedText = (value: object): string =>
  Array.isArray(value) ? value.map(scalarText).join(", ") : scalarText(value);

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
