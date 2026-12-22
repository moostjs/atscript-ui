import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { DB_WRITE_ONLY, UI_FORM_OPTIONAL_MODE } from "../shared/annotation-keys";
import { getFieldMeta } from "../shared/field-resolver";
import { isExactNumberText } from "../shared/exact-number";
import { isForeignKey } from "../value-help/extract-ref";
import { holdsFields, type FormFieldDef } from "./types";

/**
 * How a form offers an optional scalar field (`name?: T`).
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
 * `@ui.form.optionalMode` take precedence.
 */
export function setDefaultOptionalMode(mode: TOptionalMode): void {
  defaultOptionalMode = mode;
}

/** The app-wide {@link TOptionalMode}: `"business"` unless {@link setDefaultOptionalMode} set another. */
export function getDefaultOptionalMode(): TOptionalMode {
  return defaultOptionalMode;
}

/**
 * The {@link TOptionalMode} of an optional field: its own
 * `@ui.form.optionalMode` ▸ `formMode` (the form's `optional-mode`) ▸ the
 * app-wide default ▸ `"business"`. An object, array (multiselect and tags
 * included), tuple or union field is always `"technical"`.
 */
export function resolveOptionalMode(field: FormFieldDef, formMode?: TOptionalMode): TOptionalMode {
  // A field holding other fields keeps its "Add …" / remove controls.
  if (holdsFields(field)) return "technical";
  const own = getFieldMeta(field.prop, UI_FORM_OPTIONAL_MODE);
  if (own === "business" || own === "technical") return own;
  return formMode ?? defaultOptionalMode;
}

/** Field types the default text control renders: an emptied one holds `""`. */
const TEXT = new Set(["text", "textarea", "password"]);

const takesEmptyCache = new WeakMap<TAtscriptAnnotatedType, Map<unknown, boolean>>();

/**
 * Whether an empty value — `""`, `null` or `undefined` — is a valid value of
 * `prop` by its own type: `""` of text without a pattern, e-mail, minimum
 * length or `@meta.required`; `null` of a `T | null`; `undefined` of an
 * optional prop. Cached per prop.
 *
 * @internal Shared within `@atscript/ui`.
 */
export function takesEmpty(prop: TAtscriptAnnotatedType, value: "" | null | undefined): boolean {
  let byValue = takesEmptyCache.get(prop);
  if (!byValue) takesEmptyCache.set(prop, (byValue = new Map()));
  let takes = byValue.get(value);
  if (takes === undefined) {
    takes = prop.validator().validate(value, true);
    byValue.set(value, takes);
  }
  return takes;
}

/**
 * The value an input of `field` writes when the user empties it. `mode` is the
 * field's {@link resolveOptionalMode} (`"business"` when left out); `edit`
 * whether the form edits a stored record (`createFormDef(type, { mode: "edit" })`,
 * `FormDef.edit`; `false` when left out). Both matter for an optional field
 * only; `opts.kept` for a required one too.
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
 * `opts.kept` (the field sits at one of the form's `keptPaths`: write-only on
 * an edit form): `undefined`, for a required field too.
 *
 * Any other required field: `false` for a boolean, `""` for text and a string key,
 * else `null`.
 */
export function emptiedValue(
  field: FormFieldDef,
  opts?: { mode?: TOptionalMode; edit?: boolean; kept?: boolean },
): unknown {
  const prop = field.prop;
  const dt = prop.type.kind === "" ? prop.type.designType : undefined;
  // A reference (a picker, its plain-text fallback, a dropdown bound to a dictionary, a
  // foreign key with no value help) holds a key: `""` is no key.
  const key = !!field.valueHelpInfo || field.type === "ref" || isForeignKey(prop);
  // An exact number as text (`decimal`, `long`) is never `""`.
  const text = TEXT.has(field.type) && !key && !isExactNumberText(prop);
  const unset = opts?.mode === "technical" || !opts?.edit || prop.metadata.has(DB_WRITE_ONLY);
  if (opts?.kept || (prop.optional && unset)) return undefined;
  // A checkbox is unchecked, never emptied.
  if (dt === "boolean") return false;
  if (prop.optional) return text && takesEmpty(prop, "") ? "" : null;
  if (key) return dt === "string" ? "" : null;
  return text ? "" : null;
}
