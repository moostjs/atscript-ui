import { defineShortcuts, whenHover } from "vunor/theme";
import {
  chipBase,
  contentDialog,
  dialogOverlay,
  narrower,
  searchIcon,
  searchWrap,
  smallInputBase,
  withListHeight,
} from "./_shared";
import { nativeDark, whenCoarse } from "../form/_shared";

export const asFilterDialogShortcuts = defineShortcuts({
  "as-filter-dialog-overlay": dialogOverlay,
  "as-filter-dialog-content": `${contentDialog} sm:w-[43em] sm:max-w-[92vw]`,
  "as-filter-dialog-has-value-help": `sm:w-[49em] ${withListHeight}`,
  "as-filter-dialog-header": "flex items-center justify-between gap-$m px-$l py-$m border-b-1",
  "as-filter-dialog-title": "m-0 text-body-l font-600 tracking-[-0.01em] flex items-center gap-$s",
  "as-filter-dialog-title-label": "text-current/65 font-500",
  "as-filter-dialog-title-value": "text-current font-600",
  "as-filter-dialog-close": "as-close-btn",
  "as-filter-dialog-body":
    "[container-type:inline-size] px-$l py-$m overflow-y-auto flex-1 flex flex-col gap-$m",
  "as-filter-dialog-tabs": "[container-type:inline-size] flex flex-col flex-1 min-h-0",
  "as-filter-dialog-tab-content": "flex flex-col flex-1 min-h-0 overflow-hidden [&[hidden]]:hidden",
  "as-filter-dialog-tab-conditions": "px-$l py-$m overflow-y-auto flex-col gap-$m",

  "as-filter-dialog-chips-bar":
    "layer-1 flex flex-col gap-$s px-$l py-$m border-t-1 flex-shrink-0 max-h-[10em] overflow-y-auto",
  "as-filter-dialog-chips-header": "flex items-center justify-between text-callout text-current/65",
  "as-filter-dialog-chips-count": "as-digits text-current font-600",
  "as-filter-dialog-clear-all": {
    "": "border-0 bg-transparent text-callout font-500 text-current/70 cursor-pointer p-0 whitespace-nowrap",
    [whenHover]: "underline text-current",
    // A bare text button, shorter than the `fingertip-xs` step: grows on a
    // coarse pointer only (a hit area would reach over the chips below).
    [whenCoarse]: "min-h-fingertip-xs",
  },
  // What a paste did. Always there, as a screen reader needs it; it takes room with a text only.
  "as-filter-note": "text-callout text-current/65 min-w-0 break-words [&:not(:empty)]:pt-$xxs",
  "as-filter-value-help-note":
    "text-callout text-current/65 [&:not(:empty)]:px-$m [&:not(:empty)]:py-$xs [&:not(:empty)]:border-b-1",
  "as-filter-note-btn": {
    "": "scope-primary border-0 bg-transparent p-0 text-callout font-500 text-current-hl cursor-pointer whitespace-nowrap",
    [whenHover]: "underline",
    "focus-visible:": "underline outline-none",
    [whenCoarse]: "min-h-fingertip-xs",
  },
  "as-filter-dialog-chips": "flex flex-wrap gap-$xs",
  "as-filter-dialog-chip": `scope-primary ${chipBase} gap-$xs bg-current-hl/10 border-1 border-current-hl/40 text-current-hl`,
  "as-filter-dialog-chips-more": {
    "": `${chipBase} bg-transparent text-current/70 font-500 italic cursor-pointer`,
    [whenHover]: "text-current",
  },
  "as-filter-dialog-chip-remove": {
    "": "inline-grid place-items-center size-fingertip-xs cursor-pointer opacity-70 leading-none border-0 bg-transparent text-inherit text-body",
    [whenHover]: "opacity-100",
  },

  "as-filter-value-help":
    "flex flex-col flex-1 min-h-0 mx-$l my-$m border-1 rounded-r2 overflow-hidden",
  "as-filter-value-help-toolbar":
    "layer-1 flex flex-wrap items-center gap-$s px-$m py-$s border-b-1 flex-shrink-0",
  "as-filter-value-help-filters":
    "layer-1 flex items-center flex-wrap gap-$xs px-$m py-$s border-b-1 flex-shrink-0 empty:hidden",
  "as-filter-value-help-search-wrap": searchWrap,
  "as-filter-value-help-search-icon": searchIcon,
  "as-filter-value-help-search": `${smallInputBase} pl-[2em]`,
  "as-filter-value-help-count":
    "inline-flex items-center gap-$s ml-auto whitespace-nowrap flex-shrink-0",
  "as-filter-value-help-count-text": "text-callout text-current/65",
  "as-filter-value-help-filters-toggle": {
    "": "inline-grid place-items-center size-fingertip-s border-1 rounded-base layer-0 text-current/70 cursor-pointer leading-none transition-colors duration-120",
    [whenHover]: "layer-2 text-current",
  },
  "as-filter-value-help-filters-toggle-active":
    "scope-primary bg-current-hl/10 border-current-hl text-current-hl",
  "as-filter-value-help-table": "flex flex-col flex-1 min-h-0 overflow-hidden",

  // What to do before the column takes a condition.
  "as-filter-hint": "as-description",
  // The remove column grows with its `size-fingertip-xs` button.
  "as-filter-condition-row": {
    "": "grid grid-cols-[11.5em_minmax(0,1fr)_minmax(var(--v-fingertip-xs),auto)] gap-$s items-center",
    // On a phone the value has a line of its own.
    [narrower(25)]:
      "grid-cols-[minmax(0,1fr)_minmax(var(--v-fingertip-xs),auto)] [&>:nth-child(2)]:row-start-2 [&>:nth-child(2)]:col-span-2",
  },
  // Its arrow is an `as-select-caret` beside it, in an `as-select-wrap`.
  "as-filter-condition-select": `scope-primary layer-0 i8-bare h-fingertip-m w-full px-$s pr-[1.75em] min-w-0 cursor-pointer appearance-none ${nativeDark}`,
  "as-filter-condition-remove": {
    "": "inline-grid place-items-center size-fingertip-xs border-0 bg-transparent text-current/70 cursor-pointer rounded-base leading-none flex-shrink-0 transition-colors duration-120 text-[1em]",
    [whenHover]: "scope-error layer-2 text-current-hl",
  },
  "as-filter-add-condition": {
    "": "min-h-fingertip-xs py-$xs px-0 border-0 bg-transparent text-current-hl cursor-pointer text-left",
    [whenHover]: "underline",
  },

  "as-filter-input": {
    "": `scope-primary layer-0 i8-bare flex-1 h-fingertip-m px-$s min-w-0 ${nativeDark}`,
    "[&:is([type=number],[inputmode=numeric],[inputmode=decimal])]:": "as-digits",
  },
  "as-filter-input-disabled": "flex-1 h-fingertip-m layer-1 rounded-base border-1 min-w-0",
  // Its arrow is an `as-select-caret` beside it, in an `as-select-wrap`.
  "as-filter-select": "w-full pr-[1.75em] cursor-pointer appearance-none",
  // Two dates with their times take two lines where the room is short.
  "as-filter-input-range": {
    "": "flex flex-wrap items-center gap-$xs flex-1 min-w-0",
    "[&>input]:": "basis-[7em]",
    "[&>input[type=datetime-local]]:": "basis-[10.5em]",
  },
  "as-filter-input-range-sep": "text-current/65 flex-shrink-0",
  "as-filter-input-temporal": "flex items-center gap-$xs flex-1 min-w-0",
  "as-filter-input-time-toggle": {
    "": "inline-grid place-items-center size-fingertip-m border-1 rounded-base layer-0 text-current/65 cursor-pointer flex-shrink-0 transition-colors duration-120 text-[1.1em]",
    [whenHover]: "text-current-hl border-current-hl",
  },
  "as-filter-input-time-toggle-on":
    "scope-primary text-current-hl border-current-hl bg-current-hl/10",
  "as-filter-input-token":
    "scope-primary layer-0 i8-bare flex flex-1 items-center h-fingertip-m min-w-0 pl-$s pr-$xs gap-$xs overflow-hidden",
  "as-filter-input-token-label": {
    "": "flex-1 min-w-0 truncate border-0 bg-transparent p-0 text-left text-current-hl cursor-pointer",
    [whenHover]: "underline",
  },
  "as-filter-input-token-remove": {
    "": "inline-grid place-items-center size-fingertip-xs border-0 bg-transparent text-current/65 cursor-pointer rounded-base flex-shrink-0 text-[1em]",
    [whenHover]: "text-current",
  },

  "as-filter-shortcuts": "flex flex-wrap items-center gap-$xs pt-$xs border-t-1",
  "as-filter-shortcuts-label": "text-callout text-current/65 flex-shrink-0",
  "as-filter-shortcut-btn": {
    "": "min-h-fingertip-xs px-$s py-[0.15em] border-1 rounded-base layer-2 text-callout text-current/70 cursor-pointer whitespace-nowrap transition-all duration-120",
    [whenHover]: "border-current-hl text-current-hl bg-current-hl/10",
  },

  "as-filter-dialog-footer": "flex items-center gap-$s px-$l py-$m border-t-1",
  "as-filter-dialog-footer-right": "flex gap-$s ml-auto",
  "as-filter-btn": "scope-neutral c8-chrome btn font-600",
  "as-filter-btn-apply": "scope-primary c8-filled btn",
  "as-filter-btn-clear": {
    "": "scope-error inline-flex items-center h-fingertip-m px-$s border-0 bg-transparent text-callout font-500 text-current-hl cursor-pointer",
    [whenHover]: "underline",
  },
  "as-filter-btn-ghost": {
    "": "inline-flex items-center h-fingertip-m px-$s border-0 bg-transparent text-callout text-current/70 font-500 cursor-pointer rounded-base transition-colors duration-120",
    [whenHover]: "layer-2 text-current",
  },
});
