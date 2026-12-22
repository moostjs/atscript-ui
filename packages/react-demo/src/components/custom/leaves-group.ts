import type { FocusEvent } from "react";

/** Calls `onBlur` once focus leaves the whole element, not when it moves inside it. */
export const leavesGroup =
  (onBlur: () => void) =>
  ({ currentTarget, relatedTarget }: FocusEvent) => {
    if (!currentTarget.contains(relatedTarget)) onBlur();
  };

const errorClass = "scope-error current-border-hl border-current";

export const cardClass = (error: unknown, layout: string) =>
  `layer-1 border-1 rounded-r2 p-$m ${layout} ${error ? errorClass : ""}`;

export const boxClass = (error: unknown, layout: string) =>
  `layer-0 border-1 rounded-base focus-within:current-border-hl focus-within:outline focus-within:i8-apply-outline ${layout} ${error ? errorClass : ""}`;
