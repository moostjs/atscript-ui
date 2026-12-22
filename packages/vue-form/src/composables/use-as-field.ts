import { createField, type UseAsFieldOptions, type UseAsFieldReturn } from "@atscript/ui-core/form";
import { inject, onScopeDispose } from "vue";
import { FORM_DATA_KEY } from "./internal-keys";
import { useFieldScope, useFormHandle } from "./use-form-context";

export type { UseAsFieldOptions, UseAsFieldReturn } from "@atscript/ui-core/form";

/** A field of the form around the caller, registered with it while the component is mounted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useAsField<TValue = any, TFormData = any, TContext = any>(
  opts: UseAsFieldOptions<TValue, TFormData, TContext>,
): UseAsFieldReturn<TValue> {
  // The data `useAsState` was given: a root without `useAsForm` provides no other.
  const form = { ...useFormHandle(), data: inject(FORM_DATA_KEY, undefined) };
  const field = createField(form, useFieldScope(), opts);
  onScopeDispose(field.start());
  return field;
}
