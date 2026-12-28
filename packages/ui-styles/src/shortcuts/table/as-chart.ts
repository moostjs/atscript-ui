import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse, whenForcedColors } from "../form/_shared";
import { chosenStrip, focusRing, holdable, narrower, noOutline, pageColor, wider } from "./_shared";

/** From this width on the text about a point is one line, below it the name stands above the amount. */
const HEAD_WIDE = 30;

/** From this width on the legend stands beside the ring, below it the ring is above. */
const PIE_WIDE = 30;

/**
 * Below this width, such as with large text on a small phone, a name beside its bar and its amount
 * would be nothing but "…": it has a line of its own above them.
 */
const NAME_ABOVE = 16;
/** The height of such a row. */
const TWO_LINES = "3.4em";

/** The title of a chart in one element with another one whose title is a button, or of that one. */
const besideButton = "[:has(>.as-chart_.as-chart-title-btn)>.as-chart_&]:";

/** Filled in the forced colours of the system: text for the points, its mark for the chosen one. */
const forcedFill = {
  [whenForcedColors]: "[forced-color-adjust:none] bg-[CanvasText]",
  [`${whenForcedColors}[[aria-selected=true]_&]:`]: "bg-[Highlight]",
};

/** Pale, it still has 3:1 against the page, in the light and in the dark. */
const pale = "opacity-75 dark:opacity-65";

/**
 * The colours of the slices: steps of the primary scope, the largest slice with the most contrast.
 * Up to five are far apart, more take all steps. An app gives others as `--as-chart-color-1` … `-8`,
 * each with three numbers as `37 99 235`.
 */
const SLICE_STEPS = {
  few: { light: [800, 600, 500, 400, 300], dark: [200, 300, 400, 500, 700] },
  many: {
    light: [900, 800, 700, 600, 500, 400, 300, 200],
    dark: [50, 100, 200, 300, 400, 500, 600, 700],
  },
};

function sliceColors(): Record<string, string> {
  const rules: Record<string, string> = {};
  for (const [amount, { light, dark }] of Object.entries(SLICE_STEPS)) {
    const inside = amount === "many" ? "[data-many]_" : "";
    for (const [i, step] of light.entries()) {
      const color = (n: number) =>
        `[--as-chart-color:var(--as-chart-color-${i + 1},var(--scope-color-${n}))]`;
      const slot = `[${inside}&[data-slot='${i + 1}']]:`;
      rules[slot] = color(step);
      rules[`dark:${slot}`] = color(dark[i]!);
    }
  }
  return rules;
}

/**
 * `<AsChart>` with `<AsChartBars>`, `<AsChartColumns>`, `<AsChartLine>` and `<AsChartPie>`. All of it
 * is HTML but the line, the trend and the slices: those are SVG with a `viewBox` in percent.
 *
 * - The place of a point comes in percent of the axis: `--as-chart-start` and `--as-chart-share`
 *   (its length), `--as-chart-place` for zero and the ticks.
 * - It stands also where no `layer-*` is around it and `--current-text` and `--current-bg` are not
 *   set: lines have the colour of the text, slices real gaps, and `pageColor` is what is behind.
 * - The drawing is `--as-chart-height` high; in a box with a height it takes what the head leaves.
 */
