import { defineShortcuts, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { focusRing, holdable, nameLine, noOutline } from "./_shared";

/** What can be added: a line each, on a phone small buttons beside each other. */
export const asAddListShortcuts = defineShortcuts({
  "as-add-list-title": {
    "": "shrink-0 mt-$m mb-$xs mx-$l text-current/65",
    "[.as-grouping-panel_&]:": "mx-$m",
  },
  "as-add-list-search": {
    "": "relative flex shrink-0 mx-$l mb-$xs",
    "[.as-grouping-panel_&]:": "mx-$m",
    "[.as-grouping-panel_&:first-child]:": "mt-$m",
  },
  // It takes the room that is left, and never less than a few lines.
  "as-add-list": {
    "": "flex-[1_1000_auto] min-h-[7em] m-0 pt-0 pb-$xs px-0 list-none overflow-y-auto overscroll-contain [scrollbar-width:thin]",
    "[&:first-child]:": "pt-$xs",
    "max-sm:": "flex flex-wrap content-start gap-$xs pb-$s px-$m",
    "max-sm:[.as-grouping-config_&]:": "min-h-0 px-$l overflow-visible",
  },
  "as-add-list-item": "min-w-0 max-w-full",
  "as-add-list-btn": {
    "": `scope-primary flex items-center gap-$s w-full min-h-fingertip-s px-$l py-$xxs border-0 bg-transparent text-current text-start cursor-pointer ${noOutline}`,
    "[.as-grouping-panel_&]:": "px-$m",
    [whenHover]: "layer-2",
    // The list would cut a ring around it.
    "focus-visible:": `${focusRing} [outline-offset:-2px]`,
    [whenCoarse]: `min-h-fingertip-l ${holdable}`,
    "max-sm:": "gap-$xs px-$m border-1 rounded-full",
  },
  "as-add-list-icon": "text-current-hl shrink-0",
  "as-add-list-name": `flex-1 ${nameLine}`,
  // "again": the measure has a column already.
  "as-add-list-hint": "text-callout text-current/65 whitespace-nowrap",
  "as-add-list-none": "as-description px-$l py-$xs [.as-grouping-panel_&]:px-$m",
});
