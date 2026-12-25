import type {
  FormArrayFieldDef,
  FormFieldDef,
  FormUnionFieldDef,
  FormUnionVariant,
} from "@atscript/ui";
import {
  fieldText,
  getFieldMeta,
  isUnionField,
  joinPath,
  markUnionVariant,
  UI_ARRAY_ADD_LABEL,
  UI_ARRAY_REMOVE_LABEL,
} from "@atscript/ui";
import {
  computed,
  reactive,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Unit,
} from "../reactivity";
import { createList } from "../units";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked, LEFT_ROW, moveRows } from "./field-access";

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
  /** `@ui.array.add.label`, in the language of the app: the text of your add button. */
  addLabel: ComputedRef<string | undefined>;
  /** `@ui.array.remove.label`, in the language of the app: the name of an item's remove button. */
  removeLabel: ComputedRef<string | undefined>;
}

/** An array field's state; while started, its keys follow the rows, and its variants the field. */
export interface ArrayField extends UseAsArrayReturn, Unit {
  /**
   * The field of the row with `key` (one of `itemKeys`), the same object while the row lives. Its
   * `path` is a getter: where the row is now, and nowhere ({@link LEFT_ROW}) once it left. So
   * a field created for it reads its own row at any moment, also before the rows render again.
   */
  rowField: (key: string, name?: string) => FormFieldDef;
  start: (options?: ArrayFieldStart) => () => void;
}

export interface ArrayFieldStart {
  /**
   * `true`: the keys follow rows the app adds or removes itself at once, not with the next flush.
   * For rows rendered by {@link ArrayField.rowField}.
   */
  sync?: boolean;
}

