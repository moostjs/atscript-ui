import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { UI_FORM_FN_OPTIONS, UI_FORM_OPTIONS } from "../shared/annotation-keys";
import { hasFieldMeta } from "../shared/field-resolver";
import { codeOf } from "../shared/value-label";
import { extractFieldLiteralOptions } from "./extract-literals";
import type { ResolvedValueHelp } from "./resolve";
import type { TFormEntryOptions, ValueHelpInfo } from "./types";

type Row = Record<string, unknown>;

/**
 * Values a dropdown lists from a dictionary (`@ui.form.type 'select'` /
 * `@ui.type 'select'` on a bound field, since 0.1.190). A read asks for one
 * more: when it comes back the list is too long for a dropdown, and the field
 * keeps its search picker.
 */
export const VALUE_HELP_OPTIONS_CAP = 200;

/**
 * A dictionary row's text as a picker shows it (since 0.1.207): its label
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
 * Dictionary rows as dropdown options (since 0.1.190): the committed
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
 * The options of a dropdown that lists its dictionary (`listsDictionary`;
 * since 0.1.207) from a read of `VALUE_HELP_OPTIONS_CAP + 1` rows in the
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
 * options (since 0.1.207): bound to a dictionary (`valueHelpInfo`), typed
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
