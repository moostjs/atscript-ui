import { defineShortcuts, whenCanHover, whenHover, whenHoverIdle } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { chipBase, noOutline } from "./_shared";
import { rowStatusMarks } from "./as-status";

export const asTableShortcuts = defineShortcuts({
  "as-spacer": "grow",
  "as-tag-chip": `${chipBase} bg-current-hl/10 text-current-hl`,

  // Always table-layout: fixed. Every column has an explicit width all the
  // time (seeded from @ui.table.width annotation or computed defaults). The filler
  // <th> (no width) absorbs leftover space — or, in its place, the
  // `@ui.table.fill` column, rendered without a width; `min-w-full`
  // (`as-table-stretch`) forces the table to span its container.
  "as-table": {
    "": "scope-primary table-fixed w-fit border-collapse",
    "[&_thead]:": "layer-1",
    "[&_th]:":
      "relative px-$m py-$s text-left font-600 text-current/80 border-b-1 whitespace-nowrap overflow-hidden text-ellipsis select-none tracking-[0.01em]",
    "[&_td]:": "px-$m py-$s border-b-1 whitespace-nowrap overflow-hidden text-ellipsis",
    // A row is at least the `fingertip-xs` step tall (a `tr` height is a
    // minimum; far below a row's natural height on a fine pointer), so a
    // control's hit area raised through `--v-fingertip-xs` fits the cell
    // instead of being clipped by its `overflow-hidden`. A virtual row's
    // inline height still wins; the virtualizer's `aria-hidden` spacer rows
    // keep their exact height, or the rows after them would sit off.
    "[&_tr:not([aria-hidden=true])]:": "h-fingertip-xs",
    "[&_tbody_tr]:": "transition-colors duration-100",
    // Touch-safe hover (hover-capable pointers only). The gated block is
    // emitted after the state rules below, so a hovered selected row restates
    // its tint there (`:where` adds no weight, so the active + selected /30
    // rules still win).
    [`${whenCanHover}[&_tbody_tr:hover]:`]: "layer-1",
    [`${whenCanHover}[&_tbody_tr:hover:where([data-state=checked])]:`]: "bg-current-hl/15",
    [`${whenCanHover}[&_tbody_tr:hover:where([aria-selected=true])]:`]: "bg-current-hl/15",
    // Active cursor (combobox `data-highlighted`, standalone `as-table-row-active`)
    // uses `layer-1` — same opaque depth highlight as the orderable-list items
    // in the table-config dialog. Selected state (combobox `data-state=checked`,
    // standalone `aria-selected`) uses a translucent scope tint. The compound
    // rule (both active AND selected) bumps to /30 so a selected row stays
    // distinguishable when the keyboard cursor lands on it — without that the
    // two states overlap and the active row vanishes into the selected tint.
    "[&_tbody_tr:is([data-highlighted=''])]:": "layer-1",
    "[&_tbody_tr:is(.as-table-row-active)]:": "layer-1",
    "[&_tbody_tr:is([data-state=checked])]:": "bg-current-hl/15",
    "[&_tbody_tr:is([aria-selected=true])]:": "bg-current-hl/15",
    "[&_tbody_tr:is([data-highlighted='']):is([data-state=checked])]:": "bg-current-hl/30",
    "[&_tbody_tr:is(.as-table-row-active):is([aria-selected=true])]:": "bg-current-hl/30",
    ...rowStatusMarks,
  },
  "as-table-stretch": "min-w-full",
  "as-table-sticky": {
    "[&_thead]:": "sticky top-0 z-[1]",
  },
  // `[overflow-anchor:none]` is LOAD-BEARING — do not remove. CSS scroll
  // anchoring fights virtualizer row-mount churn above the viewport and
  // produces ±1-row jitter at scroll boundaries. Pairs with the manual
  // scrollTop math in `alignActiveRow` (as-table-base.vue).
  "as-table-scroll-container": "flex-1 min-h-0 overflow-auto [overflow-anchor:none]",
  "as-table-outer-wrap": "relative flex flex-col flex-1 min-h-0",
  "as-th-filler": {
    "": "p-0 w-auto",
    // There the columns share the width: the filler would take the room of one.
    "[.as-filter-field-dropdown_&]:": "w-0",
  },
  "as-td-filler": "p-0 w-auto",

  "as-th-reorderable": "cursor-grab",
  "as-th-dragging": "opacity-50 cursor-grabbing",
  "as-th-resizing": "bg-current-hl/10",
  "as-th-resize-handle": {
    "": "absolute right-0 top-0 bottom-0 w-$xs cursor-col-resize touch-none select-none z-[1] bg-current-hl/0",
    // Idle hover: it stands aside while pressed, so the `active:` paint wins.
    [whenHoverIdle]: "bg-current-hl/40",
    "active:": "bg-current-hl",
    // A finger hits the padding of the header cell too, up to the button of the menu.
    [whenCoarse]: 'after:content-[""] after:absolute after:inset-y-0 after:right-0 after:w-$m',
  },
  "as-th-drop-indicator-before":
    "relative before:content-[''] before:absolute before:left-0 before:inset-y-0 before:w-$xxs before:bg-current-hl [@media(forced-colors:active)]:before:bg-[Highlight] before:pointer-events-none before:z-[1]",
  "as-th-drop-indicator-after":
    "relative before:content-[''] before:absolute before:right-0 before:inset-y-0 before:w-$xxs before:bg-current-hl [@media(forced-colors:active)]:before:bg-[Highlight] before:pointer-events-none before:z-[1]",

  // `as-hit-area`: the tap target spans the header cell's height, not just
  // the label line.
  "as-th-btn": {
    "": `relative as-hit-area flex items-center justify-between gap-$xs w-full p-0 m-0 border-0 bg-transparent font-inherit font-600 text-current/80 text-left cursor-pointer whitespace-nowrap ${noOutline}`,
    [whenHover]: "text-current-hl",
  },
  // A column of numbers: the name on the right, as the numbers below it, and its marks before it.
  "as-th-btn-number": { "[&.as-th-btn]:": "flex-row-reverse justify-start" },
  "as-th-label": "overflow-hidden text-ellipsis flex-shrink",
  "as-th-indicators": "inline-flex items-center gap-$xs flex-shrink-0",
  "as-th-sort": "inline-flex text-body text-current-hl",
  "as-th-filter-badge": "inline-flex text-body text-current-hl",
  "as-th-chevron": "inline-flex text-body text-current/50",
  "as-cell-number": "text-right as-digits",
  "as-virtual-row": "absolute w-full",
  // `!text-center` overrides the descendant `.as-table th { text-align: left }`
  // rule (specificity 0,1,1). Without `!`, the header checkbox shifts left
  // while body checkboxes stay centered, breaking column alignment.
  "as-th-select": "w-[4em] !text-center",
  "as-td-select": {
    "": "w-[4em] text-center",
    // Why the row cannot be selected, beside its checkbox while that has the focus: a tap gives it
    // the focus, and a finger sees no `title`.
    "[&:is([data-reason]):has(.as-table-checkbox:focus)]:":
      "relative z-[1] !overflow-visible after:content-[attr(data-reason)] after:absolute after:left-full after:top-1/2 after:-translate-y-1/2 after:w-max after:max-w-[16em] after:px-$s after:py-$xs after:rounded-base after:layer-0 after:border-1 after:shadow-popup after:text-callout after:text-left after:whitespace-normal after:pointer-events-none",
  },
  // Fixed (non-data) columns: `__actions` synthesised pseudo-column. No
  // hard-coded width here — the renderer (`<AsTable>`) sets `col.width`
  // dynamically based on action shape (icon vs label) so the column fits
  // its content without clipping labels or wasting space on icons.
  "as-th-fixed": "!cursor-default !p-0 !text-center",
  "as-table-checkbox": {
    "": "scope-primary relative as-hit-area inline-flex align-middle text-body size-[1.25em] border-1 rounded-[0.2em] items-center justify-center layer-0 cursor-pointer transition-all duration-120",
    "[tr[data-state=checked]_&]:": "bg-current-hl border-current-hl",
    "[tr[aria-selected=true]_&]:": "bg-current-hl border-current-hl",
  },
  // Active-row highlight class — applied to data rows in standalone /
  // window-mode rendering. Mirrors the orderable-list `data-[highlighted]` style
  // (opaque `layer-1`). The descendant rule on `.as-table` covers plain tables;
  // this base shortcut covers any row that wears the class outside that wrapper.
  "as-table-row-active": "layer-1",
  // Row rejected by `<AsTable :row-selectable>`: the control reads disabled
  // (and carries `aria-disabled` + the reason in its accessible name). Purely
  // the selection affordance — the row itself keeps its normal presentation.
  "as-table-checkbox-disabled": "opacity-40 cursor-not-allowed",
  "as-table-checkbox-checked": "bg-current-hl border-current-hl",
  "as-table-checkbox-indeterminate": "bg-current-hl border-current-hl",
  "as-table-checkbox-tick": "i-as-check size-[0.9em] text-white",
  "as-table-checkbox-dash": "w-[0.6em] h-[0.125em] bg-white block",

  "as-table-empty": "flex items-center justify-center p-$xl text-current/65 whitespace-normal",
  "as-table-loading": "flex items-center justify-center p-$xl text-current/65 whitespace-normal",
  "as-table-error":
    "scope-error flex items-center justify-center p-$xl text-current-hl whitespace-normal",
  // In place of the rows while there is no connection: nothing is broken.
  "as-table-offline": "as-table-empty",
  "as-table-query-overlay": "as-overlay",
  "as-table-query-overlay-icon": "as-overlay-icon",

  "as-vh-empty": "flex flex-col items-center justify-center gap-$m py-$l px-$m text-center min-w-0",
  "as-vh-empty-icon":
    "inline-grid place-items-center size-[2.4em] rounded-full bg-current-hl/50 text-current-hl text-[1.54em] flex-shrink-0",
  "as-vh-error-icon": "as-vh-empty-icon scope-error",
  // There is no connection: nothing is broken.
  "as-vh-offline-icon": "as-vh-empty-icon scope-neutral",
  "as-vh-empty-title": "font-600 text-current m-0",
  "as-vh-empty-body":
    "text-callout text-current/65 max-w-[44ch] leading-[1.5] m-0 whitespace-normal break-words",
  "as-vh-empty-code": "font-mono text-current bg-current-hl/10 rounded-r0 px-$xs",
  "as-vh-empty-clear":
    "scope-neutral c8-chrome inline-flex items-center gap-$xs h-fingertip-s px-$m text-callout font-600 cursor-pointer rounded-base",
});
