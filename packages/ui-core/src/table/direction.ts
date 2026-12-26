/** Whether the text around an element runs from right to left. */
const isRightToLeft = (el: Element): boolean => getComputedStyle(el).direction === "rtl";

/**
 * Where something to the left or the right of `el` stands in the order of the page: `-1` before it,
 * `1` behind it. From right to left the next one stands on the left.
 */
export const stepTowards = (side: "left" | "right", el: Element): -1 | 1 =>
  (side === "left") === isRightToLeft(el) ? 1 : -1;
