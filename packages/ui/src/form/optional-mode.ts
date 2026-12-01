import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { UI_FORM_OPTIONAL_MODE } from "../shared/annotation-keys";
import { getFieldMeta } from "../shared/field-resolver";
import { isExactNumberText } from "../shared/exact-number";
import { isForeignKey } from "../value-help/extract-ref";
import {
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  type FormFieldDef,
} from "./types";

/**
 * How a form offers an optional scalar field (`name?: T`). Since 0.1.205.
 *
 * - `"business"` (default): a plain input, as for a required field — no unset
 *   "×", no "Not set" placeholder, no click-to-edit. Left untouched the field
 *   stays unset (a create leaves it out); emptied on an edit form it holds its
 *   empty value ({@link emptiedValue}).
 * - `"technical"`: the tri-state — "Not set" until the user switches the field
 *   on, an unset "×" while it holds a value.
 *
 * Optional objects, arrays, tuples and unions always keep their "Add …" /
 * remove controls (`"technical"`).
 */
export type TOptionalMode = "business" | "technical";

let defaultOptionalMode: TOptionalMode = "business";

/**
 * Set the app-wide {@link TOptionalMode} — call it once at startup, next to
 * `createDefaultTypes()`. A form's `optional-mode` prop and a field's
 * `@ui.form.optionalMode` take precedence. Since 0.1.205.
 */
export function setDefaultOptionalMode(mode: TOptionalMode): void {
  defaultOptionalMode = mode;
}

/** The app-wide {@link TOptionalMode}: `"business"` unless {@link setDefaultOptionalMode} set another. Since 0.1.205. */
export function getDefaultOptionalMode(): TOptionalMode {
  return defaultOptionalMode;
}

/**
 * The {@link TOptionalMode} of an optional field: its own
 * `@ui.form.optionalMode` ▸ `formMode` (the form's `optional-mode`) ▸ the
 * app-wide default ▸ `"business"`. An object, array (multiselect and tags
 * included), tuple or union field is always `"technical"`. Since 0.1.205.
 */
export function resolveOptionalMode(field: FormFieldDef, formMode?: TOptionalMode): TOptionalMode {
  // A field holding other fields keeps its "Add …" / remove controls.
  if (isObjectField(field) || isArrayField(field) || isTupleField(field) || isUnionField(field)) {
    return "technical";
  }
  const own = getFieldMeta(field.prop, UI_FORM_OPTIONAL_MODE);
  if (own === "business" || own === "technical") return own;
  return formMode ?? defaultOptionalMode;
}

/** Field types the default text control renders: an emptied one holds `""`. */
const TEXT = new Set(["text", "textarea", "password"]);

const takesEmptyTextCache = new WeakMap<TAtscriptAnnotatedType, boolean>();

/** Whether `""` is a valid value of `prop` (no pattern, e-mail, minimum length, `@meta.required`). */
function takesEmptyText(prop: TAtscriptAnnotatedType): boolean {
  let takes = takesEmptyTextCache.get(prop);
  if (takes === undefined) {
    takes = prop.validator().validate("", true);
    takesEmptyTextCache.set(prop, takes);
  }
  return takes;
}

/**
 * The value an input of `field` writes when the user empties it. `mode` is the
 * field's {@link resolveOptionalMode} (`"business"` when left out); `edit`
 * whether the form edits a stored record (`createFormDef(type, { mode: "edit" })`,
 * `FormDef.edit`; `false` when left out). Both matter for an optional field
 * only. Since 0.1.205.
 *
 * An optional field:
 * - `"technical"`, or a create form: `undefined` — the field is unset again and
 *   a create leaves it out, so column defaults apply;
 * - `"business"` on an edit form: its empty value, so a whole-record update
 *   clears it too — `false` for a boolean, `""` for text whose type accepts
 *   `""`, else `null` (a number, a date, a selection, a reference or foreign
 *   key, and text whose type rejects `""`: a pattern, an e-mail, a minimum
 *   length, `@meta.required`);
 * - a set-only field (`@db.writeOnly`): always `undefined` — an empty input
 *   keeps the stored secret.
 *
 * A required field: `""` for text and a string key, else `null`.
 */
export function emptiedValue(
  field: FormFieldDef,
  opts?: { mode?: TOptionalMode; edit?: boolean },
): unknown {
  const prop = field.prop;
  const dt = prop.type.kind === "" ? prop.type.designType : undefined;
  // A reference (a picker, its plain-text fallback, a dropdown bound to a dictionary, a
  // foreign key with no value help) holds a key: `""` is no key.
  const key = !!field.valueHelpInfo || field.type === "ref" || isForeignKey(prop);
  // An exact number as text (`decimal`, `long`) is never `""`.
  const text = TEXT.has(field.type) && !key && !isExactNumberText(prop);
  if (prop.optional) {
    if (opts?.mode === "technical" || !opts?.edit || prop.metadata.has("db.writeOnly")) {
      return undefined;
    }
    if (dt === "boolean") return false;
    return text && takesEmptyText(prop) ? "" : null;
  }
  if (key) return dt === "string" ? "" : null;
  return text ? "" : null;
}
