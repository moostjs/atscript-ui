import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { UI_FORM_FN_OPTIONS, UI_FORM_OPTIONS } from "../shared/annotation-keys";
import { hasFieldMeta } from "../shared/field-resolver";
import { codeOf } from "../shared/value-label";
import { extractFieldLiteralOptions } from "./extract-literals";
import { takesOp } from "./field-search";
import type { ColumnDef } from "../table/types";
import { valueHelpKey } from "./extract-ref";
import type { ResolvedValueHelp } from "./resolve";
import type { TFormEntryOptions, ValueHelpInfo } from "./types";

type Row = Record<string, unknown>;

/**
 * Values a dropdown lists from a dictionary (`@ui.form.type 'select'` /
 * `@ui.type 'select'` on a bound field). A read asks for one
 * more: when it comes back the list is too long for a dropdown, and the field
 * keeps its search picker.
 */
export const VALUE_HELP_OPTIONS_CAP = 200;

/**
 * A dictionary row's text as a picker shows it: its label
 * field's (`ResolvedValueHelp.labelField`) and its description, each a
 * non-empty text or `undefined`. The one reader of a row's text — the
 * reference field's list, the dropdown options and the texts of codes.
 */
export function valueHelpRowText(
  resolved: { labelField: string; descrField?: string },
  row: Row,
): { label?: string; descr?: string } {
  return {
    label: codeOf(row[resolved.labelField]),
    descr: resolved.descrField ? codeOf(row[resolved.descrField]) : undefined,
  };
}

/**
 * Dictionary rows as dropdown options: the committed
 * `targetField` value as the option's value, the row's text
 * (`valueHelpRowText`; the key when it has none) and the description after a
 * dash.
 */
export function valueHelpOptions(
  rows: Row[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): Exclude<TFormEntryOptions, string>[] {
  return rows.map((row) => {
    const value = row[info.targetField] as string | number | boolean;
    const { label, descr } = valueHelpRowText(resolved, row);
    const text = label ?? String(value);
    return { key: String(value), label: descr ? `${text} — ${descr}` : text, value };
  });
}

/**
 * The options of a dropdown that lists its dictionary (`listsDictionary`)
 * from a read of `VALUE_HELP_OPTIONS_CAP + 1` rows in the
 * binding's scope (`ValueHelpSource.search`, in a form with the host values):
 * the rows as options (`valueHelpOptions`), or `undefined` when there are more
 * than the cap — the field then keeps its search picker.
 */
export function valueHelpDropdown(
  rows: Row[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): Exclude<TFormEntryOptions, string>[] | undefined {
  return rows.length > VALUE_HELP_OPTIONS_CAP ? undefined : valueHelpOptions(rows, resolved, info);
}

/**
 * Whether a form field or a column lists its dictionary's values as its
 * options: bound to a dictionary (`valueHelpInfo`), typed
 * `select` or `radio`, and with no options of its own — a form field none
 * declared on its `prop` (`@ui.form.options`, `@ui.form.fn.options`, a
 * literal union), a column none in `options`.
 */
export function listsDictionary(holder: {
  valueHelpInfo?: ValueHelpInfo;
  type: string;
  prop?: TAtscriptAnnotatedType;
  options?: readonly unknown[];
}): boolean {
  if (!holder.valueHelpInfo || (holder.type !== "select" && holder.type !== "radio")) return false;
  const prop = holder.prop;
  if (!prop) return !holder.options?.length;
  return (
    !hasFieldMeta(prop, UI_FORM_OPTIONS) &&
    !hasFieldMeta(prop, UI_FORM_FN_OPTIONS) &&
    extractFieldLiteralOptions(prop) === undefined
  );
}

/**
 * Whether a day on the column is a range of what it stores (`$gte` and `$lt`), so that no single
 * value says it: a timestamp, an ISO instant, and a plain number or text shown as a date. Not a
 * `string.day` / `string.date`, which stores the day itself.
 */
function storesMoments({ type, valueKind }: Partial<Pick<ColumnDef, "type" | "valueKind">>) {
  switch (valueKind) {
    case "isoDate":
      return true;
    case "timestamp":
      return type !== "number";
    case "string":
    case "number":
    case "integer":
      return type === "date" || type === "datetime";
    default:
      return false;
  }
}

/** The picker a column's value filter offers — see {@link valuePickerMode}. */
export type ValuePickerMode = "dictionary" | "options" | "distinct";

/**
 * The picker a column's value filter offers — the one rule of
 * the inline filter field, the filter dialog and a custom filter:
 * `"dictionary"` (a `@ui.valueHelp` binding or a foreign key, unless its
 * {@link valueHelpKey} is in `declined` — the server answered 4xx), else
 * `"options"` (a literal union, a boolean's Yes / No, a dictionary's values
 * loaded as options), else `"distinct"` (`@ui.valueHelp.distinct`);
 * `undefined` — no picker: the column takes typed conditions. Only a column
 * the server filters by value with `$eq` (what a pick sends; several picks are
 * an `$or` of them) has one: an existence-only (JSON-stored) column takes the
 * empty / not-empty conditions instead, and so does one of amounts in the
 * smallest unit (`minor`) without the digits to read them with (`minorDigits`).
 * A column of moments (a timestamp, an ISO instant) needs `$gte` and `$lt` as
 * well: a day picked there is a range.
 */
export function valuePickerMode(
  column: Pick<ColumnDef, "filterable" | "filterOps" | "valueHelpInfo" | "options" | "distinct"> &
    Partial<Pick<ColumnDef, "minor" | "minorDigits" | "type" | "valueKind">>,
  declined?: ReadonlySet<string>,
): ValuePickerMode | undefined {
  const needed = storesMoments(column) ? ["$eq", "$gte", "$lt"] : ["$eq"];
  if (!column.filterable || !needed.every((op) => takesOp(column.filterOps, op))) return;
  // Amounts whose currency, and so their digits, may differ from row to row.
  if (column.minor && column.minorDigits === undefined) return;
  const info = column.valueHelpInfo;
  if (info && !declined?.has(valueHelpKey(info))) return "dictionary";
  if (column.options?.length) return "options";
  if (column.distinct) return "distinct";
}
