import type { CSSProperties } from "react";

/** Hides an element that stays in the page: a hidden field keeps its value and its rules. */
export function hiddenStyle(
  hidden: boolean | undefined,
  style?: CSSProperties,
): CSSProperties | undefined {
  return hidden ? { ...style, display: "none" } : style;
}
