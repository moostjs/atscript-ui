import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { focusRing, noOutline } from "./_shared";

const track = (home: string) => `[transform:translateX(calc(${home}_+_var(--as-swipe,0px)))]`;

/**
 * `< Sum >`: one of a few words. An arrow or a swipe brings the next one, a press on the word opens
 * the list of all. `as-stepper-size` has all words, unseen: each stepper is as wide as the longest,
 * so the arrows stand below each other.
 */
export const asStepperShortcuts = defineShortcuts({
  // A finger that goes up or down scrolls the page.
  "as-stepper": "scope-primary inline-flex items-stretch shrink-0 touch-pan-y select-none",
  "as-stepper-arrow": {
    "": "inline-grid place-items-center w-fingertip-s h-fingertip-s shrink-0 p-0 border-0 rounded-base bg-transparent text-current/50",
    "[button&]:": "cursor-pointer",
    [`${whenCanHover}[.as-chosen-list-item:hover_&]:`]: "text-current",
    [`${whenHover}[button&]:`]: "bg-current-hl/10 text-current-hl",
    [whenCoarse]: "size-fingertip-xl",
  },
  "as-stepper-arrow-icon": "rtl:-scale-x-100",
  "as-stepper-word": {
    "": `relative px-$xs py-0 border-0 rounded-base bg-transparent text-current overflow-hidden cursor-pointer disabled:cursor-default ${noOutline}`,
    [`${whenHover}not-disabled:`]: "bg-current-hl/10 text-current-hl",
    "aria-[expanded=true]:": "bg-current-hl/10 text-current-hl",
    "focus-visible:": focusRing,
  },
  "as-stepper-size": {
    "": "grid h-0 invisible whitespace-nowrap",
    "[&>*]:": "[grid-area:1/1]",
  },
  // The word before, the present one and the next one, moved by `--as-swipe` in a swipe.
  "as-stepper-track": {
    "": `absolute inset-0 flex items-center ${track("-100%")}`,
    "rtl:": track("100%"),
    "[[data-as-swiping=snap]_&]:": "transition-transform duration-160 ease-out",
  },
  "as-stepper-face": "flex-[0_0_100%] text-center whitespace-nowrap",
});
