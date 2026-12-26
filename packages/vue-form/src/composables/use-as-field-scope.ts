import { createChildFields, type UseAsFieldScopeReturn } from "@atscript/ui-core/form";
import { useScopeAt, type PositionOption } from "./field-position";
import { useFormContext } from "./use-form-context";

export type { TResolveFieldPropOptions, UseAsFieldScopeReturn } from "@atscript/ui-core/form";

/**
 * Child-field scope building + annotation resolution for custom CONTAINER
 * renderers (tabbed shells, side-nav layouts) that partition or decorate a
 * structured field's children without mounting `<AsField>` for each one.
 *
 * Returns plain functions — no internal computeds. Wrap calls in your own
 * `computed` to inherit reactivity over form data.
 *
 * `position`: that of the field they are in, in the component that calls `useAsField` for it.
 */
export function useAsFieldScope({ position }: PositionOption = {}): UseAsFieldScopeReturn {
  const { form } = useFormContext("useAsFieldScope");
  return createChildFields(form, useScopeAt(position));
}
