import { defineShortcuts, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { focusRing, scrollbarHidden, switchBtn } from "./_shared";

const whenForcedColors = "[@media(forced-colors:active)]:";
/** By the width of the chart, not of the screen: two of them may stand side by side. */
const wider = (em: number) => `[@container(min-width:${em}em)]:`;

/** The strip that marks a chosen point also without its colour; each drawing says at which edge. */
const chosenStrip = `after:content-[''] after:absolute after:bg-current-hl ${whenForcedColors}after:bg-[Highlight] ${whenForcedColors}after:[forced-color-adjust:none] after:[print-color-adjust:exact]`;

/**
 * `<AsChart>` with `<AsChartBars>` and `<AsChartColumns>`, all of it HTML.
 *
 * - The place of a point comes in percent of the axis: `--as-chart-start` and `--as-chart-share`
 *   (its length), `--as-chart-place` for zero and the ticks.
 * - The drawing is `--as-chart-height` high; in a box with a height it takes what the head leaves.
 */
export const asChartShortcuts = defineShortcuts({
  "as-chart":
    "[container-type:inline-size] flex flex-col gap-$xs w-full h-full min-w-0 min-h-0 m-0",

  // On a narrow chart the value has the second line for itself, also while it is empty.
  "as-chart-head": "text-body flex flex-wrap items-center gap-x-$m gap-y-$xxs shrink-0",
  // As high as the switch beside it, which may come with the first points.
  "as-chart-title": {
    "": "inline-flex items-center min-h-fingertip-m min-w-0 font-600 break-words",
    [whenCoarse]: "min-h-fingertip-l",
  },
  // Its width does not depend on its text, so nothing moves when the pointer does.
  "as-chart-value": {
    "": "order-last basis-full flex items-baseline gap-$xs min-w-0 min-h-[1lh] text-callout",
    [wider(36)]: "order-none basis-[12em] grow",
  },
  "as-chart-value-name": "min-w-0 truncate text-current/70",
  "as-chart-value-amount": "shrink-0 font-600 tabular-nums",
  "as-chart-refs": `as-sorter-segment ml-auto max-w-full overflow-x-auto ${scrollbarHidden}`,
  "as-chart-ref": { ...switchBtn, "": "as-sorter-segment-btn h-fingertip-s shrink-0" },

  // On a touch screen it grows with its bars, as nothing should scroll inside of the page. The empty
  // `::before` in the same cell keeps the height for fewer of them.
  "as-chart-body": {
    "": "grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] [&>*]:[grid-area:1/1] flex-[1_1_var(--as-chart-height,18em)] min-h-0",
    [whenCoarse]: "basis-auto",
    [`${whenCoarse}before:`]:
      "content-[''] [grid-area:1/1] h-[var(--as-chart-height,18em)] min-h-0",
  },
  // Old points while new ones come.
  "as-chart-busy": "opacity-60",
  "as-chart-loading": "as-window-skeleton-row rounded-base",
  "as-chart-note":
    "flex flex-wrap items-center justify-center content-center gap-x-$s gap-y-$xs text-center",

  // ── Both drawings ─────────────────────────────────────────
  // Pale it still has 3:1 against the page, in the light and in the dark.
  "as-chart-fill": {
    "": "scope-primary absolute bg-scope-color-600 dark:bg-scope-color-400 [print-color-adjust:exact] transition-[width,height,left,bottom,opacity] duration-200 motion-reduce:transition-none",
    "[[data-chosen]_[aria-selected=false]:not([data-rest])_&]:": "opacity-75 dark:opacity-65",
    "[[data-rest]_&]:": "scope-neutral",
    [whenForcedColors]: "[forced-color-adjust:none] bg-[CanvasText]",
    [`${whenForcedColors}[[aria-selected=true]_&]:`]: "bg-[Highlight]",
  },
  "as-chart-point": {
    // Not `outline-none`: it leaves a transparent outline, which forced colours draw at each point.
    "": "scope-primary relative m-0 p-0 border-0 bg-transparent [font:inherit] text-inherit text-left [outline-style:none] cursor-pointer",
    "aria-[disabled=true]:": "cursor-default",
    [`${whenHover}`]: "bg-current-hl/10",
    "aria-[selected=true]:": `bg-current-hl/10 ${chosenStrip}`,
    "focus-visible:": `z-[1] ${focusRing}`,
  },

  // ── Bars ──────────────────────────────────────────────────
  // A row is as high as a fingertip where there is room. All rows share the three columns.
  "as-chart-bars": {
    "": "grid min-h-0 overflow-y-auto content-start grid-cols-[fit-content(38%)_minmax(4em,1fr)_auto] auto-rows-[minmax(var(--v-fingertip-xs),var(--v-fingertip-m))]",
    [whenCoarse]: "auto-rows-[minmax(var(--v-fingertip-s),var(--v-fingertip-m))]",
  },
  "as-chart-bar": {
    "": "grid col-span-3 grid-cols-subgrid items-center min-h-0 focus-visible:[outline-offset:-0.2em]",
    "aria-[selected=true]:": "font-600 after:left-0 after:inset-y-0 after:w-[0.2em]",
  },
  // One long name takes two lines; in full it stands in the head.
  "as-chart-bar-name": "pl-$s pr-$s line-clamp-2 break-words [hyphens:auto] leading-tight",
  "as-chart-bar-name-empty": "italic text-current/70",
  "as-chart-bar-track": {
    "": "relative self-stretch",
    // The zero line, through all rows.
    "before:":
      "scope-neutral content-[''] absolute inset-y-0 left-[var(--as-chart-zero,0%)] border-l-1 border-scope-color-500",
  },
  "as-chart-bar-fill": {
    "": "top-1/2 -translate-y-1/2 h-[62%] max-h-[1.4em] left-[var(--as-chart-start)] w-[var(--as-chart-share)] min-w-[0.15em] rounded-r-[0.3em]",
    "[&[data-negative]]:": "rounded-r-0 rounded-l-[0.3em]",
  },
  "as-chart-bar-amount": "pl-$m pr-$s text-right tabular-nums whitespace-nowrap",

  // ── Columns ───────────────────────────────────────────────
  "as-chart-columns":
    "grid min-h-0 grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-$s gap-y-$xs pt-$s",
  // All texts in one cell: it is as wide as the longest.
  "as-chart-ticks": "grid min-h-0 text-callout text-current/65 tabular-nums text-right",
  "as-chart-tick-text":
    "[grid-area:1/1] self-end relative bottom-[var(--as-chart-place)] translate-y-1/2 leading-none whitespace-nowrap",
  "as-chart-plot": "relative min-h-0 min-w-0",
  "as-chart-tick-line": {
    "": "absolute inset-x-0 bottom-[var(--as-chart-place)] border-t-1 pointer-events-none",
    "[&[data-zero]]:": "scope-neutral border-scope-color-500",
  },
  // A finger slides over them to the side; up and down it scrolls the page.
  "as-chart-points":
    "absolute inset-0 grid grid-flow-col [grid-auto-columns:minmax(0,1fr)] touch-pan-y select-none",
  "as-chart-column": {
    "aria-[selected=true]:": "after:inset-x-0 after:top-full after:h-[0.2em]",
  },
  "as-chart-column-fill": {
    "": "left-1/2 -translate-x-1/2 w-[76%] max-w-[3em] bottom-[var(--as-chart-start)] h-[var(--as-chart-share)] min-h-[0.15em] rounded-t-[min(0.3em,35%)]",
    "[&[data-negative]]:": "rounded-t-0 rounded-b-[min(0.3em,35%)]",
  },
  // First and last always, the others where the chart is wide enough for their texts.
  "as-chart-names": "col-start-2 relative h-[1lh] text-callout text-current/70 whitespace-nowrap",
  "as-chart-name": {
    "": "absolute top-0 left-[var(--as-chart-at)] -translate-x-1/2",
    // Below its column, but never past the edge of the chart.
    "[&[data-edge=start]]:":
      "left-0 translate-x-0 text-center min-w-max w-[calc(2*var(--as-chart-at))]",
    "[&[data-edge=end]]:":
      "left-auto right-0 translate-x-0 text-center min-w-max w-[calc(2*(100%-var(--as-chart-at)))]",
    "[&[data-rank='2']]:": "hidden",
    "[&[data-rank='3']]:": "hidden",
    [`${wider(25)}[:not([data-long])>&[data-rank='2']]:`]: "block",
    [`${wider(30)}[[data-long]>&[data-rank='2']]:`]: "block",
    [`${wider(44)}[:not([data-long])>&[data-rank='3']]:`]: "block",
    [`${wider(56)}[[data-long]>&[data-rank='3']]:`]: "block",
  },
});
