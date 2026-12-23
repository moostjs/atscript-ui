import type { FormTupleFieldDef } from "@atscript/ui";
import { createTupleField, type UseAsTupleReturn } from "@atscript/ui-core/form";
import { onMounted } from "vue";
import { followField, useFormContext } from "./use-form-context";

export type { UseAsTupleReturn } from "@atscript/ui-core/form";

/**
 * Composable for managing tuple field state. Fixed-length, position-typed; auto-fills missing
 * positions on mount unless optional. A locked tuple — disabled or read-only, its own or a
 * parent's (as `useAsArray`) — is neither filled nor cleared: `clear` / `fillMissing` do nothing;
 * a required one is filled when its lock lifts.
 */
export function useAsTuple(field: FormTupleFieldDef): UseAsTupleReturn {
  const { form, scope } = useFormContext("useAsTuple");
  const tuple = createTupleField(form, scope, followField(field));
  onMounted(() => {
    tuple.start();
  });
  return tuple;
}
