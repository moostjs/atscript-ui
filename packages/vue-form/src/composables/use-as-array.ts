import type {
  FormArrayFieldDef,
  FormFieldDef,
  FormUnionFieldDef,
  FormUnionVariant,
} from "@atscript/ui";
import { getFieldMeta, isUnionField, markUnionVariant } from "@atscript/ui";
import { computed, inject, reactive, watch, type ComputedRef } from "vue";
import { CHANGE_HANDLER_KEY } from "./internal-keys";
import { useFormContext, useInheritedLock } from "./use-form-context";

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

/**
 * Composable for managing array field state.
 *
 * Manages stable keys, add/remove with constraints, and item field resolution.
 * Union item types are handled transparently — AsUnion manages variant state locally.
 * Used by the default `AsArray` component and available for custom array components.
 *
 * A locked array — disabled or read-only, its own or a parent's (the state
 * `<AsField>` hands to the fields inside it) — has `canAdd` / `canRemove`
 * `false`, and `addItem` / `removeItem` / `clear` do nothing. `locked`
 * overrides that state.
 */
export function useAsArray(
  field: FormArrayFieldDef,
  locked?: ComputedRef<boolean>,
): UseAsArrayReturn {
  const { pathPrefix, getByPath, setByPath, emptyValueOf } = useFormContext("useAsArray");
  const handleChange = inject(CHANGE_HANDLER_KEY, () => {});
  const disabled = locked ?? useInheritedLock();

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
  watch(
    () => arrayValue.value.length,
    () => syncKeys(),
  );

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
    let arr = getByPath(pathPrefix.value);
    if (!Array.isArray(arr)) {
      arr = [];
      setByPath(pathPrefix.value, arr);
    }
    return arr as unknown[];
  }

  function addItem(variantIndex = 0) {
    if (!canAdd.value) return;
    const itemType = isUnion ? unionVariants[variantIndex]?.type : field.itemType;
    if (!itemType) return;
    const item = emptyValueOf(itemType, isUnion);
    // the variant added, which its new value may not show (`markUnionVariant`)
    if (isUnion) markUnionVariant(item, variantIndex);
    ensureArray().push(item);
    itemKeys.push(generateKey());
    handleChange("array-add", pathPrefix.value, arrayValue.value);
  }

  function removeItem(index: number) {
    if (!canRemove.value) return;
    ensureArray().splice(index, 1);
    itemKeys.splice(index, 1);
    // Cached `path` values shift with the array — invalidate from `index` up.
    for (const key of itemFieldCache.keys()) {
      if (key >= index) itemFieldCache.delete(key);
    }
    handleChange("array-remove", pathPrefix.value, arrayValue.value);
  }

  function clear() {
    if (disabled.value) return;
    if (isOptional) {
      setByPath(pathPrefix.value, undefined);
    } else {
      const arr = getByPath(pathPrefix.value);
      if (Array.isArray(arr)) arr.length = 0;
    }
    itemFieldCache.clear();
    handleChange("array-remove", pathPrefix.value, arrayValue.value);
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
  };
}
