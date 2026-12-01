import { emptiedValue, resolveOptionalMode, type TOptionalMode } from "./optional-mode";
import {
  deleteByPath,
  detectUnionVariant,
  getByPath,
  isPlainObject,
  setByPath,
} from "./path-utils";
import {
  isArrayField,
  isObjectField,
  isTupleField,
  isUnionField,
  type FormDef,
  type FormFieldDef,
} from "./types";

/**
 * Normalizes, in place, a `""` that loaded form data holds on an optional
 * scalar field whose type refuses `""` — an e-mail, a pattern, a number, a
 * date, a selection, a key: it becomes the field's emptied value
 * ({@link emptiedValue}) — `null` on a business edit form, unset (the key
 * removed) on a create form or in the technical mode. Otherwise a value the
 * user never touched fails validation and blocks every save. A plain text
 * field that accepts `""` keeps it; a union field is left as it is. At any
 * depth: nested objects, array rows, tuples and union variants.
 *
 * `value` is the unwrapped domain data of `def`'s type; `mode` the form's
 * optional mode (`<AsForm optional-mode>`), `edit` whether it edits a stored
 * record (`FormDef.edit`). `<AsForm>` runs it whenever its data arrives,
 * before change tracking takes its baseline. Since 0.1.205.
 */
export function normalizeLoadedEmpty(
  def: FormDef,
  value: unknown,
  opts: { mode?: TOptionalMode; edit?: boolean } = {},
): void {
  if (!isPlainObject(value)) return;
  const data = { value };
  for (const field of def.fields) {
    if (!field.path || field.phantom || field.derived) continue;
    const v = getByPath(data, field.path);
    if (v === "") {
      if (!isUnionField(field)) emptyRefused(field, data, opts);
    } else {
      walkField(field, v, opts);
    }
  }
}

function walkField(
  field: FormFieldDef,
  value: unknown,
  opts: { mode?: TOptionalMode; edit?: boolean },
): void {
  if (value === null || typeof value !== "object") return;
  if (isObjectField(field)) normalizeLoadedEmpty(field.objectDef, value, opts);
  else if (isArrayField(field)) {
    if (Array.isArray(value)) for (const item of value) walkField(field.itemField, item, opts);
  } else if (isTupleField(field)) {
    if (Array.isArray(value)) field.itemFields.forEach((f, i) => walkField(f, value[i], opts));
  } else if (isUnionField(field)) {
    const v = field.unionVariants[detectUnionVariant(value, field.unionVariants)];
    if (v?.def) normalizeLoadedEmpty(v.def, value, opts);
    else if (v?.itemField) walkField(v.itemField, value, opts);
  }
}

/** `field`'s `""` → its emptied value, unless the field is required or its type takes `""`. */
function emptyRefused(
  field: FormFieldDef,
  data: Record<string, unknown>,
  opts: { mode?: TOptionalMode; edit?: boolean },
): void {
  if (!field.prop.optional) return;
  // A type that takes `""` empties to `""` on a business edit form.
  if (emptiedValue(field, { edit: true }) === "") return;
  const emptied = emptiedValue(field, {
    mode: resolveOptionalMode(field, opts.mode),
    edit: opts.edit,
  });
  if (emptied === undefined) deleteByPath(data, field.path);
  else setByPath(data, field.path, emptied);
}
