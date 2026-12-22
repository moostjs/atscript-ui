import { createFieldData, type UseAsDataReturn } from "@atscript/ui-core/form";
import { useFieldScope, useFormHandle } from "./use-form-context";

export type { UseAsDataReturn } from "@atscript/ui-core/form";

/**
 * Reactive access to form data at any point in the `<AsForm>` tree: readers
 * plus `setValueAt` / `setSibling` writers. Outside a form, all readers
 * return `undefined` and the writers do nothing.
 *
 * Call sites get a `ComputedRef` so they can compose it directly with
 * other reactive primitives without an extra `computed()` wrapper.
 */
export function useAsData(): UseAsDataReturn {
  return createFieldData(useFormHandle(), useFieldScope());
}
