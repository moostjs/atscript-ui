import { defineShortcuts, whenHover } from "vunor/theme";
import { whenForcedColors } from "../form/_shared";
import { narrower, noOutline, scrollbarHidden } from "./_shared";

export const asConfigTabShortcuts = defineShortcuts({
  // Scrolls sideways (scrollbar hidden) when the tabs outgrow a narrow
  // dialog, so every tab stays reachable on a phone.
  "as-config-tabs-list": {
    "": `flex gap-0 flex-shrink-0 border-b-1 px-$l overflow-x-auto ${scrollbarHidden}`,
    // Four of them (a table with totals) fit a phone without their icons.
    "[&:has(>:nth-child(4))_.as-config-tab-icon]:": "max-sm:hidden",
    "[&:has(>:nth-child(4))_.as-config-tab-trigger]:": "max-sm:px-$s max-sm:gap-$xs",
    // And three with large text.
    [`${narrower(27)}[&:has(>:nth-child(3))_.as-config-tab-icon]:`]: "hidden",
    [`${narrower(27)}[&:has(>:nth-child(3))_.as-config-tab-trigger]:`]: "px-$s gap-$xs",
  },
  "as-config-tab-trigger": {
    "": `scope-primary relative inline-flex items-center gap-$s min-h-fingertip-xs px-$m py-$s border-0 border-b-2 border-b-transparent bg-transparent font-500 text-current/65 cursor-pointer whitespace-nowrap transition-all duration-120 ${noOutline}`,
    [whenHover]: "text-current",
    [`${whenForcedColors}aria-[selected=false]:`]: "[border-bottom-color:Canvas]",
    [`${whenForcedColors}focus-visible:`]: "[outline-style:solid] [outline-offset:-2px]",
    "aria-[selected=true]:": "text-current [border-bottom-color:rgb(var(--current-hl))] font-600",
  },
  "as-config-tab-icon": "inline-block size-[1em] text-[1.25em] shrink-0",

  "as-config-tab-summary": "flex flex-col gap-[0.15em] px-$l py-$s border-t-1 flex-shrink-0",
  "as-config-tab-summary-count": "text-callout text-current font-500",
  "as-config-tab-summary-count-num": "as-digits font-600",
  "as-config-tab-summary-hint": "as-description",

  "as-config-tab-content": "flex flex-col flex-1 min-h-0 [&[hidden]]:hidden",

  "as-config-tab-count": {
    "": "inline-flex items-center justify-center min-w-[1.55em] h-[1.55em] px-$xs rounded-full layer-2 text-callout text-current/70 as-digits font-500 leading-none",
  },
  "as-config-tab-count-active": "bg-current-hl/10 text-current-hl",

  "as-config-field-count": {
    "": "scope-primary inline-flex items-center justify-center min-w-[1.55em] h-[1.55em] px-$xs rounded-full bg-current-hl/10 text-current-hl text-callout as-digits font-500 leading-none flex-shrink-0",
  },
  // Badge marking a client-owned (`:display-columns`) column in the columns tab.
  "as-config-field-hint": {
    "": "inline-flex items-center px-$xs rounded-full layer-2 text-caption text-current/65 uppercase tracking-wide leading-none flex-shrink-0",
  },
  "as-config-field-label-wrap": "flex items-center gap-$xs flex-1 min-w-0",
  "as-config-field-label-text": "overflow-hidden text-ellipsis whitespace-nowrap min-w-0",
});
