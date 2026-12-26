import { isArrayField, type FormFieldDef } from "@atscript/ui";
import { createArrayField, isLocked, type UseAsArrayReturn } from "@atscript/ui-core/form";
import { computed, isRef, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue";
import type { PositionOption } from "./field-position";
import { useInsideField } from "./use-inside-field";

export type { UseAsArrayReturn } from "@atscript/ui-core/form";

export interface UseAsArrayOptions extends PositionOption {
  /** Whether rows can be added and removed. Default: what the form and the field say. */
  locked?: MaybeRefOrGetter<boolean | undefined>;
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
 *
 * In the component that calls `useAsField(field)` itself, hand on where the rows are:
 *
 * ```ts
 * const { position, singularLabel } = useAsField(() => props.field);
 * const { itemKeys, getItemField, addItem } = useAsArray(() => props.field, { position });
 * ```
 */
export function useAsArray(
  field: MaybeRefOrGetter<FormFieldDef>,
  options: UseAsArrayOptions | ComputedRef<boolean> = {},
): UseAsArrayReturn {
  const { position, locked } = isRef(options) ? { locked: options } : options;
  const inside = useInsideField("useAsArray", field, isArrayField, { position });
  const inherited = isLocked(inside.scope);
  const array = createArrayField(
    inside.form,
    inside.scope,
    inside.field,
    locked === undefined ? inherited : computed(() => toValue(locked) ?? inherited.value),
  );
  array.start();
  return array;
}
