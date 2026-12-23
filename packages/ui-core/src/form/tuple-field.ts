import type { FormFieldDef, FormTupleFieldDef } from "@atscript/ui";
import { getFieldMeta, joinPath, META_LABEL } from "@atscript/ui";
import {
  computed,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Unit,
} from "../reactivity";
import { createList } from "../units";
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

const isLabeled = (item: FormFieldDef) => getFieldMeta(item.prop, META_LABEL) !== undefined;

// A position with `@meta.label` shows it as its bold label (no `#N` suffix). For one without, the
// type name (`number`, capitalized to `Number` by `formatIndexedLabelParts`) is its `name`, so
// AsField has a base label to show beside the muted `#N` suffix passed via `:array-index`.
const positionField = (item: FormFieldDef, i: number): FormFieldDef =>
  Object.assign({}, item, { path: String(i), name: isLabeled(item) ? "" : item.type });

/** A tuple field's state; started, it follows its field, and a required one has its missing positions filled. */
export interface TupleField extends UseAsTupleReturn, Unit {}

/**
 * The tuple `source` whose items are at `scope`. Fixed-length, position-typed; started, it
 * fills missing positions unless optional. A locked tuple — disabled or read-only, its own or a
 * parent's (as an array) — is neither filled nor cleared: `clear` / `fillMissing` do nothing;
 * a required one is filled when its lock lifts.
 */
export function createTupleField(
  form: FormHandle,
  scope: FieldScope,
  source: MaybeRefOrGetter<FormTupleFieldDef>,
): TupleField {
  const { path: pathPrefix } = scope;
  const { getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const itemsOf = () => toValue(source).itemFields;
  const isOptional = toValue(source).prop.optional ?? false;

  const positions = createList(() => itemsOf().map(positionField));
  const { items: itemFields } = positions;
  const positionLabeled = itemsOf().map(isLabeled);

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
      tail.push(emptyValueOf(itemsOf()[i]!.prop, joinPath(pathPrefix.value, `${i}`)));
    }
    form.change("array-add", pathPrefix.value, tail);
  }

  function clear() {
    if (!isOptional || locked.value) return;
    setByPath(pathPrefix.value, undefined);
    form.change("array-remove", pathPrefix.value, undefined);
  }

  function start() {
    const unfollow = positions.start();
    if (isOptional) return unfollow;
    fillMissing();
    const stop = watch(locked, () => fillMissing());
    return () => {
      unfollow();
      stop();
    };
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
