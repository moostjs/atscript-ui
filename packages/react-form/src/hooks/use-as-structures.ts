import { useMemo } from "react";
import {
  isArrayField,
  isTupleField,
  isUnionField,
  type FormArrayFieldDef,
  type FormFieldDef,
  type FormTupleFieldDef,
  type FormUnionVariant,
} from "@atscript/ui";
import {
  createArrayField,
  createTupleField,
  createUnionField,
  isLocked,
  type UnionFieldProps,
} from "@atscript/ui-core/form";
import { computed, ref, unref } from "@atscript/ui-core/reactivity";
import type { AsFieldPosition, AsUnionVariant, PositionOption } from "./context";
import { toOpaque, useFieldDeps, useInsideField } from "./context";
import { useSameField } from "./same";
import { useTracked, useUnit } from "./use-tracked";

/** A row of an array. */
export interface AsArrayRow {
  /** Its React key: the row keeps it when others are added or removed. */
  key: string;
  index: number;
  /** Its field, for `<AsField>` or `useAsField`: the same object from render to render. */
  field: FormFieldDef;
  /** Removes it, wherever it is by then: the same function for as long as the row is there. */
  remove: () => void;
}

export interface UseAsArrayOptions extends PositionOption {
  /** The label of a row without one of its own, shown with its number: "Address #2". */
  itemName?: string | undefined;
  /** Whether rows can be added and removed. Default: what the form and the field say. */
  locked?: boolean | undefined;
}

export interface UseAsArrayReturn {
  rows: AsArrayRow[];
  /** The kinds of rows to add, when the items are a union; else empty. */
  variants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: boolean;
  /** `false` at `@expect.maxLength`, and while locked. */
  canAdd: boolean;
  /** `false` at `@expect.minLength`, and while locked. */
  canRemove: boolean;
  /** `@ui.array.add.label`: the text of your add button. */
  addLabel: string | undefined;
  /** `@ui.array.remove.label`: the name of a row's remove button. */
  removeLabel: string | undefined;
  /** Adds a row at the end: with the defaults of the item, or of the variant given. */
  addItem: (variant?: number) => void;
  removeItem: (index: number) => void;
  /** Removes all rows; an optional array is not set afterwards. */
  clear: () => void;
}

/**
 * The rows of an array field, for the component `<AsField>` renders for it, or for one of your own:
 *
 * ```tsx
 * const { position } = useAsField(field);
 * const { rows, addItem } = useAsArray(field, { position });
 * return (
 *   <AsFieldScope position={position}>
 *     {rows.map((row) => <AsField key={row.key} field={row.field} />)}
 *   </AsFieldScope>
 * );
 * ```
 */
export function useAsArray(given: FormFieldDef, options: UseAsArrayOptions = {}): UseAsArrayReturn {
  const field = useSameField(given);
  const { form, inside } = useInsideField("useAsArray", field, options);
  const { scope } = inside;
  const { itemName, locked } = options;
  const create = (
    live: Pick<UseAsArrayOptions, "itemName" | "locked"> & { field: FormFieldDef },
  ) => {
    if (!isArrayField(field))
      throw new Error("[atscript-ui] useAsArray takes the field of an array.");
    const inherited = isLocked(scope);
    const array = createArrayField(
      form,
      scope,
      () => live.field as FormArrayFieldDef,
      computed(() => live.locked ?? inherited.value),
    );
    const removers = new WeakMap<FormFieldDef, () => void>();
    function row(key: string, index: number): AsArrayRow {
      const rowField = array.rowField(key, live.itemName);
      let remove = removers.get(rowField);
      if (!remove) {
        remove = () => {
          const at = array.itemKeys.indexOf(key);
          if (at >= 0) array.removeItem(at);
        };
        removers.set(rowField, remove);
      }
      return { key, index, field: rowField, remove };
    }
    return {
      array,
      shown: computed(() => ({
        rows: array.itemKeys.map(row),
        isEmpty: array.isEmpty.value,
        canAdd: array.canAdd.value,
        canRemove: array.canRemove.value,
        addLabel: array.addLabel.value,
        removeLabel: array.removeLabel.value,
      })),
      // The rows on the page are those of the data at any moment: a removed one writes nowhere.
      start: () => array.start({ sync: true }),
    };
  };
  const unit = useUnit(create, { field, itemName, locked }, useFieldDeps(field, scope));
  const { isOptional, addItem, removeItem, clear } = unit.array;
  return {
    ...useTracked(unit.shown),
    variants: variantsOf((field as FormArrayFieldDef).itemField),
    isOptional,
    addItem,
    removeItem,
    clear,
  };
}

