import { createChildFields, type UseAsFieldScopeReturn } from "@atscript/ui-core/form";
import { useFormContext } from "./use-form-context";

export type { TResolveFieldPropOptions, UseAsFieldScopeReturn } from "@atscript/ui-core/form";

/**
 * Child-field scope building + annotation resolution for custom CONTAINER
 * renderers (tabbed shells, side-nav layouts) that partition or decorate a
 * structured field's children without mounting `<AsField>` for each one.
 *
 * Returns plain functions — no internal computeds. Wrap calls in your own
 * `computed` to inherit reactivity over form data.
 */
export function useAsFieldScope(): UseAsFieldScopeReturn {
  const { form, scope } = useFormContext("useAsFieldScope");
  return createChildFields(form, scope);
}
