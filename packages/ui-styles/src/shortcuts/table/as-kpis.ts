import { defineShortcuts, whenHover } from "vunor/theme";
import { whenCoarse, whenForcedColors } from "../form/_shared";
import { chosenStrip, narrower, pageColor, wider } from "./_shared";

/** From this width on up to four tiles stand in a line, below it two. */
const TILES_WIDE = 64;
/** Below this width the text behind a change has a line of its own. */
const PHONE = 40;
/** Below this width, that of a phone with large text, each tile has a line of its own. */
const TILES_NARROW = 17;

/**
 * `<AsKpis>`: tiles with one large number each, and what it means. The frame is `as-card`, a change is
 * an `as-status-badge`, the line is that of the charts.
 *
 * Every part of a tile has a fixed height, whether it has something to say or not: nothing moves while
 * it loads, after an error and without a comparison.
 */
export const asKpisShortcuts = defineShortcuts({
  "as-kpis": "[container-type:inline-size] flex flex-col min-w-0",
  // What is compared, and the currency. Where the currency can stand in a line of its own, the room below
  // is that between the tiles.
  "as-kpis-head": {
    "": "flex flex-wrap items-center justify-between gap-x-$m gap-y-$xs min-h-fingertip-m mb-$m",
    [whenCoarse]: "min-h-fingertip-l",
    [wider(TILES_WIDE)]: "mb-$xs",
    [narrower(PHONE)]: "mb-$s",
  },
  "as-kpis-period": {
    "": "m-0 min-w-0 text-callout text-current/70 [&>b]:font-600 [&>b]:text-current",
    [narrower(PHONE)]: "basis-full min-h-[2lh]",
  },
  // Around the tiles and what stands over them after an error.
  "as-kpis-body": "relative min-w-0",
  // All in one line, equally wide. Where that is too narrow two in a line, and a last odd one takes
  // both places.
  "as-kpis-tiles": {
    "": "grid gap-$m [grid-auto-flow:column] [grid-auto-columns:minmax(0,1fr)]",
    [narrower(TILES_WIDE)]: "[grid-auto-flow:row]",
    [`${wider(TILES_NARROW)}${narrower(TILES_WIDE)}`]:
      "grid-cols-2 [&>:last-child:nth-child(odd)]:col-span-2",
    [narrower(PHONE)]: "gap-$s",
    // They keep the height for the error.
    "[&:has(+.as-kpis-error)]:": "invisible",
  },
  // Old numbers while new ones come.
  "as-kpis-busy": "[&_.as-kpi>*]:opacity-60",
  "as-kpis-error":
    "absolute inset-0 flex flex-wrap items-center justify-center content-center gap-x-$s gap-y-$xs text-center",

  "as-kpi": {
    "": "relative flex flex-col min-w-0 m-0 [font:inherit] text-left overflow-hidden [outline-style:none]",
    "[button&]:": "cursor-pointer",
    // Without the frame a button would have that of the browser.
    "[&:where(.as-no-card,.as-no-card_*)]:":
      "p-0 border-0 bg-transparent text-inherit overflow-visible",
    [`[button&:not([aria-pressed=true])]:${whenHover}`]: "border-primary-500/50",
    // The accent without its scope: that would colour the ground and the text as well.
    "aria-[pressed=true]:": `border-primary-500 after:scope-primary ${chosenStrip} after:inset-x-0 after:bottom-0 after:h-[0.2em]`,
    "focus-visible:": "outline-2 [outline-style:solid] outline-primary-500 outline-offset-2",
  },
  "as-kpi-label": "flex items-baseline justify-between gap-$s min-w-0 text-body",
  "as-kpi-name": "min-w-0 truncate font-500",
  // "all currencies" gives way to the name, "EUR" does not. The factor is so high because the name
  // shows "…" as soon as it shrinks by a part of a pixel.
  "as-kpi-ref":
    "[flex-shrink:1000000] min-w-[2.1em] truncate text-end text-callout text-current/70",
  // A long number gets smaller before it is cut: `--as-kpi-chars` is the length of its text.
  "as-kpi-amount": "flex items-center [container-type:inline-size] h-[2.8em]",
  "as-kpi-amount-text":
    "as-digits block text-[length:min(2em,calc(100cqi/(var(--as-kpi-chars,8)*0.6)))] leading-none font-600 tracking-[-0.02em] whitespace-nowrap",
  "as-kpi-change": {
    "": "flex items-center gap-x-$s h-[1.9em] min-w-0 text-callout [&>.as-status-badge]:shrink-0 [&>.as-status-badge]:as-digits",
    [narrower(PHONE)]: "flex-col items-start gap-y-[0.25em] h-[3.6em]",
  },
  "as-kpi-note": "min-w-0 max-w-full truncate text-current/70 tabular-nums",
  // The months that are over; `as-chart-lines`, `as-chart-line` and `as-chart-dot` are in it.
  "as-kpi-line": { ...pageColor, "": `block relative h-[2.8em] mt-$m mb-$xs ${pageColor[""]}` },
  // Down to zero, so that the height of the line says something.
  "as-kpi-area": {
    "": "scope-primary [stroke:none] [fill:rgb(var(--scope-color-600)/0.09)] dark:[fill:rgb(var(--scope-color-400)/0.14)]",
    [whenForcedColors]: "[fill:none]",
  },
  // In the place of what has not come yet.
  "as-kpi-bone": {
    "": "as-window-skeleton-row block rounded-base",
    // Instead of a name: as high as its line.
    "[.as-kpi-name>&]:": "w-[6em] max-w-full h-[1lh]",
    "[.as-kpi-amount>&]:": "w-[7em] max-w-full h-[2em]",
    "[.as-kpi-change>&]:": "w-[9em] max-w-full h-[1.3em]",
    "[.as-kpi-line>&]:": "size-full",
  },
});
