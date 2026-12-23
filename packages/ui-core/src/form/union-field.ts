import type { FormFieldDef, FormUnionFieldDef } from "@atscript/ui";
import { isUnionField, detectUnionVariant, markUnionVariant } from "@atscript/ui";
import { computed, ref, type ComputedRef, type Ref } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { createFieldAccess, isLocked, writeReported } from "./field-access";

export interface UseAsUnionReturn {
  unionField: ComputedRef<FormUnionFieldDef | undefined>;
  hasMultipleVariants: ComputedRef<boolean>;
  localUnionIndex: Ref<number>;
  innerField: ComputedRef<FormFieldDef | undefined>;
  changeVariant: (newIndex: number) => void;
  optionalEnabled: ComputedRef<boolean>;
}

/** What a union field reads: the props its component gets (reactive ones are followed). */
export interface UnionFieldProps {
  field?: FormFieldDef;
  model?: { value: unknown };
  optional?: boolean;
}

/**
 * The union field at `scope`. Switching variants stashes per-index data so toggling back
 * restores user's work instead of fresh defaults. A locked union — disabled or read-only, its
 * own or a parent's (as an array) — keeps its variant: `changeVariant` does nothing.
 */
export function createUnionField(
  form: FormHandle,
  scope: FieldScope,
  props: UnionFieldProps,
): UseAsUnionReturn {
  const { path: pathPrefix } = scope;
  const { emptyValueOf } = createFieldAccess(form, scope);
  const locked = isLocked(scope);

  const unionField = computed(() =>
    props.field && isUnionField(props.field) ? (props.field as FormUnionFieldDef) : undefined,
  );

  const hasMultipleVariants = computed(
    () => unionField.value !== undefined && unionField.value.unionVariants.length > 1,
  );

  const localUnionIndex = ref(
    unionField.value ? detectUnionVariant(props.model?.value, unionField.value.unionVariants) : 0,
  );

  const currentVariant = computed(() => {
    const variants = unionField.value?.unionVariants;
    if (!variants) return undefined;
    return variants[localUnionIndex.value] ?? variants[0];
  });

  // Synthesized field for the active variant — AsUnion dispatches it to the
  // matching component (AsObject for `def`-style, AsField for `itemField`-style).
  const innerField = computed<FormFieldDef | undefined>(() => {
    const variant = currentVariant.value;
    if (!variant) return undefined;
    const fieldName = unionField.value?.name ?? "";
    if (variant.def) return { ...variant.def.rootField, path: "", name: fieldName };
    if (variant.itemField) return { ...variant.itemField, path: "", name: "" };
    return undefined;
  });

  // Per-variant data stash — switching back restores user's work instead of fresh defaults.
  const variantDataStash = new Map<number, unknown>();

  function changeVariant(newIndex: number) {
    if (locked.value) return;
    // Only stash real user work — null/undefined would corrupt later restores and break picking the initially-detected variant.
    if (props.model?.value != null) {
      variantDataStash.set(localUnionIndex.value, props.model.value);
    }
    localUnionIndex.value = newIndex;
    const variant = unionField.value?.unionVariants[newIndex];
    const { model } = props;
    if (variant && model) {
      const value = variantDataStash.get(newIndex) ?? emptyValueOf(variant.type, !!props.optional);
      markUnionVariant(value, newIndex);
      writeReported(() => {
        model.value = value;
      });
    }
    form.change("union-switch", pathPrefix.value, props.model?.value);
  }

  // Treat both undefined and null as "unset" — DB-roundtripped null (SQL NULL) must render the empty-state placeholder, not the variant picker.
  const optionalEnabled = computed(() => props.model?.value != null);

  return {
    unionField,
    hasMultipleVariants,
    localUnionIndex,
    innerField,
    changeVariant,
    optionalEnabled,
  };
}
