import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { popupLevel } from "../common/levels";
import { focusRing } from "./_shared";

const truncated = "block overflow-hidden text-ellipsis whitespace-nowrap";

/** The name of a record in a cell, which opens its quick view or its page. */
const name = defineShortcuts({
  // The cell. The ring of the name would be cut off at its edge; the name cuts itself off.
  "as-cell-ref": { "[&:has(:focus-visible)]:": "overflow-visible" },
  // As wide as the name: the space beside it belongs to the row. The colour of the text, as blue is
  // for what leads to another page.
  "as-cell-ref-btn": {
    "": "scope-primary inline-block align-top max-w-full m-0 p-0 border-0 bg-transparent rounded-r0 [font:inherit] text-inherit text-left cursor-pointer outline-none",
    "aria-[expanded=true]:": "text-current-hl",
    [whenHover]: "text-current-hl",
    "focus-visible:": focusRing,
    // As high as the row for a finger. A long tap shows the whole name, not the menu of the browser.
    [whenCoarse]: "py-$s -my-$s select-none [-webkit-touch-callout:none]",
  },
  "as-cell-ref-text": {
    // The line takes no room, so that the name stands on the line of the other cells.
    "": `${truncated} border-0 border-b-1 -mb-[1px] [border-bottom-style:dotted]`,
    "[.as-cell-ref-btn>&]:": "[border-color:color-mix(in_srgb,currentColor_55%,transparent)]",
    "[[aria-expanded=true]>&]:": "[border-bottom-style:solid]",
    [`${whenCanHover}[.as-cell-ref-btn:hover>&]:`]: "[border-bottom-style:solid]",
  },
  // `name: "link"`: a link with a button beside it.
  "as-cell-ref-line": "flex items-center gap-$xs max-w-full",
  "as-cell-ref-link": {
    "": `scope-primary ${truncated} min-w-0 rounded-r0 text-current-hl decoration-none outline-none`,
    [whenHover]: "underline underline-offset-[0.2em]",
    "focus-visible:": focusRing,
  },
  "as-cell-ref-info": {
    "": "scope-primary relative inline-grid place-items-center shrink-0 size-fingertip-xs -my-$xs p-0 border-0 rounded-base bg-transparent text-inherit opacity-60 text-[1.15em] leading-none cursor-pointer outline-none",
    "aria-[expanded=true]:": "opacity-100 bg-current-hl/10 text-current-hl",
    [whenHover]: "opacity-100 bg-current-hl/10 text-current-hl",
    "focus-visible:": `opacity-100 ${focusRing}`,
    [whenCoarse]: "size-fingertip-m -my-$s",
  },
});

/** `<AsQuickView>`: beside the name; on a phone from below, over the page. A `<dialog>`. */
const window = defineShortcuts({
  "as-quick-view": {
    // Nothing here says `display`: the browser hides it while it is closed. Its place comes with it.
    "": `scope-primary popup-card ${popupLevel} fixed inset-0 m-auto p-0 w-[26em] max-w-[calc(100vw_-_1.2em)] h-fit max-h-[calc(100dvh_-_1.2em)] overflow-y-auto overscroll-contain text-current whitespace-normal text-left outline-none`,
    "max-sm:":
      "top-auto m-0 w-full max-w-none max-h-[85dvh] !border-x-0 !border-b-0 !rounded-b-0 !rounded-t-r3 pb-[env(safe-area-inset-bottom)] animate-[as-sheet_0.2s_ease-out] motion-reduce:animate-none",
    "max-sm:backdrop:": "bg-black/35",
  },
  // The name and the cross stay while many facts scroll.
  "as-quick-view-head": {
    "": "sticky top-0 z-[1] bg-inherit pt-$m pl-$m pr-[3.4em]",
    [whenCoarse]: "pr-[4em]",
  },
  "as-quick-view-title": "m-0 text-body-l font-600 leading-[1.35] [overflow-wrap:anywhere]",
  "as-quick-view-description": "as-description mt-[0.1em] [overflow-wrap:anywhere]",
  "as-quick-view-close": {
    "[&.as-close-btn]:": "absolute top-$xs right-$xs outline-none",
    "focus-visible:": focusRing,
    [`${whenCoarse}[&.as-close-btn]:`]: "size-fingertip-l",
  },
  "as-quick-view-body": "px-$m pt-$s pb-$m",
  "as-quick-view-foot": {
    "": "flex flex-wrap items-center gap-$xs border-t-1 px-$xs py-$xs",
    "max-sm:": "px-$m py-$s",
  },
  "as-quick-view-link": {
    "": "scope-primary c8-flat btn h-fingertip-s px-$s font-500 tracking-normal text-current-hl decoration-none outline-none",
    "focus-visible:": focusRing,
    "max-sm:": "flex-1 h-fingertip-l border-1",
  },
  // In place of the facts: there is no record, or it could not be read.
  "as-quick-view-note": "flex flex-wrap items-center gap-x-$s gap-y-$xs min-w-0",
});

/** `<AsFacts>`: some fields of a record, the names in one column and the values in the other. */
const facts = defineShortcuts({
  "as-facts": {
    "": "m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-$m gap-y-$xs",
    "max-sm:": "gap-y-$s",
  },
  "as-facts-label": "text-current/65 [overflow-wrap:anywhere]",
  "as-facts-value": "m-0 min-w-0 tabular-nums [overflow-wrap:anywhere]",
  "as-facts-number": "as-digits",
  "as-facts-empty": "text-current/50",
  // In place of a value that is on its way.
  "as-facts-bar":
    "inline-block w-[8em] max-w-full h-[0.7em] rounded-full [background-color:color-mix(in_srgb,currentColor_20%,transparent)] animate-pulse motion-reduce:animate-none",
});

export const asQuickViewShortcuts = { ...name, ...window, ...facts };
