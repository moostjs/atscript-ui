import {
  createTriStateCheckbox,
  type UseAsTriStateCheckboxOptions,
  type UseAsTriStateCheckboxReturn,
} from "@atscript/ui-core/form";

export type {
  UseAsTriStateCheckboxOptions,
  UseAsTriStateCheckboxReturn,
} from "@atscript/ui-core/form";

/**
 * Tri-state checkbox helper. The visible state is derived from the
 * model: `true` checked, `false` unchecked, `undefined` indeterminate.
 * Clicking commits a boolean — never `undefined` — because browsers do
 * not emit a "tri-state click". The "back to undefined" path stays a
 * separate optional-clear affordance owned by the host component.
 *
 * Use this composable in a custom checkbox swap component to inherit the
 * same a11y / DOM-sync behaviour as the built-in `AsCheckbox` without
 * remembering that `indeterminate` is a property, not an attribute.
 */
export function useAsTriStateCheckbox(
  options: UseAsTriStateCheckboxOptions,
): UseAsTriStateCheckboxReturn {
  const checkbox = createTriStateCheckbox(options);
  checkbox.start();
  return checkbox;
}
