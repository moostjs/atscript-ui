import { defineShortcuts, whenHover } from "vunor/theme";
import { popupLevel } from "../common/levels";
import { inputBase } from "./_shared";

export const asRefShortcuts = defineShortcuts({
  // A row: the input, then what the `trailing` slot adds (a picker button).
  "as-ref-root": "flex items-center gap-$xs w-full",
  // While the × shows, the input's text stops short of the ×'s hit area.
  "as-ref-anchor":
    "flex flex-1 min-w-0 items-center relative [&>input]:flex-1 [&:has(>.as-ref-clear)>input]:!pr-fingertip-xs",
  "as-ref-input": inputBase,
  "as-ref-clear": {
    "": "absolute right-$s top-1/2 -translate-y-1/2 as-hit-area inline-grid p-0 border-0 bg-transparent text-current/65 cursor-pointer leading-none",
    [whenHover]: "scope-error text-current-hl",
  },
  "as-ref-loading":
    "flex items-center justify-center h-fingertip-m w-full box-border border-1 layer-0 rounded-base",
  "as-ref-spinner": "i-as-loading text-current-hl text-[1.25em] opacity-70",
  "as-ref-content": `scope-primary popup-card ${popupLevel} w-[var(--reka-combobox-trigger-width,var(--radix-popper-anchor-width))]`,
  "as-ref-viewport": "max-h-[15em] overflow-y-auto py-$xs",
  "as-ref-item": {
    // `flex-wrap content-center`: keeps the id / label baseline alignment
    // and centres the line when the `fingertip-xs` floor makes the row taller.
    "": "flex flex-wrap content-center items-baseline gap-$m min-h-fingertip-xs px-$m py-$s cursor-pointer",
    "data-[highlighted]:": "layer-3",
    "data-[state=checked]:": "bg-current-hl/10 text-current-hl",
  },
  "as-ref-item-id": "as-digits text-callout text-current/65 flex-shrink-0 min-w-[2em] text-right",
  "as-ref-item-label": "text-current flex-1",
  "as-ref-item-description": "as-description",
  "as-ref-status": "flex items-center justify-center px-$m py-$m text-current/65",
});
