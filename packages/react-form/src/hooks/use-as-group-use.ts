import { useMemo, type FocusEvent, type FormEvent, type MouseEvent } from "react";
import { createGroupUse } from "@atscript/ui-core/form";
import { useLatest } from "./use-latest";
import { useUnit } from "./use-tracked";

/** The props for the element around the inputs. */
export interface UseAsGroupUseReturn {
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
  onMouseDown: (event: MouseEvent) => void;
  onChange: (event: FormEvent) => void;
}

/**
 * For a control of several inputs that make one value, such as a group of checkboxes: calls
 * `onLeave`, its `onBlur`, once the user has left all of them.
 *
 * ```tsx
 * <div {...useAsGroupUse(props.onBlur)}>{checkboxes}</div>
 * ```
 */
export function useAsGroupUse(onLeave: (() => void) | undefined): UseAsGroupUseReturn {
  const latest = useLatest(onLeave);
  const use = useUnit(() => createGroupUse(() => latest.current?.()));
  return useMemo(
    () => ({
      // React's focus and blur events bubble.
      onFocus: use.onFocusin,
      onBlur: use.onFocusout,
      onMouseDown: use.onMousedown,
      onChange: use.onChange,
    }),
    [use],
  );
}
