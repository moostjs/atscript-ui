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
} from "@atscript/ui-core/form";
import { computed, ref } from "@atscript/ui-core/reactivity";
import type { AsFieldPosition, AsUnionVariant } from "./context";
import { useAsPosition, useFieldKey, useFormPosition } from "./context";
import { useLiveField, type ValueProps } from "./use-live-field";
import { useLive, useTracked, useUnit } from "./use-tracked";

/** A row of an array. */
export interface AsArrayRow {
  /** Its React key: the row keeps it when others are added or removed. */
  key: string;
  index: number;
  /** Its field, for `<AsField>` or `useAsField`: the same object for as long as the row is there. */
  field: FormFieldDef;
  /** Removes it, wherever it is by then: the same function for as long as the row is there. */
  remove: () => void;
}

export interface UseAsArrayOptions {
  /** The label of a row without one of its own, shown with its number: "Address #2". */
  itemName?: string;
  /** Whether rows can be added and removed. Default: what the form and the field say. */
  locked?: boolean;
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
  /** Adds a row at the end: with the defaults of the item, or of the variant given. */
  addItem: (variant?: number) => void;
  removeItem: (index: number) => void;
  /** Removes all rows; an optional array is not set afterwards. */
  clear: () => void;
}

/**
 * The rows of an array field, for a component inside of it (one `<AsField>` renders, or below
 * `<AsFieldScope>`):
 *
 * ```tsx
 * const { rows, addItem, removeItem } = useAsArray(field);
 * return rows.map((row) => <AsField key={row.key} field={row.field} />);
 * ```
 */
export function useAsArray(field: FormFieldDef, options: UseAsArrayOptions = {}): UseAsArrayReturn {
  const { form, scope } = useFormPosition("useAsArray");
  const live = useLive({ itemName: options.itemName, locked: options.locked });
  const unit = useUnit(() => {
    if (!isArrayField(field)) throw new Error("useAsArray takes the field of an array.");
    const inherited = isLocked(scope);
    const array = createArrayField(
      form,
      scope,
      field as FormArrayFieldDef,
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
      })),
      // The rows on the page are those of the data at any moment: a removed one writes nowhere.
      start: () => array.start({ sync: true }),
    };
  }, useFieldKey(field));
  const { unionVariants, isOptional, addItem, removeItem, clear } = unit.array;
  return {
    ...useTracked(unit.shown),
    variants: unionVariants,
    isOptional,
    addItem,
    removeItem,
    clear,
  };
}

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

/** The positions of a tuple field, for a component inside of it, as `useAsArray`. */
export function useAsTuple(field: FormFieldDef): UseAsTupleReturn {
  const { form, scope } = useFormPosition("useAsTuple");
  const unit = useUnit(() => {
    if (!isTupleField(field)) throw new Error("useAsTuple takes the field of a tuple.");
    const tuple = createTupleField(form, scope, field as FormTupleFieldDef);
    return {
      ...tuple,
      positions: tuple.itemFields.map((item, index) => ({
        field: item,
        arrayIndex: tuple.positionLabeled[index] ? undefined : index,
      })),
    };
  }, useFieldKey(field));
  const { positions, isOptional, clear, fillMissing } = unit;
  return { positions, isOptional, isEmpty: useTracked(unit.isEmpty), clear, fillMissing };
}

export interface UseAsUnionOptions extends ValueProps<unknown> {
  field: FormFieldDef;
  optional?: boolean;
}

export interface UseAsUnionReturn extends AsUnionVariant {
  /** The field of the variant shown, for the component that renders it. */
  innerField: FormFieldDef | undefined;
  /** Whether the union holds a value. */
  isSet: boolean;
  /** Whether focus is in an input of the variant: emptying it unsets the union, and the input should stay until focus leaves. */
  editing: boolean;
  /** For `<AsFieldScope>` around the variant's component: it can offer the switch (`useAsUnionVariant`). */
  position: AsFieldPosition;
}

const NO_VARIANTS: FormUnionVariant[] = [];

/**
 * The variants of a union field, for a component inside of it. Switched back, a variant has the
 * data again that it had. Takes the props of the component.
 */
export function useAsUnion(options: UseAsUnionOptions): UseAsUnionReturn {
  const { form, scope } = useFormPosition("useAsUnion");
  const { level } = useAsPosition();
  const { field } = options;
  const live = useLiveField<unknown, UseAsUnionOptions>(options);
  const unit = useUnit(() => {
    if (!isUnionField(field)) throw new Error("useAsUnion takes the field of a union.");
    return {
      ...createUnionField(form, scope, live),
      editing: ref(false),
      start: () => () => {},
    };
  }, useFieldKey(field));
  const { changeVariant, editing } = unit;
  const variants = useTracked(unit.unionField)?.unionVariants ?? NO_VARIANTS;
  const currentIndex = useTracked(unit.localUnionIndex);
  const position = useMemo(
    (): AsFieldPosition => ({
      scope,
      level,
      variant: { variants, currentIndex, changeVariant },
      editing,
    }),
    [scope, level, variants, currentIndex, changeVariant, editing],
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