const NO_VARIANTS: FormUnionVariant[] = [];
const variantsOf = (field: FormFieldDef) =>
  isUnionField(field) ? field.unionVariants : NO_VARIANTS;

export interface UseAsTupleOptions extends PositionOption {}

export interface UseAsTupleReturn {
  /** One field per position, in order. */
  positions: AsTuplePosition[];
  isOptional: boolean;
  isEmpty: boolean;
  /** Unsets an optional tuple. */
  clear: () => void;
  /** Gives the positions without a value their defaults. A required tuple does it by itself. */
  fillMissing: () => void;
}

export interface AsTuplePosition {
  field: FormFieldDef;
  /** For the label of a position without one of its own ("Number #2"): its index. */
  arrayIndex: number | undefined;
}

/** The positions of a tuple field, as `useAsArray`. */
export function useAsTuple(given: FormFieldDef, options: UseAsTupleOptions = {}): UseAsTupleReturn {
  const field = useSameField(given);
  const { form, inside } = useInsideField("useAsTuple", field, options);
  const { scope } = inside;
  const create = (live: { field: FormFieldDef }) => {
    if (!isTupleField(field))
      throw new Error("[atscript-ui] useAsTuple takes the field of a tuple.");
    const tuple = createTupleField(form, scope, () => live.field as FormTupleFieldDef);
    return {
      ...tuple,
      positions: computed(() =>
        tuple.itemFields.map((item, index) => ({
          field: item,
          arrayIndex: tuple.positionLabeled[index] ? undefined : index,
        })),
      ),
    };
  };
  const unit = useUnit(create, { field }, useFieldDeps(field, scope));
  const { isOptional, clear, fillMissing } = unit;
  const positions = useTracked(unit.positions);
  return { positions, isOptional, isEmpty: useTracked(unit.isEmpty), clear, fillMissing };
}

export interface UseAsUnionOptions extends PositionOption {}

export interface UseAsUnionReturn extends AsUnionVariant {
  /** The field of the variant shown, for the component that renders it. */
  innerField: FormFieldDef | undefined;
  /** Whether the union holds a value, or its variant was just added and has none yet: a number starts empty. */
  isSet: boolean;
  /** Whether focus is in an input of the variant: emptying it unsets the union, and the input should stay until focus leaves. */
  editing: boolean;
  /** For `<AsFieldScope>` around the variant's component: it can offer the switch (`useAsUnionVariant`). */
  position: AsFieldPosition;
}

/**
 * The variants of a union field, as `useAsArray`. Switched back, a variant has the data again
 * that it had.
 */
export function useAsUnion(given: FormFieldDef, options: UseAsUnionOptions = {}): UseAsUnionReturn {
  const field = useSameField(given);
  const { form, inside } = useInsideField("useAsUnion", field, options);
  const { scope, level, model } = inside;
  const create = (live: UnionFieldProps) => {
    if (!isUnionField(field))
      throw new Error("[atscript-ui] useAsUnion takes the field of a union.");
    if (!model)
      throw new Error("[atscript-ui] useAsUnion needs the position `useAsField(field)` returns.");
    return {
      ...createUnionField(form, scope, live),
      editing: ref(false),
      start: () => () => {},
    };
  };
  const unit = useUnit(
    create,
    { field, model, optional: field.prop.optional },
    useFieldDeps(field, scope),
  );
  const { changeVariant, editing } = unit;
  const variants = variantsOf(useTracked(unit.unionField) ?? field);
  const { localUnionIndex } = unit;
  const currentIndex = useTracked(localUnionIndex);
  const position = useMemo(
    () =>
      toOpaque({
        scope: {
          ...scope,
          // React unmounts the fields of a variant after the data has another one.
          gone: computed(() => localUnionIndex.value !== currentIndex || !!unref(scope.gone)),
        },
        level,
        model,
        variant: { variants, currentIndex, changeVariant },
        editing,
      }),
    [scope, level, model, variants, currentIndex, localUnionIndex, changeVariant, editing],
  );
  return {
    variants,
    currentIndex,
    changeVariant,
    innerField: useTracked(unit.innerField),
    isSet: useTracked(unit.optionalEnabled),
    editing: useTracked(editing),
    position,
  };
}
