import { defineShortcuts, whenHover } from "vunor/theme";
import { popupLevel } from "../common/levels";
import { nativeDark, whenCoarse } from "../form/_shared";
import {
  dialogFrame,
  dialogOverlay,
  focusRing,
  holdable,
  noOutline,
  popperCapped,
} from "./_shared";

/** The bar above `<AsAnalyticalTable>`: the chosen groups as chips, the totals, open / close all. */
const bar = defineShortcuts({
  "as-grouping-bar": "flex flex-wrap items-center gap-x-$m gap-y-$s min-w-0 shrink-0",
  "as-grouping-bar-part": "flex items-baseline gap-$xs min-w-0",
  "as-grouping-bar-label": "text-callout text-current/70 font-500 whitespace-nowrap me-$xxs",
  "as-grouping-bar-end": "flex items-center gap-$xs ms-auto",
  // On a line of its own below them.
  "as-grouping-bar-note": "as-description basis-full",
  // On a phone a line of three buttons: the groups, the totals, the settings.
  "as-grouping-bar-wide": "max-sm:!hidden",
  "as-grouping-bar-phone": "flex flex-wrap items-center gap-$xs min-w-0 shrink-0 sm:hidden",
  "as-grouping-btn": {
    "": `scope-neutral c8-chrome btn h-fingertip-s px-$s font-500 tracking-normal shrink-0 whitespace-nowrap cursor-pointer disabled-soft ${noOutline}`,
    "[&[aria-expanded=true]]:": "scope-primary c8-light",
    "focus-visible:": `scope-primary ${focusRing}`,
    // A line of text also in a button with an icon alone, for the baseline of the bar.
    "before:": "content-['\\200b'] w-0 -me-$xs",
    [whenCoarse]: "h-fingertip-m min-w-fingertip-m",
  },
  "as-grouping-btn-icon": "text-[1.25em] shrink-0",
  "as-grouping-btn-label": "text-callout",
  // It has the names of the groups, as far as they fit.
  "as-grouping-btn-path": {
    "[&.as-grouping-btn]:": "flex-[1_1_6.4em] min-w-0 justify-start",
    "[&>.as-grouping-btn-label]:": "flex-1 min-w-0 overflow-hidden text-ellipsis text-start",
  },
  // On a phone the icon alone.
  "as-grouping-btn-label-wide": "max-sm:hidden",

  "as-grouping-chips": "flex flex-wrap items-center gap-$xs min-w-0 m-0 p-0 list-none",
  "as-grouping-chip": {
    "": "scope-primary inline-flex items-stretch h-fingertip-s max-w-full min-w-0 border-1 rounded-base layer-0 overflow-hidden",
    [whenHover]: "border-current-hover",
    "[&:has(:focus-visible)]:": `current-border-hl ${focusRing}`,
    [whenCoarse]: `h-fingertip-m ${holdable}`,
  },
  "as-grouping-chip-btn": {
    "": "inline-flex items-center gap-$xs min-w-0 px-$s border-0 bg-transparent text-callout text-current font-500 whitespace-nowrap [outline:none]",
    // Without a menu it is no button.
    "[button&]:": "cursor-pointer",
    [`${whenHover}[button&]:`]: "text-current-hl",
    "aria-[expanded=true]:": "bg-current-hl/10 text-current-hl",
    "focus-visible:": "text-current-hl",
  },
  // Between two chips: the second groups within the first.
  "as-grouping-chip-into": "scope-primary self-center text-current-hl rtl:-scale-x-100",
  "as-grouping-chip-text": "min-w-0 max-w-[16em] overflow-hidden text-ellipsis",
  "as-grouping-chip-period": "text-current-hl",
  "as-grouping-chip-chevron": "text-current/65 shrink-0",
  "as-grouping-chip-remove": {
    "": "inline-grid place-items-center w-fingertip-xs shrink-0 p-0 border-0 border-s-1 bg-transparent text-callout text-current/70 cursor-pointer [outline:none]",
    [whenHover]: "layer-2 text-current-hl",
    "focus-visible:": "layer-2 text-current-hl",
    [whenCoarse]: "w-fingertip-m",
  },

  "as-grouping-menu": {
    "": `as-column-menu-content ${popperCapped}`,
    [`${whenCoarse}[&_.as-column-menu-item]:`]: "min-h-fingertip-m",
  },
  "as-column-menu-item-check": {
    "": "inline-flex text-[1.25em] text-current-hl shrink-0 invisible",
    "[[aria-checked=true]_&]:": "visible",
  },
});

