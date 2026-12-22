import type { FormFieldDef } from "@atscript/ui";
import { createOptionalField, type UseAsOptionalFieldReturn } from "@atscript/ui-core/form";
import { useFormContext } from "./use-form-context";

export type { UseAsOptionalFieldReturn } from "@atscript/ui-core/form";

/**
 * Optional-field enable/clear for custom container renderers — the same
 * behavior AsField wires onto `onToggleOptional`, usable without mounting
 * `<AsField>` for the field.
 */
export function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn {
  const { form, scope } = useFormContext("useAsOptionalField");
  return createOptionalField(form, scope, field);
}
