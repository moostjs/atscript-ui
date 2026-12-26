import type { FormFieldDef } from "@atscript/ui";
import { createOptionalField, type UseAsOptionalFieldReturn } from "@atscript/ui-core/form";
import { useScopeAt, type PositionOption } from "./field-position";
import { useFormContext } from "./use-form-context";

export type { UseAsOptionalFieldReturn } from "@atscript/ui-core/form";

/**
 * Optional-field enable/clear for custom container renderers — the same
 * behavior AsField wires onto `onToggleOptional`, usable without mounting
 * `<AsField>` for the field.
 *
 * `position`: that of the field it is in, in the component that calls `useAsField` for that one.
 */
export function useAsOptionalField(
  field: FormFieldDef,
  { position }: PositionOption = {},
): UseAsOptionalFieldReturn {
  const { form } = useFormContext("useAsOptionalField");
  return createOptionalField(form, useScopeAt(position), field);
}
