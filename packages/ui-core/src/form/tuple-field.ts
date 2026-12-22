import type { FormFieldDef, FormTupleFieldDef } from "@atscript/ui";
import { getFieldMeta, META_LABEL } from "@atscript/ui";
import { computed, watch, type ComputedRef, type Unit } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked } from "./field-access";

export interface UseAsTupleReturn {
  itemFields: FormFieldDef[];
  positionLabeled: boolean[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  clear: () => void;
  fillMissing: () => void;
}

/** A tuple field's state; started, a required one has its missing positions filled. */
export interface TupleField extends UseAsTupleReturn, Unit {}

/**
 * The tuple `field` whose items are at `scope`. Fixed-length, position-typed; started, it
 * fills missing positions unless optional. A locked tuple — disabled or read-only, its own or a
 * parent's (as an array) — is neither filled nor cleared: `clear` / `fillMissing` do nothing;
 * a required one is filled when its lock lifts.
 */
export function createTupleField(
  form: FormHandle,
  scope: FieldScope,
  field: FormTupleFieldDef,
): TupleField {
  const { path: pathPrefix } = scope;
  const { getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const isOptional = field.prop.optional ?? false;

  // Tuple positions are fixed — build itemFields and labeled flags in one pass.
  // When the position carries `@meta.label`, AsField picks it up and renders
  // it as the bold label (no `#N` suffix). When it does NOT, we fall back to
  // the type name (`number` → capitalized by `formatIndexedLabelParts` to
  // `Number`) as the `name` so AsField still has a base label to render
  // alongside the muted `#N` suffix passed via `:array-index`.
  const itemFields: FormFieldDef[] = [];
  const positionLabeled: boolean[] = [];
  for (let i = 0; i < field.itemFields.length; i++) {
    const itemField = field.itemFields[i];
    const labeled = getFieldMeta(itemField.prop, META_LABEL) !== undefined;
    const fallbackName = labeled ? "" : itemField.type;
    itemFields.push({ ...itemField, path: String(i), name: fallbackName });
    positionLabeled.push(labeled);
  }

  const isEmpty = computed(() => {
    const v = getByPath(pathPrefix.value);
    return !Array.isArray(v) || v.length === 0;
  });

  function fillMissing() {
    if (locked.value) return;
    if (!Array.isArray(getByPath(pathPrefix.value))) setByPath(pathPrefix.value, []);
    // Read back: only a write through the form's data is seen by what read the new array.
    const tail = getByPath(pathPrefix.value) as unknown[];
    if (tail.length >= itemFields.length) return;
    for (let i = tail.length; i < itemFields.length; i++) {
      tail.push(emptyValueOf(field.itemFields[i].prop));
    }
    form.change("array-add", pathPrefix.value, tail);
  }

  function clear() {
    if (!isOptional || locked.value) return;
    setByPath(pathPrefix.value, undefined);
    form.change("array-remove", pathPrefix.value, undefined);
  }

  function start() {
    if (isOptional) return () => {};
    fillMissing();
    return watch(locked, () => fillMissing());
  }

  return {
    itemFields,
    positionLabeled,
    isOptional,
    isEmpty,
    clear,
    fillMissing,
    start,
  };
}
