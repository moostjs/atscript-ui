import type {
  FormArrayFieldDef,
  FormFieldDef,
  FormUnionFieldDef,
  FormUnionVariant,
} from "@atscript/ui";
import { getFieldMeta, isUnionField, markUnionVariant } from "@atscript/ui";
import { computed, reactive, watch, type ComputedRef, type Unit } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked } from "./field-access";

export interface UseAsArrayReturn {
  arrayValue: ComputedRef<unknown[]>;
  itemKeys: string[];
  isUnion: boolean;
  unionVariants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  getItemField: (index: number, name?: string) => FormFieldDef;
  addItem: (variantIndex?: number) => void;
  removeItem: (index: number) => void;
  clear: () => void;
  canAdd: ComputedRef<boolean>;
  canRemove: ComputedRef<boolean>;
}

/** An array field's state; while started, its keys follow the rows. */
export interface ArrayField extends UseAsArrayReturn, Unit {}

/**
 * The array `field` whose items are at `scope`.
 *
 * Manages stable keys, add/remove with constraints, and item field resolution.
 * Union item types are handled transparently — a union field manages its variant itself.
 *
 * A locked array — disabled or read-only, its own or a parent's (`scope.lock`) —
 * has `canAdd` / `canRemove` `false`, and `addItem` / `removeItem` / `clear`
 * do nothing. `locked` overrides that state.
 */
export function createArrayField(
  form: FormHandle,
  scope: FieldScope,
  field: FormArrayFieldDef,
  locked?: ComputedRef<boolean>,
): ArrayField {
  const { path: pathPrefix } = scope;
  const { getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const disabled = locked ?? isLocked(scope);

  const arrayValue = computed<unknown[]>(() => {
    const v = getByPath(pathPrefix.value);
    return Array.isArray(v) ? v : [];
  });

  const isOptional = field.prop.optional ?? false;
  const isEmpty = computed(() => arrayValue.value.length === 0);

  let keyCounter = 0;
  const itemKeys: string[] = reactive([]);

  function generateKey(): string {
    return `as-item-${keyCounter++}`;
  }

  function syncKeys() {
    const newLen = arrayValue.value.length;
    while (itemKeys.length < newLen) itemKeys.push(generateKey());
    if (itemKeys.length > newLen) {
      for (const key of itemFieldCache.keys()) {
        if (key >= newLen) itemFieldCache.delete(key);
      }
      itemKeys.length = newLen;
    }
  }

  syncKeys();
  function start() {
    // The rows may have changed since the creation or the last stop.
    syncKeys();
    // Against the keys, not the length alone: a row removed (its key too) and one the app adds in
    // the same tick leave the length as it was. Not `sync`: until the render, an array inside a
    // row that moved up reads at its old path, where another row's array is.
    return watch(
      () => arrayValue.value.length - itemKeys.length,
      () => syncKeys(),
    );
  }

  const isUnion = isUnionField(field.itemField);
  const unionVariants: FormUnionVariant[] = isUnion
    ? (field.itemField as FormUnionFieldDef).unionVariants
    : [];

  // `name` doubles as AsField label fallback so primitive items read
  // `<singular> #N` via AsCollapsible's formatIndexedLabelParts without
  // a separate decorator.
  const itemFieldCache = new Map<number, FormFieldDef>();

  function getItemField(index: number, name = ""): FormFieldDef {
    const cached = itemFieldCache.get(index);
    if (cached && cached.name === name) return cached;
    const fresh = { ...field.itemField, path: String(index), name };
    itemFieldCache.set(index, fresh);
    return fresh;
  }

  const minLength =
    (getFieldMeta(field.prop, "expect.minLength") as { length: number } | undefined)?.length ?? 0;
  const maxLength =
    (getFieldMeta(field.prop, "expect.maxLength") as { length: number } | undefined)?.length ??
    Infinity;
  const canAdd = computed(() => !disabled.value && arrayValue.value.length < maxLength);
  const canRemove = computed(() => !disabled.value && arrayValue.value.length > minLength);

  function ensureArray(): unknown[] {
    if (!Array.isArray(getByPath(pathPrefix.value))) setByPath(pathPrefix.value, []);
    // Read back: only a write through the form's data is seen by what read the new array.
    return getByPath(pathPrefix.value) as unknown[];
  }

  function addItem(variantIndex = 0) {
    if (!canAdd.value) return;
    const itemType = isUnion ? unionVariants[variantIndex]?.type : field.itemType;
    if (!itemType) return;
    const item = emptyValueOf(itemType, isUnion);
    // the variant added, which its new value may not show (`markUnionVariant`)
    if (isUnion) markUnionVariant(item, variantIndex);
    const rows = ensureArray();
    itemKeys.push(generateKey());
    rows.push(item);
    form.change("array-add", pathPrefix.value, arrayValue.value);
  }

  function removeItem(index: number) {
    if (!canRemove.value) return;
    itemKeys.splice(index, 1);
    // Cached `path` values shift with the array — invalidate from `index` up.
    for (const key of itemFieldCache.keys()) {
      if (key >= index) itemFieldCache.delete(key);
    }
    ensureArray().splice(index, 1);
    form.change("array-remove", pathPrefix.value, arrayValue.value);
  }

  function clear() {
    if (disabled.value) return;
    itemKeys.length = 0;
    if (isOptional) {
      setByPath(pathPrefix.value, undefined);
    } else {
      const arr = getByPath(pathPrefix.value);
      if (Array.isArray(arr)) arr.length = 0;
    }
    itemFieldCache.clear();
    form.change("array-remove", pathPrefix.value, arrayValue.value);
  }

  return {
    arrayValue,
    itemKeys,
    isUnion,
    unionVariants,
    isOptional,
    isEmpty,
    getItemField,
    addItem,
    removeItem,
    clear,
    canAdd,
    canRemove,
    start,
  };
}
