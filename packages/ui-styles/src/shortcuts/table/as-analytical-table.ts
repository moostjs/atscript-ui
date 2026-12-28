import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { focusRing, holdable } from "./_shared";

/**
 * One level below the name of the group: the toggle before it and the gap, 1.25em and `$xs`, count
 * too. On a phone right below the name, for the room.
 */
const rowIndent =
  "pl-[calc(2.632em_+_var(--as-group-level,0)*var(--as-group-indent))] max-sm:pl-[calc(2.632em_+_(var(--as-group-level,0)_-_1)*var(--as-group-indent))]";

/**
 * `<AsAnalyticalTable>`: an `as-table` with groups in levels and a line of totals.
 *
 * - The columns take the width of their content (`table-auto`): an amount is never cut.
 * - The first column, the header and the totals are sticky, so each has a background of its own.
 * - Each row has its level in `--as-group-level` (0 = top), for the indent.
 */
export const asAnalyticalTableShortcuts = defineShortcuts({
  // Fills a flex column, or a plain box with a height. On a page without one it is as high as its content.
  "as-analytical-table-wrap": "flex flex-col flex-1 h-full min-h-0 min-w-0 gap-$s",
  // What gets the focus scrolls out from under the sticky cells.
  "as-analytical-table-scroll":
    "scroll-pt-[3em] scroll-pb-[5em] scroll-pl-[12em] sm:scroll-pl-[20em]",

  "as-analytical-table": {
    // Collapsed borders do not move with sticky cells.
    "[&.as-table]:":
      "table-auto border-separate border-spacing-0 [--as-group-indent:1.6em] max-sm:[--as-group-indent:0.9em]",
    // The focus ring of a button is as large as its cell.
    "[&_:is(th,td)]:": "align-top !overflow-visible",
    // One line, beside the button that brings the usual totals.
    "[&_thead_th]:": "align-middle",
    // The sticky first cell takes the color of its row.
    "[&_:is(thead,tfoot)_tr]:": "bg-inherit",
    // The color of the page, which the primary scope of the table would tint in dark mode.
    "[&_tbody_tr]:": "scope-neutral layer-0",
    // The line between two rows is that of the lower one: a sticky cell paints over the one before
    // it, and with rows that are no whole pixels high it would take a line at its end away.
    "[&_tbody_tr>*]:": "border-b-0",
    "[&_tbody_tr+tr>*]:": "border-t-1",
    "[&_:is(button,a):focus-visible]:": focusRing,
    [`${whenCoarse}[&_thead_button]:`]: `min-h-fingertip-s ${holdable}`,
  },

  // The first cell of a row. Usual names on three levels fit into its least width, so that the
  // numbers stay where they are when a group opens. A phone has no room for that.
  "as-analytical-table-group": {
    "": "!sticky left-0 z-[1] bg-inherit border-r-1 sm:min-w-[18em]",
    "[:is(tbody,tfoot)_&]:":
      "!p-0 [font-weight:inherit!important] !text-current !tracking-normal !select-auto",
    // Single rows have several texts here. It is as wide before any is open: nothing moves then.
    "[.as-analytical-table-inside_&]:": "sm:w-full",
  },
  // Its content: a button, or a plain box where there is nothing to open.
  "as-analytical-table-group-label": {
    "": "relative flex items-start gap-$xs w-full min-h-fingertip-xs m-0 py-$s pr-$m pl-[calc(1em_+_var(--as-group-level,0)*var(--as-group-indent))] border-0 bg-transparent [font:inherit] text-inherit text-left",
    // A button, or a link to a page.
    "[:is(button,a)&]:": "scope-primary cursor-pointer outline-none decoration-none",
    [`${whenHover}[button&]:`]: "text-current-hl",
    // It fills its cell, whose edges the sticky cells and the scroll box cover: a ring inside.
    "[:is(button,a)&]:focus-visible:": "text-current-hl [outline-offset:-0.2em]",
    [whenCoarse]: "min-h-fingertip-m",
  },
  // Wraps instead of cutting a long name.
  "as-analytical-table-group-text":
    "min-w-[4em] max-w-[24em] max-sm:max-w-[9.5em] whitespace-normal break-words",
  "as-analytical-table-group-empty": "italic text-current/70",
  // The name of a group that leads to another page.
  "as-analytical-table-group-link": {
    "": "text-current-hl",
    [`${whenCanHover}[a:hover_&]:`]: "underline",
  },
  // As high as a line, so it stands beside the first line of a long name.
  "as-analytical-table-toggle":
    "inline-flex shrink-0 items-center justify-center w-[1.25em] h-[1lh] text-current/65",
  // The top level, where there are more levels.
  "as-analytical-table-row-top": "font-600",

  // One value; with several currencies one below the other. An empty one keeps its line.
  "as-analytical-table-line": "block min-h-[1lh]",

  "as-analytical-table-head-number": "!text-right",
  // The label of a total is its name, which is cut, and its function, which always shows.
  "as-th-label-total": "inline-flex items-baseline gap-[0.35em] min-w-0",
  "as-th-label-name": {
    "[.as-th-label-total_&]:": "max-w-[15em] max-sm:max-w-[8.5em] overflow-hidden text-ellipsis",
  },
  "as-th-label-fn": "font-400 text-current/70 shrink-0",

  "as-analytical-table-total": {
    "": "sticky bottom-0 z-[2] layer-1 font-600",
    "[&_:is(th,td)]:": "border-t-1 border-b-0 text-current",
    // Too many lines would cover the groups; on a phone (`phone`) three do.
    "[&[data-tall=always]]:": "static",
    "[&[data-tall=phone]]:": "max-sm:static",
  },
  "as-analytical-table-head": { "[.as-analytical-table_&]:": "z-[2]" },

  // A row about a level: more groups, or why they are missing. It stays in view when the table
  // is scrolled sideways.
  "as-analytical-table-note-cell": "!p-0",
  "as-analytical-table-note":
    "sticky left-0 flex flex-wrap items-center gap-x-$s gap-y-$xs w-fit max-w-[85vw] min-h-fingertip-s py-$xs pr-$m pl-[calc(1em_+_var(--as-group-level,0)*var(--as-group-indent))] whitespace-normal font-400",
  // ── The single rows of a group, and the line below them (`group-rows="inside"`) ──
  "as-group-row-line": {
    "[.as-analytical-table_tbody_&]:": "layer-1",
    // Beside the texts, which have their labels above them in the first row.
    "[.as-analytical-table_&>td]:": "sm:align-bottom",
    "[&_.as-analytical-table-note]:": `${rowIndent} max-sm:w-0 max-sm:min-w-[min(100%,85vw)]`,
  },
  // On a phone the texts wrap in the width the column has: they ask for none, or the first open row
  // would push the amounts of all others out of view.
  "as-group-row": `py-$s pr-$m max-sm:pr-$s ${rowIndent} max-sm:w-0 max-sm:min-w-full`,
  // In the same columns in all groups; on a phone below each other, without labels.
  "as-group-row-facts":
    "sm:grid sm:[grid-template-columns:var(--as-group-facts)] gap-x-$m items-baseline",
  "as-group-row-labels":
    "hidden sm:grid [grid-template-columns:var(--as-group-facts)] gap-x-$m items-baseline pb-$xs text-callout text-current/65",
  "as-group-row-label": "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
  "as-group-row-fact": {
    "": "block min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap max-sm:whitespace-normal max-sm:break-words",
    "[&:nth-child(n+3)]:": "text-current/70",
    "[&:nth-child(n+4)]:": "max-sm:hidden",
  },
  // The first one, which opens the row.
  "as-group-row-name": {
    "[:is(a,button)&]:":
      "scope-primary justify-self-start m-0 p-0 border-0 bg-transparent [font:inherit] font-500 text-left text-current-hl decoration-none cursor-pointer outline-none",
    [`${whenCanHover}[:is(a,button)&]:hover:`]: "underline",
    [`${whenCoarse}[:is(a,button)&]:`]: "py-$xs",
  },

  "as-analytical-table-note-icon": "scope-error text-current-hl text-[1.25em] shrink-0",
  "as-analytical-table-note-text": "min-w-0 break-words",
  // The dash of a part that has no totals while the rows are searched.
  "as-no-totals": "text-current/70 cursor-default",
  "as-analytical-table-note-btn": {
    "": "scope-primary c8-flat btn h-fingertip-xs px-$xs -ml-$xs font-500 tracking-normal text-current-hl shrink-0 cursor-pointer",
    [whenCoarse]: "h-fingertip-m",
  },
});
