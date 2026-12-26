import { isUnionField, type FormFieldDef } from "@atscript/ui";
import { createUnionField, type UseAsUnionReturn as UnionField } from "@atscript/ui-core/form";
import { isRef, type MaybeRefOrGetter, type Ref } from "vue";
import type { TAsComponentProps } from "../components/types";
import { provideEditingHold } from "./_editing-hold";
import { fromOpaque, type AsFieldPosition } from "./field-position";
import { useFormContext } from "./use-form-context";
import { useInsideField } from "./use-inside-field";

export interface UseAsUnionReturn extends UnionField {
  /**
   * The user is in an input of the variant: keep it on the page, though emptying it has unset an
   * optional union (`optionalEnabled` is `false`), until they leave it.
   */
  editing: Ref<boolean>;
}

export interface UseAsUnionOptions {
  /** `position` of `useAsField(field)`. */
  position: AsFieldPosition;
}

/**
 * Composable for union field state. Switching variants stashes per-index data so toggling back
 * restores user's work instead of fresh defaults. A locked union — disabled or read-only, its
 * own or a parent's (as `useAsArray`) — keeps its variant: `changeVariant` does nothing.
 *
 * It takes the props of a component that `<AsField>` renders, or a field with the position that
 * `useAsField(field)` returns.
 */
export function useAsUnion(
  field: MaybeRefOrGetter<FormFieldDef>,
  options: UseAsUnionOptions,
): UseAsUnionReturn;
export function useAsUnion(props: TAsComponentProps): UseAsUnionReturn;
export function useAsUnion(
  source: MaybeRefOrGetter<FormFieldDef> | TAsComponentProps,
  options?: UseAsUnionOptions,
): UseAsUnionReturn {
  return Object.assign(createUnion(source, options), { editing: provideEditingHold() });
}

function createUnion(
  source: MaybeRefOrGetter<FormFieldDef> | TAsComponentProps,
  options?: UseAsUnionOptions,
): UnionField {
  if (!isField(source)) {
    const { form, scope } = useFormContext("useAsUnion");
    return createUnionField(form, scope, source);
  }
  const position = fromOpaque(options?.position);
  if (!position) {
    throw new Error(
      "[atscript-ui] useAsUnion needs the `position` that `useAsField(field)` returns.",
    );
  }
  const inside = useInsideField("useAsUnion", source, isUnionField, options);
  const { model } = position;
  return createUnionField(inside.form, inside.scope, {
    get field() {
      return inside.field();
    },
    model,
    optional: inside.field().prop.optional,
  });
}

const isField = (
  source: MaybeRefOrGetter<FormFieldDef> | TAsComponentProps,
): source is MaybeRefOrGetter<FormFieldDef> =>
  typeof source === "function" || isRef(source) || "prop" in source;
