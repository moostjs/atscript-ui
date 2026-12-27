import { defineShortcuts, whenHover } from "vunor/theme";
import { nativeDark, whenCoarse, whenForcedColors } from "../form/_shared";
import { focusRing, scrollbarHidden } from "./_shared";

export const asSorterShortcuts = defineShortcuts({
  "as-sorter-label": {
    "": "flex items-center gap-$s flex-1 min-w-0",
    // Beside the buttons that move the row, a phone has no room for the label and the direction:
    // the direction goes below then.
    [whenCoarse]: "flex-wrap gap-y-0",
    [`${whenCoarse}[&>.as-orderable-list-item-label]:`]: "basis-[7em]",
  },
  "as-sorter-index":
    "inline-grid place-items-center size-[1.5em] rounded-r0 layer-2 text-callout text-current/70 as-digits font-500 flex-shrink-0",
  "as-sorter-segment": {
    "": "inline-flex items-stretch gap-0 p-[0.15em] border-1 rounded-base layer-0 flex-shrink-0",
  },
  "as-sorter-segment-btn": {
    "": "inline-flex items-center gap-$xs h-fingertip-xs px-$s border-0 bg-transparent text-callout text-current/65 font-500 leading-none cursor-pointer rounded-base transition-colors duration-120",
    [`${whenHover}not-disabled:`]: "text-current",
  },
  "as-sorter-segment-btn-active": "layer-2 text-current",
  // One of a few, or a single one to switch on: a button with `aria-pressed`. For the tools of an app too.
  "as-segment": {
    "": `as-sorter-segment h-fingertip-m max-w-full overflow-x-auto ${scrollbarHidden}`,
    [whenCoarse]: "h-fingertip-l",
  },
  "as-segment-btn": {
    "": "as-sorter-segment-btn !h-auto shrink-0",
    "aria-[pressed=true]:": "layer-2 text-current",
    [`${whenForcedColors}aria-[pressed=true]:`]:
      "[forced-color-adjust:none] bg-[Highlight] text-[HighlightText]",
    "focus-visible:": focusRing,
    "disabled:": "opacity-50 cursor-not-allowed",
  },
  // In its place where there are too many choices for buttons: a `<select>` of the same height. In an
  // `as-segment-select-wrap` with an `as-select-caret` it has our arrow, else that of the browser.
  "as-segment-select-wrap": {
    "": "relative inline-flex max-w-full",
    "[&>select]:": "max-w-full pl-$s pr-[1.75em] appearance-none",
  },
  "as-segment-select": {
    "": `scope-primary layer-0 i8-bare h-fingertip-m px-$xs cursor-pointer ${nativeDark}`,
    // That of `i8-bare` is transparent, and forced colours draw it.
    [`${whenForcedColors}[&:not(:focus-visible)]:`]: "[outline-style:none]",
    [whenCoarse]: "h-fingertip-l",
  },
  "as-sorter-direction-disabled": "opacity-50 cursor-not-allowed",
  "as-sorter-lock":
    "inline-flex items-center gap-$xxs text-callout text-current/70 whitespace-nowrap flex-shrink-0",
});