/** What opens at the bar: the list of the levels or of the totals, which works at once. */
const panel = defineShortcuts({
  "as-grouping-panel": `scope-primary popup-card ${popupLevel} flex flex-col w-[29em] max-w-[calc(100vw_-_1.6em)] max-h-[min(36em,var(--reka-popper-available-height,var(--radix-popper-available-height,72vh)))] [outline:none]`,
  "as-grouping-panel-add": { "[&.as-grouping-panel]:": "w-[24em]" },

  // The whole name of a total, on top of the menu of its header. It gives the menu no width.
  "as-grouping-menu-title":
    "w-0 min-w-full mb-$xs pt-$xxs pb-$s px-$m border-b-1 font-600 leading-[1.3] whitespace-normal break-words",
});

/** `<AsGroupingConfig>`: the tab "Groups and totals", two halves, on a phone one below the other. */
const config = defineShortcuts({
  "as-grouping-config":
    "grid grid-cols-[minmax(0,22.4fr)_minmax(0,26.6fr)] flex-1 min-h-0 max-sm:block max-sm:overflow-y-auto",
  "as-grouping-config-half": {
    "": "flex flex-col min-w-0 min-h-0 max-sm:block",
    "[&+&]:": "border-s-1 max-sm:border-s-0 max-sm:border-t-1 max-sm:mt-$m",
  },
  "as-grouping-config-title": "shrink-0 m-0 pt-$m pb-$s px-$l text-body font-600",
  // The choice goes below a long label.
  "as-grouping-config-sort":
    "flex flex-wrap items-center gap-$xs shrink-0 px-$l py-$s border-t-1 max-sm:border-t-0",
  "as-grouping-config-sort-label": "text-current/70 whitespace-nowrap",
  "as-grouping-config-sort-choice": "flex items-center gap-$xs flex-[1_1_11.5em] min-w-0",
  "as-grouping-config-sort-select": {
    "": `scope-primary layer-0 i8-bare w-full min-w-0 h-fingertip-s pl-$xs pr-[1.75em] cursor-pointer appearance-none ${nativeDark}`,
    [whenCoarse]: "h-fingertip-xl",
  },
});

/** `<AsGroupRowsDialog>`: the rows of a group, in a table of their own. */
const rowsDialog = defineShortcuts({
  "as-group-rows-dialog-overlay": dialogOverlay,
  // Its top stays, however many rows there are.
  "as-group-rows-dialog-content": `${dialogFrame} sm:top-[10vh] sm:w-[72em] sm:max-w-[92vw] sm:max-h-[80vh] sm:h-[var(--as-dialog-height,80vh)]`,
  // The number of rows is known: as high as they are.
  "as-group-rows-dialog-fits": "[--as-dialog-height:auto]",
  "as-group-rows-dialog-header": "flex items-start gap-$m px-$l py-$m border-b-1 flex-shrink-0",
  "as-group-rows-dialog-titles": "flex flex-col gap-$xxs min-w-0",
  "as-group-rows-dialog-title": "m-0 text-body-l font-600 tracking-[-0.01em] break-words",
  "as-group-rows-dialog-sub": "as-description",
  "as-group-rows-dialog-actions": "flex items-center gap-$s shrink-0 ms-auto",
  "as-group-rows-dialog-link": {
    "": `scope-primary c8-flat btn h-fingertip-s px-$s text-callout font-500 tracking-normal text-current-hl decoration-none shrink-0 whitespace-nowrap ${noOutline}`,
    "focus-visible:": focusRing,
    [whenCoarse]: "h-fingertip-m",
  },
  "as-group-rows-dialog-close": "as-dialog-close",
  "as-group-rows-dialog-body": "flex flex-col flex-1 min-h-0",
});

export const asGroupingShortcuts = { ...bar, ...panel, ...config, ...rowsDialog };
