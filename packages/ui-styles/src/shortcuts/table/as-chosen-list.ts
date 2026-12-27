import { defineShortcuts, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { focusRing, holdable, nameLine, noOutline } from "./_shared";

/**
 * What is chosen, in its order, and below it what can be added (`as-add-list`): the groups and the
 * totals of `<AsAnalyticalTable>`, in the settings (`as-grouping-config`) and in the panels of the
 * bar (`as-grouping-panel`). The mark where a dragged row goes is that of `as-orderable-list`.
 *
 * Both parts scroll on their own. In the settings on a phone they do not: the page scrolls there.
 */
export const asChosenListShortcuts = defineShortcuts({
  "as-chosen-list-box": {
    "": "flex flex-col flex-1 min-h-0",
    "max-sm:[.as-grouping-config_&]:": "block",
  },
  "as-chosen-list": {
    // Without the scroll anchor a row that is dropped at the end of a scrolled list stays in view.
    "": "scope-primary flex-[0_1_auto] min-h-0 max-h-[58%] m-0 pt-px pb-0 px-$l list-none overflow-y-auto overscroll-contain [scrollbar-width:thin] [overflow-anchor:none]",
    "[.as-grouping-panel_&]:": "max-h-[21em] px-$m pt-$m",
    "max-sm:": "border-t-1",
    "max-sm:[.as-grouping-panel_&]:": "px-0 pt-px border-t-0",
    "max-sm:[.as-grouping-config_&]:": "max-h-none px-0 overflow-visible",
  },
  // Where the name would get too narrow, the function of a total goes on a second line. "Remove" keeps
  // its place at the end.
  "as-chosen-list-item": {
    "": "relative flex flex-wrap items-center gap-x-$xs min-h-fingertip-m mb-$xs ps-$xxs pe-[calc(var(--v-fingertip-s)+0.4em)] border-1 rounded-base",
    // Side by side with the next one: lines in place of boxes.
    "max-sm:": "mb-0 border-0 border-b-1 rounded-none",
    // A long press shows the whole name and selects no text.
    [whenCoarse]: `min-h-fingertip-xl pe-[calc(var(--v-fingertip-m)+0.4em)] ${holdable}`,
    // The period of a level, on a line of its own too.
    "[&>.as-grouping-btn]:": "ms-auto",
  },
  // A row that has just come fades from the accent to the color of the others.
  "as-chosen-list-item-new": {
    "": "transition-colors duration-1000 ease-out motion-reduce:transition-none",
    "[@starting-style]:": "bg-scope-color-500/30",
  },
  // Drag, a press for the menu "Move up, Move down", or the arrow keys.
  "as-chosen-list-grip": {
    "": `inline-grid place-items-center w-fingertip-xs h-fingertip-s shrink-0 p-0 border-0 rounded-base bg-transparent text-current/50 cursor-grab active:cursor-grabbing touch-none ${holdable} ${noOutline}`,
    [whenHover]: "text-current",
    "aria-[expanded=true]:": "bg-current-hl/10 text-current-hl",
    "focus-visible:": `text-current ${focusRing}`,
    [whenCoarse]: "w-fingertip-s h-fingertip-xl",
  },
  "as-chosen-list-name": `${nameLine} flex-[1_1_4.5em] min-w-[4.5em] font-500`,
  // "Remove", and the direction of "Sort groups by".
  "as-chosen-list-btn": {
    "": `scope-primary inline-grid place-items-center size-fingertip-s shrink-0 p-0 border-0 rounded-base bg-transparent text-current/70 cursor-pointer ${noOutline}`,
    "[.as-chosen-list-item>&]:": "absolute end-$xxs inset-y-0 my-auto",
    [whenHover]: "bg-current-hl/10 text-current-hl",
    "focus-visible:": `text-current-hl ${focusRing}`,
    [whenCoarse]: "w-fingertip-m h-fingertip-xl",
  },
  "as-chosen-list-empty": {
    "": "scope-primary flex flex-col items-start gap-$s shrink-0 mx-$l mb-$xs px-$m py-$s border-1 border-dashed rounded-base",
    "[.as-grouping-panel_&]:": "mx-$m mt-$m",
  },
  "as-chosen-list-empty-text": "m-0",
});
