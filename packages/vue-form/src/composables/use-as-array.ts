import type { FormArrayFieldDef } from "@atscript/ui";
import { createArrayField, type UseAsArrayReturn } from "@atscript/ui-core/form";
import type { ComputedRef } from "vue";
import { followField, useFormContext } from "./use-form-context";

export type { UseAsArrayReturn } from "@atscript/ui-core/form";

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
  const { form, scope } = useFormContext("useAsArray");
  const array = createArrayField(form, scope, followField(field), locked);
  array.start();
  return array;
}
