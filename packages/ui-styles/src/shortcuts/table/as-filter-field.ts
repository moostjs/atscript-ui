import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { whenCoarse } from "../form/_shared";
import { scrollbarHidden } from "./_shared";

/** A selected table row: combobox `data-state=checked`, standalone `aria-selected`. */
const selectedRow = ":is([data-state=checked],[aria-selected=true])";

export const asFilterFieldShortcuts = defineShortcuts({
  // The field and what a paste did, below it.
  "as-filter-field-box":
    "inline-flex flex-col min-w-[min(12em,100%)] max-w-[min(24em,100%)] flex-shrink-0 self-start",
  // As wide as the field: a long message makes it higher, never wider.
  "as-filter-field-note":
    "flex flex-wrap items-baseline gap-x-$s w-0 min-w-full px-$xxs text-callout text-current/65",
  "as-filter-field": {
    "": "scope-primary inline-flex items-stretch h-fingertip-m border-1 rounded-base layer-0 current-outline-hl min-w-[min(12em,100%)] max-w-[min(24em,100%)] flex-shrink-0 overflow-hidden",
    [whenHover]: "border-current-hover",
    "focus-within:": "current-border-hl outline i8-apply-outline",
    "aria-disabled:": "pointer-events-none cursor-wait",
  },
  "as-filter-field-loading":
    "flex items-center justify-center flex-1 min-w-0 h-full text-current-hl text-[1.25em] opacity-70",
  "as-filter-field-loading-icon": "i-as-loading",
  "as-filter-field-label": {
    "": "block [align-content:center] max-w-1/2 truncate px-$s layer-2 text-current/80 text-callout font-500 border-r-1 flex-shrink-0 cursor-pointer transition-colors duration-120",
    // No other weight: the field would get wider, and the bar could wrap under the pointer.
    "[.as-filter-field:focus-within_&]:": "bg-current-hl/10 text-current-hl",
  },
  "as-filter-field-body": "flex items-stretch flex-1 min-w-0",
  "as-filter-field-input": "flex items-stretch flex-1 min-w-0 h-full cursor-text",
  "as-filter-field-chips": `flex items-center gap-$xs min-w-0 h-full px-$xs flex-nowrap overflow-x-auto overflow-y-hidden select-none ${scrollbarHidden}`,
  // A long one ends with "…", and keeps its button in reach.
  "as-filter-field-chip":
    "inline-flex items-center gap-[0.15em] h-[1.5em] max-w-full px-[0.2em] pl-$xs bg-current-hl/10 border-1 border-current-hl/40 rounded-r0 text-callout text-current-hl whitespace-nowrap flex-shrink-0",
  "as-filter-field-chip-text": "min-w-0 truncate",
  // The chip of many values opens the list of them.
  "as-filter-field-chip-open": {
    "": "min-w-0 truncate border-0 bg-transparent p-0 text-inherit text-callout cursor-pointer",
    [whenHover]: "underline",
  },
  "as-filter-field-chip-remove": {
    "": "cursor-pointer opacity-70 size-fingertip-xs shrink-0 inline-grid place-items-center text-callout leading-none relative",
    [whenHover]: "opacity-100",
    // For a finger the whole end of the chip, up to its text, which may be a button.
    [`${whenCoarse}after:`]:
      "content-[''] absolute inset-is-[-0.15em] inset-ie-[-0.3em] inset-y-[-0.1em]",
  },
  // On a phone the chips get more of the room than the empty input, and nearly all until it is used.
  "as-filter-field-search": {
    "": "border-0 outline-none flex-1 min-w-[min(4.9em,30%)] p-0 m-0 bg-transparent placeholder:text-current/65",
    "[.as-filter-field:not(:focus-within)_&]:": "min-w-[1.5em]",
  },
  "as-filter-field-f4": {
    "": "inline-grid place-items-center w-fingertip-s border-0 border-l-1 bg-transparent text-current/70 cursor-pointer flex-shrink-0 transition-colors duration-120 text-[1.25em] leading-none",
    [whenHover]: "layer-2 text-current-hl",
    "[.as-filter-field:focus-within_&]:": "text-current-hl",
  },
  // Width cap: never wider than the viewport allows (`--reka-popper-available-width`,
  // set by reka-ui on the popper; Radix sets its own name) and never wider than `--as-dropdown-max-w`.
  // The default 64em is generous enough for dictionary columns with wide
  // `@ui.table.width` annotations; override it per-app (or per-column) by
  // declaring `--as-dropdown-max-w` on any ancestor, e.g.
  // `:root { --as-dropdown-max-w: 48em }`.
  //
  // Its value-help table's hovered / keyboard-highlighted / active row is
  // `layer-3`, as the other popups' items (`menuItemHighlight`): `as-table`
  // paints it `layer-1`, the colour of a vunor 0.5.1+ `popup-card` — the
  // cursor would vanish. A selected row keeps the table's tint.
  "as-filter-field-dropdown": {
    "": "scope-primary popup-card min-w-[min(max(var(--reka-popper-anchor-width,var(--radix-popper-anchor-width,24.6em)),24.6em),var(--reka-popper-available-width,var(--radix-popper-available-width,100vw)))] max-w-[min(var(--as-dropdown-max-w,64em),var(--reka-popper-available-width,var(--radix-popper-available-width,64em)))] flex flex-col outline-none",
    [`${whenCanHover}[&_.as-table_tbody_tr:hover:not(${selectedRow})]:`]: "layer-3",
    [`[&_.as-table_tbody_tr:is([data-highlighted='']):not(${selectedRow})]:`]: "layer-3",
    [`[&_.as-table_tbody_tr:is(.as-table-row-active):not(${selectedRow})]:`]: "layer-3",
  },
  "as-filter-field-dropdown-body": "relative flex flex-col min-w-0 min-h-[12em]",
  "as-filter-field-dropdown-footer": {
    "": "flex gap-$s px-$s py-$xs border-t-1 justify-end",
    "[&_button]:":
      "inline-flex items-center gap-$xs min-h-fingertip-xs px-$s py-$xs border-0 bg-transparent text-callout text-current-hl cursor-pointer",
    [`${whenCanHover}[&_button:hover_:not(.as-kbd)]:`]: "underline",
  },
});
