import { defineShortcuts, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { dialogBase, dialogOverlay, focusRing, popperCapped } from "./_shared";

/** The bar above `<AsAnalyticalTable>`: the chosen groups as chips, the totals, open / close all. */
const bar = defineShortcuts({
  "as-grouping-bar": "flex flex-wrap items-center gap-x-$m gap-y-$s min-w-0 shrink-0",
  "as-grouping-bar-part": "flex items-baseline gap-$xs min-w-0",
  "as-grouping-bar-label": "text-callout text-current/70 font-500 whitespace-nowrap mr-$xxs",
  "as-grouping-bar-end": "flex items-center gap-$xs ml-auto",
  // On a line of its own below them.
  "as-grouping-bar-note": "as-description basis-full",
  "as-grouping-btn": {
    "": "scope-neutral c8-chrome btn h-fingertip-s px-$s font-500 tracking-normal shrink-0 whitespace-nowrap cursor-pointer outline-none disabled-soft",
    "[&[aria-expanded=true]]:": "scope-primary c8-light",
    "focus-visible:": `scope-primary ${focusRing}`,
    // A line of text also in a button with an icon alone, for the baseline of the bar.
    "before:": "content-['\\200b'] w-0 -mr-$xs",
    [whenCoarse]: "h-fingertip-m min-w-fingertip-m",
  },
  "as-grouping-btn-icon": "text-[1.25em] shrink-0",
  "as-grouping-btn-label": "text-callout",
  // On a phone the icon alone.
  "as-grouping-btn-label-wide": "max-sm:hidden",

  "as-grouping-chips": "flex flex-wrap items-center gap-$xs min-w-0 m-0 p-0 list-none",
  "as-grouping-chip": {
    "": "scope-primary inline-flex items-stretch h-fingertip-s max-w-full min-w-0 border-1 rounded-base layer-0 overflow-hidden",
    [whenHover]: "border-current-hover",
    "[&:has(:focus-visible)]:": `current-border-hl ${focusRing}`,
    [whenCoarse]: "h-fingertip-m",
  },
  "as-grouping-chip-btn": {
    "": "inline-flex items-center gap-$xs min-w-0 px-$s border-0 bg-transparent text-callout text-current font-500 whitespace-nowrap outline-none",
    // Without a menu it is no button.
    "[button&]:": "cursor-pointer",
    [`${whenHover}[button&]:`]: "text-current-hl",
    "aria-[expanded=true]:": "bg-current-hl/10 text-current-hl",
    "focus-visible:": "text-current-hl",
  },
  "as-grouping-chip-text": "min-w-0 overflow-hidden text-ellipsis",
  "as-grouping-chip-period": "text-current-hl",
  "as-grouping-chip-chevron": "text-current/65 shrink-0",
  "as-grouping-chip-remove": {
    "": "inline-grid place-items-center w-fingertip-xs shrink-0 p-0 border-0 border-l-1 bg-transparent text-callout text-current/70 cursor-pointer outline-none",
    [whenHover]: "layer-2 text-current-hl",
    "focus-visible:": "layer-2 text-current-hl",
    [whenCoarse]: "w-fingertip-m",
  },

  "as-grouping-menu": `as-column-menu-content ${popperCapped}`,
  "as-column-menu-item-check": {
    "": "inline-flex text-[1.25em] text-current-hl shrink-0 invisible",
    "[[aria-checked=true]_&]:": "visible",
  },
});

/** `<AsGroupingConfig>`: the tab "Groups" of the settings dialog, a switch above one list. */
const config = defineShortcuts({
  "as-grouping-config": "flex flex-col flex-1 min-h-0",
  "as-grouping-config-switch": "as-sorter-segment self-start mx-$l mt-$m",
  "as-grouping-config-switch-btn": {
    "": "as-sorter-segment-btn h-fingertip-s",
    "aria-[pressed=true]:": "layer-2 text-current",
    "focus-visible:": focusRing,
    [whenCoarse]: "h-fingertip-m",
  },
  "as-grouping-config-fn": "text-callout text-current/70 whitespace-nowrap shrink-0",
  "as-grouping-config-period": {
    "": "scope-primary layer-0 i8-bare h-fingertip-xs px-$xs text-callout cursor-pointer shrink-0",
    [whenCoarse]: "h-fingertip-s",
  },
});

/** `<AsGroupRowsDialog>`: the rows of a group, in a table of their own. */
const rowsDialog = defineShortcuts({
  "as-group-rows-dialog-overlay": dialogOverlay,
  "as-group-rows-dialog-content": `${dialogBase} sm:w-[72em] sm:max-w-[92vw] sm:h-[80vh]`,
  "as-group-rows-dialog-header": "flex items-start gap-$m px-$l py-$m border-b-1 flex-shrink-0",
  "as-group-rows-dialog-titles": "flex flex-col gap-$xxs min-w-0",
  "as-group-rows-dialog-title": "m-0 text-body-l font-600 tracking-[-0.01em] break-words",
  "as-group-rows-dialog-sub": "as-description",
  "as-group-rows-dialog-close": "as-dialog-close",
  "as-group-rows-dialog-body": "flex flex-col flex-1 min-h-0",
});

export const asGroupingShortcuts = { ...bar, ...config, ...rowsDialog };
