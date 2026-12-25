import { createGroupUse } from "@atscript/ui-core/form";
import { onScopeDispose } from "vue";

export interface AsGroupUseProps {
  onFocusCapture: (event: FocusEvent) => void;
  onBlurCapture: (event: FocusEvent) => void;
  onMousedown: (event: MouseEvent) => void;
  onChange: (event: Event) => void;
}

export interface UseAsGroupUseReturn {
  /** For the element around the inputs: `v-bind="groupProps"`. */
  groupProps: AsGroupUseProps;
}

/**
 * For a control of several inputs that make one value, such as a group of checkboxes: calls
 * `onLeave`, its `onBlur`, once the user has left all of them.
 *
 * ```vue
 * const { groupProps } = useAsGroupUse(() => props.onBlur());
 * <div v-bind="groupProps"><!-- checkboxes --></div>
 * ```
 */
export function useAsGroupUse(onLeave: (() => void) | undefined): UseAsGroupUseReturn {
  const use = createGroupUse(() => onLeave?.());
  onScopeDispose(use.start());
  return {
    groupProps: {
      onFocusCapture: use.onFocusin,
      onBlurCapture: use.onFocusout,
      onMousedown: use.onMousedown,
      onChange: use.onChange,
    },
  };
}
