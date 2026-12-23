import type { AsComponentProps } from "../types";

/** The attributes an input, a select or a textarea takes from its field. */
export function controlProps(props: AsComponentProps) {
  return {
    id: props.inputId,
    name: props.name,
    disabled: props.disabled,
    onBlur: props.onBlur,
    ...ariaProps(props),
    "aria-label": props.label ? undefined : props.name,
  };
}

/** What of them the element around several inputs takes too. */
export function ariaProps(props: AsComponentProps) {
  return {
    "aria-required": props.required || undefined,
    "aria-invalid": !!props.error || undefined,
    "aria-describedby": props.ariaDescribedBy,
  };
}