export const asChartShortcuts = defineShortcuts({
  "as-chart": "[container-type:inline-size] flex flex-col gap-$s w-full h-full min-w-0 min-h-0 m-0",

  // Two lines: the title with the currencies, and the tools of the app with the text about a point.
  // So the drawings of two charts beside each other begin at the same height, whatever the tools are.
  // An empty item without a height parts the lines. The currencies never go to a line of their own:
  // it would be gone when a filter leaves one of them. Rather the title takes two lines.
  "as-chart-head": {
    "": "text-body flex flex-wrap items-center gap-x-$s shrink-0",
    "before:": "content-[''] order-1 basis-full",
    "[&>.as-segment]:": "max-w-[calc(100%-6.7em)]",
  },
  // As high as the switch beside it, which may come with the first points, and go with a filter.
  // Below key figures there is none, as theirs is for the charts too: the line is as high as its text.
  // With a finger, and beside a chart whose title is a button, it is as high as that one: the drawings
  // begin at one height.
  "as-chart-title": {
    "": "flex-1 inline-flex items-center min-h-fingertip-m min-w-[6em] leading-tight font-600 break-words",
    [whenCoarse]: "min-h-fingertip-l",
    "[.as-kpis~*_&:not(:has(~.as-segment))]:": "min-h-0",
    [`${whenCoarse}${besideButton}`]: "min-h-fingertip-xl",
  },
  // The title as a button, with a menu. Its text stands where that of a plain title does: the padding
  // is outside of it, and takes no room. The chevron is always there, as a finger has no hover.
  "as-chart-title-btn": {
    "": `inline-flex items-center gap-$xs min-w-0 -ms-$s -my-$xs px-$s py-$xs border-0 rounded-base bg-transparent [font:inherit] leading-tight text-current text-start cursor-pointer ${noOutline}`,
    [whenHover]: "bg-current-hl/10",
    "aria-[expanded=true]:": "bg-current-hl/10",
    "focus-visible:": `scope-primary ${focusRing}`,
    [whenCoarse]: "min-h-fingertip-xl my-0",
  },
  "as-chart-title-text": "min-w-0 break-words",
  "as-chart-title-chevron": "text-[1.1em] text-current/65 shrink-0",
  // The title and "only the last 12", which goes into the next line where there is no room beside it.
  // The dot stands in the gap between the two. There is none before the first of a line: the dot is
  // past the edge then, and cut off.
  "as-chart-title-noted":
    "[--as-chart-title-gap:0.9em] flex flex-wrap gap-x-[var(--as-chart-title-gap)] min-w-0 [overflow-x:clip]",
  "as-chart-title-note": {
    "": "relative font-400 text-current/70",
    "[&>[aria-hidden]]:":
      "absolute [inset-inline-end:100%] w-[var(--as-chart-title-gap)] text-center",
  },
  "as-chart-tools": "order-1 flex flex-wrap items-center gap-$s min-w-0 max-w-full mt-$xs",
  // The trend and the value of a point. Always there, so nothing moves with the pointer.
  "as-chart-sub": {
    "": "order-1 basis-full flex items-center gap-$m min-w-0 h-[1.5em] mt-$xs text-callout",
    [wider(HEAD_WIDE)]: "basis-[10em] grow",
    // A narrow chart has less room. Without tools it moves into the gap above the drawing, with tools
    // the value stands beside them and the trend below.
    [narrower(HEAD_WIDE)]: "-mb-$s",
    [`${narrower(HEAD_WIDE)}[.as-chart-tools~&]:`]: "contents",
    // Our bars and legends have all names and amounts themselves.
    [`${narrower(HEAD_WIDE)}[.as-chart:has(>.as-chart-body:is([data-type=bars],[data-type=donut],[data-type=pie]):not([data-own]))_&]:`]:
      "hidden",
  },
  "as-chart-value": {
    "": "flex items-baseline gap-$xs min-w-0 ml-auto",
    // The name above the amount, together as high as the tools.
    [`${narrower(HEAD_WIDE)}[.as-chart-tools~*>&]:`]:
      "order-1 flex-[1_1_6.5em] flex-col items-end justify-center gap-0 h-[2.6em] mt-$xs",
  },
  "as-chart-value-name": "min-w-0 max-w-full truncate text-current/70",
  "as-chart-value-amount": "as-digits shrink-0 font-600",
  "as-chart-trend": {
    "": "flex items-center gap-$xs min-w-0 shrink-0 text-current/70 tabular-nums whitespace-nowrap",
    // In the gap above the drawing it would sit on the top number of the axis.
    [narrower(HEAD_WIDE)]: "relative bottom-[0.45em]",
    // No room for both.
    [`${narrower(48)}[&:has(+_.as-chart-value:not(:empty))]:`]: "hidden",
    [`${narrower(HEAD_WIDE)}[.as-chart-tools~*>&]:`]:
      "!flex order-2 basis-full bottom-0 h-[2em] pt-[0.5em]",
  },
  // A piece of the dashed line, so that the text and the line are seen as one.
  "as-chart-trend-key": `shrink-0 w-[1.9em] h-0 border-0 border-t-[0.15em] border-dashed [border-top-color:currentcolor] ${whenForcedColors}border-[CanvasText]`,

  // Few bars take less than the height of a drawing: that of the most rows there were
  // (`--as-chart-rows`), so that a filter moves nothing. Beside a higher chart it is stretched to that.
  // On a touch screen it grows with its bars, as nothing should scroll inside of the page. The empty
  // `::before` in the same cell keeps the height for fewer of them.
  "as-chart-body": {
    "": "[--as-chart-basis:min(var(--as-chart-height,18em),calc(var(--as-chart-rows,99)*var(--as-chart-row,var(--v-fingertip-m))))] grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] [&>*]:[grid-area:1/1] flex-[1_1_var(--as-chart-basis)] min-h-0",
    [`${narrower(NAME_ABOVE)}[&[data-type=bars]]:`]: `[--as-chart-row:${TWO_LINES}]`,
    [whenCoarse]: "basis-auto",
    [`${whenCoarse}before:`]: "content-[''] [grid-area:1/1] h-[var(--as-chart-basis)] min-h-0",
    // A ring above its legend needs more, from the first load on.
    [`${narrower(PIE_WIDE)}[&:is([data-type=donut],[data-type=pie])]:`]:
      "[--as-chart-basis:max(var(--as-chart-height,18em),27em)]",
    [`${whenCoarse}${narrower(PIE_WIDE)}[&:is([data-type=donut],[data-type=pie])]:`]:
      "[--as-chart-basis:max(var(--as-chart-height,18em),29em)]",
    // Below the tools the trend has a line of its own: the drawing gives the room for it.
    [`${narrower(HEAD_WIDE)}[.as-chart:has(.as-chart-tools~*>.as-chart-trend)_&]:`]:
      "[--as-chart-basis:calc(var(--as-chart-height,18em)-1.77em)]",
    // The text in place of the drawing may need more than that.
    "[&:has(>.as-chart-note)]:": "min-h-fit",
  },
  // Old points while new ones come.
  "as-chart-busy": "opacity-60",
  "as-chart-loading": "as-window-skeleton-row rounded-base",
  "as-chart-note":
    "flex flex-wrap items-center justify-center content-center gap-x-$s gap-y-$xs text-center",

  // ── Both drawings ─────────────────────────────────────────
  "as-chart-fill": {
    "": "scope-primary absolute bg-scope-color-600 dark:bg-scope-color-400 [print-color-adjust:exact] transition-[width,height,left,bottom,opacity] duration-200 motion-reduce:transition-none",
    "[[data-chosen]_[aria-selected=false]:not([data-rest])_&]:": pale,
    "[[data-rest]_&]:": "scope-neutral",
    ...forcedFill,
  },
  "as-chart-point": {
    // Not `outline-none`: it leaves a transparent outline, which forced colours draw at each point.
    "": "scope-primary relative m-0 p-0 border-0 bg-transparent [font:inherit] text-inherit text-left [outline-style:none] cursor-pointer",
    "aria-[disabled=true]:": "cursor-default",
    // A long tap shows the whole name.
    [whenCoarse]: holdable,
    [whenHover]: "bg-current-hl/10",
    "aria-[selected=true]:": `bg-current-hl/10 ${chosenStrip}`,
    "focus-visible:": `z-[1] ${focusRing}`,
  },

  // ── Bars ──────────────────────────────────────────────────
  // A row is as high as a fingertip where there is room. All rows share the three columns. The names
  // take what they need, up to their `max-w`, and leave the bars a quarter of the chart.
  "as-chart-bars": {
    "": "grid min-h-0 overflow-y-auto content-start grid-cols-[minmax(0,max-content)_minmax(25%,1fr)_auto] auto-rows-[minmax(var(--v-fingertip-xs),var(--v-fingertip-m))]",
    [whenCoarse]: "auto-rows-[minmax(var(--v-fingertip-s),var(--v-fingertip-m))]",
    [narrower(NAME_ABOVE)]: `!grid-cols-[minmax(0,0)_minmax(0,1fr)_auto] !auto-rows-[${TWO_LINES}]`,
  },
  "as-chart-bar": {
    "": "grid col-span-3 grid-cols-subgrid items-center min-h-0 focus-visible:[outline-offset:-0.2em]",
    "aria-[selected=true]:": "font-600 after:left-0 after:inset-y-0 after:w-[0.2em]",
    [narrower(NAME_ABOVE)]: "grid-rows-[auto_1.2em] content-center gap-y-[0.15em]",
  },
  "as-chart-bar-name": {
    "": "px-$s truncate",
    "[.as-chart-bar>&]:": "max-w-[44cqw]",
    [`${narrower(NAME_ABOVE)}[.as-chart-bar>&]:`]: "!max-w-none col-span-3",
    [`${narrower(NAME_ABOVE)}[.as-chart-legend-row>&]:`]: "col-span-3",
  },
  "as-chart-bar-name-empty": "italic text-current/70",
  "as-chart-bar-track": {
    "": "relative self-stretch",
    [narrower(NAME_ABOVE)]: "col-span-2 ml-$s",
    // The zero line, through all rows.
    "before:":
      "scope-neutral content-[''] absolute inset-y-0 left-[var(--as-chart-zero,0%)] border-l-1 border-scope-color-500",
  },
  "as-chart-bar-fill": {
    "": "top-1/2 -translate-y-1/2 h-[62%] max-h-[1.4em] left-[var(--as-chart-start)] w-[var(--as-chart-share)] min-w-[0.15em] rounded-r-[0.3em]",
    "[&[data-negative]]:": "rounded-r-0 rounded-l-[0.3em]",
  },
  "as-chart-bar-amount": "pl-$m pr-$s text-right as-digits whitespace-nowrap",

  // ── Columns ───────────────────────────────────────────────
  "as-chart-columns":
    "grid min-h-0 grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-$s gap-y-$xs pt-$s",
  // All texts in one cell: it is as wide as the longest.
  "as-chart-ticks": "grid min-h-0 text-callout text-current/65 as-digits text-right",
  "as-chart-tick-text":
    "[grid-area:1/1] self-end relative bottom-[var(--as-chart-place)] translate-y-1/2 leading-none whitespace-nowrap",
  "as-chart-plot": { ...pageColor, "": `relative min-h-0 min-w-0 ${pageColor[""]}` },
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
  // First and last always, the others where the chart is wide enough for their texts. Each has its
  // share of the width: of three less than a third, as the middle one can stand a little to the right.
  "as-chart-names": "col-start-2 relative h-[1lh] text-callout text-current/70 whitespace-nowrap",
  "as-chart-name": {
    "": "absolute top-0 left-[var(--as-chart-at)] -translate-x-1/2 max-w-1/2 truncate",
    // Below its column, but never past the edge of the chart.
    "[&[data-edge=start]]:":
      "left-0 translate-x-0 text-center w-max min-w-[calc(2*var(--as-chart-at))]",
    "[&[data-edge=end]]:":
      "left-auto right-0 translate-x-0 text-center w-max min-w-[calc(2*(100%-var(--as-chart-at)))]",
    "[&[data-rank='2']]:": "hidden",
    "[&[data-rank='3']]:": "hidden",
    [`${wider(25)}[:not([data-long])>&[data-rank='2']]:`]: "block",
    [`${wider(30)}[[data-long]>&[data-rank='2']]:`]: "block",
    [`${wider(44)}[:not([data-long])>&[data-rank='3']]:`]: "block",
    [`${wider(56)}[[data-long]>&[data-rank='3']]:`]: "block",
    [`${wider(25)}${narrower(44)}[:not([data-long])>&]:`]: "max-w-[32%]",
    [`${wider(30)}${narrower(56)}[[data-long]>&]:`]: "max-w-[32%]",
    [`${wider(44)}[:not([data-long])>&]:`]: "max-w-1/5",
    [`${wider(56)}[[data-long]>&]:`]: "max-w-1/5",
  },

  // ── Line, in the plot of the columns ──────────────────────
  "as-chart-lines":
    "absolute inset-0 size-full overflow-visible pointer-events-none [&_path]:[vector-effect:non-scaling-stroke]",
  "as-chart-line": {
    "": "scope-primary fill-none [stroke:rgb(var(--scope-color-600))] dark:[stroke:rgb(var(--scope-color-400))] [stroke-width:0.16em] [stroke-linecap:round] [stroke-linejoin:round]",
    // Only the chosen dot stays strong.
    "[&[data-pale]]:": pale,
    [whenForcedColors]: "[stroke:CanvasText]",
  },
  // A ring in the colour of the page parts it from the line. All are drawn up to 24 points.
  "as-chart-dot": {
    "": "scope-primary absolute left-1/2 top-[var(--as-chart-y)] -translate-1/2 size-[0.6em] rounded-full bg-scope-color-600 dark:bg-scope-color-400 [box-shadow:0_0_0_0.15em_rgb(var(--as-chart-page))] [print-color-adjust:exact] transition-[top,transform,opacity] duration-200 motion-reduce:transition-none",
    // Weaker than the rules below, which show it.
    "[&:where([data-hidden])]:": "opacity-0",
    // As pale as the line, but not transparent: the line would shine through.
    "[[data-chosen]_[aria-selected=false]_&]:":
      "bg-[color-mix(in_srgb,rgb(var(--scope-color-600))_75%,rgb(var(--as-chart-page)))] dark:bg-[color-mix(in_srgb,rgb(var(--scope-color-400))_65%,rgb(var(--as-chart-page)))]",
    [`${whenCanHover}[[role=option]:hover_&]:`]: "opacity-100 scale-150",
    "[[role=option]:focus-visible_&]:": "opacity-100 scale-150",
    "[[aria-selected=true]_&]:": "opacity-100 scale-150",
    ...forcedFill,
  },

  // ── Trend, over a line or over columns ────────────────────
  // Dashed, in the colour of text: grid and zero line are thin and solid, data have the accent.
  // Over columns an edge in the colour of the page keeps it apart from them.
  "as-chart-trend-edge": `fill-none [stroke:rgb(var(--as-chart-page))] [stroke-width:0.38em] opacity-85 ${whenForcedColors}[stroke:Canvas]`,
  "as-chart-trend-line": `fill-none [stroke:currentcolor] [stroke-width:0.15em] [stroke-dasharray:0.5em_0.35em] ${whenForcedColors}[stroke:CanvasText]`,

  // ── Donut and pie ─────────────────────────────────────────
  "as-chart-pie": {
    "": "grid min-h-0 gap-y-$xs grid-cols-[minmax(0,1fr)] grid-rows-[minmax(6em,1fr)_minmax(0,auto)]",
    [whenCoarse]: "grid-rows-[minmax(13em,1fr)_minmax(0,auto)]",
    [`${whenCoarse}${wider(PIE_WIDE)}`]: "grid-rows-[minmax(0,1fr)]",
    [wider(PIE_WIDE)]: "gap-x-$l grid-cols-[minmax(0,2fr)_minmax(0,3fr)] grid-rows-[minmax(0,1fr)]",
  },
  // The ring is as large as the shorter side allows, and the text in the hole goes by that.
  "as-chart-ring":
    "[container-type:size] grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] min-h-0 min-w-0 [&>*]:[grid-area:1/1]",
  "as-chart-slices": "place-self-center size-[92%] overflow-visible",
  // The same on a slice and on its mark in the legend.
  "as-chart-color": {
    "": "scope-primary",
    ...sliceColors(),
    // A single one is no step of anything: the colour of the bars.
    "[&[data-only]]:":
      "[--as-chart-color:var(--scope-color-600)] dark:[--as-chart-color:var(--scope-color-400)]",
    "[&[data-rest]]:": "scope-neutral [--as-chart-color:var(--scope-color-500)]",
  },
  "as-chart-slice": {
    // The gap is one of the path. The unseen edge fills it for the pointer.
    "": "[fill:rgb(var(--as-chart-color))] [stroke:transparent] [stroke-width:0.16em] [vector-effect:non-scaling-stroke] [stroke-linejoin:round] cursor-pointer [transform-origin:center] transition-[transform,opacity] duration-200 motion-reduce:transition-none",
    "[&[data-fixed]]:": "cursor-default",
    "[[data-chosen]_&:not([data-on])]:": "opacity-50",
    "[&[data-on]]:": "[transform:scale(1.05)]",
    [whenForcedColors]: "[fill:CanvasText]",
    [`${whenForcedColors}[&[data-on]]:`]: "[fill:Highlight]",
  },
  "as-chart-hole":
    "self-center justify-self-center flex flex-col items-center max-w-[54cqmin] text-center pointer-events-none",
  "as-chart-hole-name": "max-w-full truncate text-callout text-current/70",
  // As large as its length allows (`--as-chart-chars`), at most as large as the names of the page.
  "as-chart-hole-amount":
    "text-[length:min(1.4em,calc(54cqmin/(var(--as-chart-chars)*0.62)))] font-600 as-digits whitespace-nowrap leading-tight",

  "as-chart-legend": {
    "": "grid min-h-0 overflow-y-auto [align-content:safe_center] grid-cols-[auto_minmax(0,1fr)_auto_auto] auto-rows-[minmax(var(--v-fingertip-xs),var(--v-fingertip-m))]",
    [whenCoarse]: "auto-rows-[minmax(var(--v-fingertip-s),var(--v-fingertip-m))]",
    [narrower(NAME_ABOVE)]: `!auto-rows-[${TWO_LINES}]`,
  },
  "as-chart-legend-row": {
    "": "grid col-span-4 grid-cols-subgrid items-center min-h-0 focus-visible:[outline-offset:-0.2em]",
    // The slice of this row is under the pointer.
    "[&[data-on]]:": "bg-current-hl/10",
    "aria-[selected=true]:": "after:left-0 after:inset-y-0 after:w-[0.2em]",
    [narrower(NAME_ABOVE)]: "content-center",
  },
  "as-chart-swatch": `ml-$s size-[0.8em] rounded-[0.2em] bg-[rgb(var(--as-chart-color))] [print-color-adjust:exact] ${whenForcedColors}[forced-color-adjust:none] ${whenForcedColors}bg-[CanvasText]`,
  "as-chart-legend-name": {
    "": "as-chart-bar-name",
    // Bold here alone: a wider amount would move the others.
    "[[aria-selected=true]_&]:": "font-600",
  },
  "as-chart-legend-part": {
    "": "pl-$s text-right as-digits whitespace-nowrap text-current/70",
    // Below the mark: the amount needs the room.
    [narrower(NAME_ABOVE)]: "col-start-1 col-span-3",
  },
  "as-chart-legend-amount": {
    "": "as-chart-bar-amount",
    [narrower(NAME_ABOVE)]: "!pl-$xs",
  },
});
