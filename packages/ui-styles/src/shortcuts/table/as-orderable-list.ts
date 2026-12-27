import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { searchIcon, searchWrap, smallInputBase } from "./_shared";

const dropLine =
  "absolute left-0 right-0 h-[2px] bg-current-hl pointer-events-none z-[1] before:content-[''] before:absolute before:left-0 before:-top-[0.15em] before:w-[6px] before:h-[6px] before:bg-current-hl before:rounded-full [@media(forced-colors:active)]:bg-[Highlight] [@media(forced-colors:active)]:before:bg-[Highlight]";

export const asOrderableListShortcuts = defineShortcuts({
  "as-orderable-list-box":
    "flex flex-col flex-1 min-h-0 mx-$l my-$m border-1 rounded-r2 overflow-hidden",
  "as-orderable-list-toolbar":
    "layer-1 flex flex-wrap items-center gap-$s px-$m py-$s border-b-1 flex-shrink-0",
  "as-orderable-list-search-wrap": searchWrap,
  "as-orderable-list-search-icon": searchIcon,
  "as-orderable-list-search": `${smallInputBase} pl-[2em]`,
  "as-orderable-list-toolbar-actions": "flex gap-$xs flex-shrink-0",
  "as-orderable-list-toolbar-btn":
    "scope-neutral c8-chrome btn h-fingertip-s text-callout font-600 leading-none whitespace-nowrap",

  // Without the scroll anchor a row that is dropped at the end of a scrolled list stays in view.
  "as-orderable-list-items": "flex-1 overflow-y-auto flex flex-col [overflow-anchor:none]",
  "as-orderable-list-item": {
    "": "relative cursor-pointer outline-none transition-colors duration-120 border-b-1 last:border-b-0",
    [whenHover]: "layer-1",
    "data-[highlighted]:": "layer-1",
    // A long press selects no text.
    [whenCoarse]: "select-none",
  },
  "as-orderable-list-item-dragging": "opacity-25",
  "as-orderable-list-item-disabled": "pointer-events-none cursor-default",
  "as-orderable-list-item-content": "flex items-center gap-$s px-$s py-[0.15em] min-h-fingertip-s",
  // `touch-none` here only: a finger drags by the grip, and scrolls the list on the rest of the row.
  // On a touch screen the grip is a fingertip large, over the padding of the row.
  "as-orderable-list-grip": {
    "": "inline-grid place-items-center size-[0.8em] text-current/40 cursor-grab active:cursor-grabbing shrink-0 text-[1.25em] touch-none select-none [-webkit-touch-callout:none]",
    [whenHover]: "text-current/70",
    [whenCoarse]: "size-fingertip-s -mx-$xs",
  },
  "as-orderable-list-grip-disabled": "opacity-40 cursor-default pointer-events-none",
  "as-orderable-list-grip-icon": "i-as-grip size-[0.8em]",
  "as-orderable-list-checkbox": {
    "": "scope-primary text-body size-[1.25em] border-1 rounded-[0.2em] flex items-center justify-center flex-shrink-0 cursor-pointer layer-0 transition-all duration-120",
    "group-data-[state=checked]:": "bg-current-hl border-current-hl text-white",
    "group-aria-selected:": "bg-current-hl border-current-hl text-white",
  },
  "as-orderable-list-checkbox-disabled": "opacity-50",
  "as-orderable-list-check-icon": "i-as-check size-[0.9em] text-white",
  "as-orderable-list-item-body": "flex items-center gap-$s flex-1 min-w-0",
  "as-orderable-list-item-label": "flex-1 overflow-hidden text-ellipsis whitespace-nowrap",
  "as-orderable-list-item-actions": {
    "": "inline-flex items-center gap-[0.15em] p-[0.15em] border-1 rounded-r2 layer-0 flex-shrink-0 opacity-0 pointer-events-none transition-opacity duration-120 group-focus-within:opacity-100 group-focus-within:pointer-events-auto shadow-popup",
    "[&_button]:":
      "inline-grid place-items-center size-fingertip-xs p-0 border-0 bg-transparent cursor-pointer text-current/65 leading-none rounded-base transition-colors duration-120 text-callout",
    [`${whenCanHover}group-hover:`]: "opacity-100 pointer-events-auto",
    [`${whenCanHover}[&_button:hover:not(:disabled)]:`]: "bg-current-hl/10 text-current-hl",
    "[&_button:disabled]:": "opacity-35 cursor-not-allowed",
    // Without hover they always show. "Top" and "Bottom" are left out for the label's sake.
    [whenCoarse]: "opacity-100 pointer-events-auto gap-0 p-0 border-0 bg-transparent shadow-none",
    [`dark:${whenCoarse}`]: "bg-transparent shadow-none",
    [`${whenCoarse}[&>button]:`]: "size-fingertip-s",
    [`${whenCoarse}[&>button:is(:first-child,:last-child)]:`]: "hidden",
  },

  "as-orderable-list-drop-indicator": `${dropLine} -top-px`,
  // Below the last row, inside of it: the list would scroll by it.
  "as-orderable-list-drop-indicator-end": `${dropLine} bottom-0`,
});