/**
 * The array `source` whose items are at `scope`.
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
  source: MaybeRefOrGetter<FormArrayFieldDef>,
  locked?: ComputedRef<boolean>,
): ArrayField {
  const { path: pathPrefix } = scope;
  const { getByPath, setByPath, emptyValueOf } = createFieldAccess(form, scope);
  const disabled = locked ?? isLocked(scope);

  const arrayValue = computed<unknown[]>(() => {
    const v = getByPath(pathPrefix.value);
    return Array.isArray(v) ? v : [];
  });

  // What is not a text of it stays (`isSameField`).
  const field = toValue(source);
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

  /** Keys and rows are changed together: nothing to follow in between. */
  let changing = false;
  function change(keysAndRows: () => void) {
    changing = true;
    try {
      moveRows(keysAndRows);
    } finally {
      // What the app follows the rows with may throw here: later rows need their keys all the same.
      changing = false;
    }
  }

  syncKeys();
  function start({ sync = false }: ArrayFieldStart = {}) {
    // The rows may have changed since the creation or the last stop.
    syncKeys();
    const unfollow = variants.start();
    // Against the keys, not the length alone: a row removed (its key too) and one the app adds in
    // the same tick leave the length as it was. By default not `sync`: until the render, an array
    // inside a row that moved up reads at its old path, where another row's array is.
    const stop = watch(
      () => arrayValue.value.length - itemKeys.length,
      () => {
        if (!changing) syncKeys();
      },
      { flush: sync ? "sync" : "pre" },
    );
    return () => {
      unfollow();
      stop();
    };
  }

  const isUnion = isUnionField(field.itemField);
  const variants = createList<FormUnionVariant>(() =>
    isUnion ? (toValue(source).itemField as FormUnionFieldDef).unionVariants : [],
  );

  const { items: unionVariants } = variants;

  // `name` doubles as AsField label fallback so primitive items read
  // `<singular> #N` via AsCollapsible's formatIndexedLabelParts without
  // a separate decorator.
  const itemFieldCache = new Map<number, FormFieldDef>();
  const rowFieldCache = new Map<string, FormFieldDef>();
  /** The variants of rows added without a value, by their keys. */
  const startVariants = new Map<string, number>();
  const startOf = (key: string | undefined): Partial<FormUnionFieldDef> => {
    const startVariant = key === undefined ? undefined : startVariants.get(key);
    return startVariant === undefined ? {} : { startVariant };
  };
  let cachedOf = field.itemField;
  /** The field of an item now; the cached ones are copies of it. */
  function itemField(): FormFieldDef {
    const now = toValue(source).itemField;
    if (now !== cachedOf) {
      itemFieldCache.clear();
      rowFieldCache.clear();
      cachedOf = now;
    }
    return now;
  }

  function getItemField(index: number, name = ""): FormFieldDef {
    const template = itemField();
    const cached = itemFieldCache.get(index);
    if (cached && cached.name === name) return cached;
    const fresh = { ...template, ...startOf(itemKeys[index]), path: String(index), name };
    itemFieldCache.set(index, fresh);
    return fresh;
  }

  function rowField(key: string, name = ""): FormFieldDef {
    const template = itemField();
    const cached = rowFieldCache.get(key);
    if (cached && cached.name === name) return cached;
    const fresh = {
      ...template,
      ...startOf(key),
      name,
      get path() {
        const index = itemKeys.indexOf(key);
        return index < 0 ? LEFT_ROW : String(index);
      },
    };
    rowFieldCache.set(key, fresh);
    return fresh;
  }

  const minLength =
    (getFieldMeta(field.prop, "expect.minLength") as { length: number } | undefined)?.length ?? 0;
  const maxLength =
    (getFieldMeta(field.prop, "expect.maxLength") as { length: number } | undefined)?.length ??
    Infinity;
  const canAdd = computed(() => !disabled.value && arrayValue.value.length < maxLength);
  const canRemove = computed(() => !disabled.value && arrayValue.value.length > minLength);

  const textOf = (key: string) =>
    computed(() => fieldText(toValue(source).prop, key, form.modelT()) as string | undefined);

  function ensureArray(): unknown[] {
    if (!Array.isArray(getByPath(pathPrefix.value))) setByPath(pathPrefix.value, []);
    // Read back: only a write through the form's data is seen by what read the new array.
    return getByPath(pathPrefix.value) as unknown[];
  }

  function addItem(variantIndex = 0) {
    if (!canAdd.value) return;
    const itemType = isUnion ? unionVariants[variantIndex]?.type : toValue(source).itemType;
    if (!itemType) return;
    const rows = ensureArray();
    const item = emptyValueOf(itemType, joinPath(pathPrefix.value, `${rows.length}`));
    // the variant added, which its new value may not show (`markUnionVariant`)
    if (isUnion) markUnionVariant(item, variantIndex);
    const key = generateKey();
    if (isUnion && item === undefined) startVariants.set(key, variantIndex);
    change(() => {
      itemKeys.push(key);
      rows.push(item);
    });
    form.change("array-add", pathPrefix.value, arrayValue.value);
  }

  function removeItem(index: number) {
    if (!canRemove.value) return;
    const rows = ensureArray();
    // Cached `path` values shift with the array — invalidate from `index` up.
    for (const key of itemFieldCache.keys()) {
      if (key >= index) itemFieldCache.delete(key);
    }
    change(() => {
      const [left] = itemKeys.splice(index, 1);
      if (left !== undefined) {
        rowFieldCache.delete(left);
        startVariants.delete(left);
      }
      rows.splice(index, 1);
    });
    form.change("array-remove", pathPrefix.value, arrayValue.value);
  }

  function clear() {
    if (disabled.value) return;
    change(() => {
      itemKeys.length = 0;
      if (isOptional) {
        setByPath(pathPrefix.value, undefined);
      } else {
        const arr = getByPath(pathPrefix.value);
        if (Array.isArray(arr)) arr.length = 0;
      }
    });
    itemFieldCache.clear();
    rowFieldCache.clear();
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
    rowField,
    addItem,
    removeItem,
    clear,
    canAdd,
    canRemove,
    addLabel: textOf(UI_ARRAY_ADD_LABEL),
    removeLabel: textOf(UI_ARRAY_REMOVE_LABEL),
    start,
  };
}
