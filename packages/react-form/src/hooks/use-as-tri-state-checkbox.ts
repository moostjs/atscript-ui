import { useLayoutEffect, useRef, type ChangeEvent, type RefObject } from "react";
import type { ValueProps } from "./use-live-field";

export interface UseAsTriStateCheckboxOptions extends ValueProps<boolean> {}

export interface UseAsTriStateCheckboxReturn {
  /** The props of the `<input type="checkbox">`. */
  inputProps: {
    ref: RefObject<HTMLInputElement | null>;
    checked: boolean;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  };
  indeterminate: boolean;
}

/**
 * A checkbox whose value may be missing: `undefined` shows as indeterminate, and a click writes
 * `true` or `false`. Unsetting it again takes a button of its own.
 */
export function useAsTriStateCheckbox({
  value,
  onChange,
}: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn {
  const ref = useRef<HTMLInputElement>(null);
  const indeterminate = value === undefined;
  // Only a property of the element, and a click ends it. So after every render.
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  });
  return {
    inputProps: {
      ref,
      checked: value === true,
      onChange: (event) => onChange(event.currentTarget.checked),
    },
    indeterminate,
  };
}
