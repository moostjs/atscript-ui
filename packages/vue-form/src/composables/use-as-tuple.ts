import { isTupleField, type FormFieldDef } from "@atscript/ui";
import { createTupleField, type UseAsTupleReturn } from "@atscript/ui-core/form";
import { onMounted, type MaybeRefOrGetter } from "vue";
import type { PositionOption } from "./field-position";
import { useInsideField } from "./use-inside-field";

export type { UseAsTupleReturn } from "@atscript/ui-core/form";

export interface UseAsTupleOptions extends PositionOption {}

/**
 * Composable for managing tuple field state. Fixed-length, position-typed; auto-fills missing
 * positions on mount unless optional. A locked tuple — disabled or read-only, its own or a
 * parent's (as `useAsArray`) — is neither filled nor cleared: `clear` / `fillMissing` do nothing;
 * a required one is filled when its lock lifts.
 */
export function useAsTuple(
  field: MaybeRefOrGetter<FormFieldDef>,
  options?: UseAsTupleOptions,
): UseAsTupleReturn {
  const inside = useInsideField("useAsTuple", field, isTupleField, options);
  const tuple = createTupleField(inside.form, inside.scope, inside.field);
  onMounted(() => {
    tuple.start();
  });
  return tuple;
}
