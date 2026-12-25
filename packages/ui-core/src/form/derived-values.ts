import {
  childFields,
  deepEqual,
  detectUnionVariant,
  getByPath,
  hasFieldMeta,
  isArrayField,
  isFieldReadonly,
  isObjectField,
  isTupleField,
  isUnionField,
  joinPath,
  logValueError,
  resolveFieldProp,
  setByPath,
  withoutNaN,
  META_DEFAULT,
  META_READONLY,
  UI_FORM_FN_VALUE,
  type FormDef,
  type FormFieldDef,
} from "@atscript/ui";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { buildFieldEntry, type TBuildFieldEntryOpts, type TFnScope } from "@atscript/ui-fns";
import type { FormHandle } from "./context";

/** Whether the form writes `field`'s value itself while it is read-only (`@ui.form.fn.value`). */
export const isComputedField = (field: FormFieldDef): boolean =>
  !field.allStatic && !field.phantom && hasFieldMeta(field.prop, UI_FORM_FN_VALUE);

/** The value `field` writes, read in `scope` (with its `entry`). */
export const computedValueOf = (field: FormFieldDef, scope: TFnScope): unknown =>
  resolveFieldProp(field.prop, UI_FORM_FN_VALUE, META_DEFAULT, scope);

/**
 * What to do with what the functions throw while defaults are made, for the value at `at`:
 * `onError` gets it, else the console. Not that of a read-only field: the field computes its value
 * itself once it is on the page, with all there is to read, and tells what it throws there.
 */
export const defaultErrors =
  (onError: FormHandle["onError"] = logValueError, at = "") =>
  (error: unknown, path: string, prop: TAtscriptAnnotatedType): void => {
    if (!hasFieldMeta(prop, META_READONLY)) onError(error, joinPath(at, path));
  };

const withComputed = new WeakMap<FormDef, boolean>();

/** Whether a field of `def`, at any depth, may compute its value. */
export function hasComputedFields(def: FormDef): boolean {
  let has = withComputed.get(def);
  if (has === undefined) {
    // The fields of a recursive type are a circle.
    const seen = new Set<FormFieldDef>([def.rootField]);
    for (const field of seen) for (const child of childFields(field)) seen.add(child);
    has = [...seen].some(isComputedField);
    withComputed.set(def, has);
  }
  return has;
}

/** One round settles fields that read those above them; the others need one per step of a chain. */
const MAX_ROUNDS = 20;

/**
 * Writes into `data`, a copy of a form's container `{ value }`, what its computed fields will
 * write into the form's own once they start: those of rows, tuples, set optional objects and the
 * variants held, each while it is read-only. `source` is the container copied: only its values
 * say which variant the form has chosen.
 */
export function writeComputedValues(
  def: FormDef,
  data: Record<string, unknown>,
  source: Record<string, unknown>,
  scope: Pick<TFnScope, "context" | "t">,
  modelT: TBuildFieldEntryOpts["modelT"],
): void {
  let changed = true;
  for (let round = 0; changed && round < MAX_ROUNDS; round++) {
    changed = false;
    visit(def.rootField, "", []);
  }

  // `unset`: the objects around it without a value, whose fields show all the same.
  function visit(field: FormFieldDef, path: string, unset: FormFieldDef[]): void {
    if (isComputedField(field)) write(field, path);
    const value = getByPath(data, path);
    if (isObjectField(field)) {
      if (value === undefined || value === null) {
        if (field.prop.optional || unset.includes(field)) return;
        unset = [...unset, field];
      }
      for (const child of field.objectDef.fields) visit(child, joinPath(path, child.path), unset);
    } else if (isArrayField(field)) {
      if (!Array.isArray(value)) return;
      for (let i = 0; i < value.length; i++) visit(field.itemField, joinPath(path, `${i}`), []);
    } else if (isTupleField(field)) {
      if (!Array.isArray(value)) return;
      field.itemFields.forEach((item, i) => visit(item, joinPath(path, `${i}`), []));
    } else if (isUnionField(field)) {
      if (value === undefined || value === null) return;
      const held = getByPath(source, path) ?? value;
      const variant = field.unionVariants[detectUnionVariant(held, field.unionVariants)];
      for (const child of variant?.def?.fields ?? []) visit(child, joinPath(path, child.path), []);
      if (variant?.itemField) visit(variant.itemField, path, []);
    }
  }

  function write(field: FormFieldDef, path: string): void {
    const before = getByPath(data, path);
    const base: TFnScope = {
      ...scope,
      v: before,
      data: data.value as Record<string, unknown>,
      entry: undefined,
    };
    let value: unknown;
    try {
      if (!isFieldReadonly(field, base)) return;
      value = computedValueOf(
        field,
        buildFieldEntry(field, base, path, { readonly: true, modelT }),
      );
    } catch {
      // It reads a value that a later field computes, or the app does not render it. Where it is
      // rendered, it throws there.
      return;
    }
    if (value === undefined) return;
    value = withoutNaN(value);
    if (deepEqual(before, value)) return;
    setByPath(data, path, value);
    changed = true;
  }
}
