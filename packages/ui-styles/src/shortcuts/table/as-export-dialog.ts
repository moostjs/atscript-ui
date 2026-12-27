import { defineShortcuts, whenHover } from "vunor/theme";
import { nativeDark, whenCoarse } from "../form/_shared";
import { dialogBase, dialogOverlay, focusRing, scrollbarHidden } from "./_shared";

const box = "flex items-start gap-$s px-$m py-$s rounded-base";

/**
 * `<AsExportDialog>`: the settings of an export, each a line with its name at the left, and below
 * them the start of the file. While the export runs it is a small one with a bar.
 */
export const asExportDialogShortcuts = defineShortcuts({
  "as-export-dialog-overlay": dialogOverlay,
  "as-export-dialog-content": `${dialogBase} sm:w-[50em] sm:max-w-[94vw] sm:h-auto sm:max-h-[94dvh]`,
  // A small one on a phone too: there is not much to show.
  "as-export-dialog-running": {
    "[&.as-export-dialog-content]:":
      "inset-auto top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-auto w-[32em] max-w-[94vw] rounded-r3 shadow-popup border-1",
  },
  "as-export-dialog-header": "flex items-center gap-$m px-$l py-$m border-b-1 flex-shrink-0",
  "as-export-dialog-title": "m-0 text-body-l font-600 whitespace-nowrap tracking-[-0.01em]",
  "as-export-dialog-close": "as-dialog-close",
  "as-export-dialog-footer":
    "flex items-center justify-end gap-$s px-$l py-$m border-t-1 flex-shrink-0",
  "as-export-dialog-body": {
    "": "flex-1 min-h-0 overflow-y-auto flex flex-col gap-$m px-$l py-$m",
    "[&>p]:": "m-0",
  },
  "as-export-dialog-note": "text-current/70",

  // ── What is exported ──
  "as-export-dialog-what": "flex flex-wrap items-baseline gap-x-$m gap-y-$xxs",
  "as-export-dialog-count": "font-600 text-body-l",
  "as-export-dialog-scope": "text-current/70 min-w-0 break-words",
  "as-export-dialog-hint": `${box} layer-1`,
  "as-export-dialog-warning": `${box} scope-error bg-current-hl/10`,
  "as-export-dialog-icon": {
    "": "shrink-0 text-[1.25em] mt-[0.1em]",
    "[.as-export-dialog-warning_&]:": "text-current-hl",
  },
  "as-export-dialog-link": {
    "": "scope-primary p-0 border-0 bg-transparent text-current-hl font-500 cursor-pointer rounded-base",
    [whenHover]: "underline",
    "focus-visible:": focusRing,
    [whenCoarse]: "min-h-fingertip-m",
  },

  // ── The settings ──
  "as-export-dialog-settings": "flex flex-col gap-$s",
  "as-export-dialog-row": "flex flex-wrap items-center gap-x-$m gap-y-$xs min-h-fingertip-s",
  "as-export-dialog-label": "w-[6em] shrink-0 text-current/70",
  "as-export-dialog-segment": {
    "": "as-sorter-segment max-w-full",
    // Four of them stand two by two, below the label where there is no room beside it.
    "[&:has(>:nth-child(4))]:":
      "max-sm:grid max-sm:grid-cols-2 max-sm:flex-[1_1_max-content] max-sm:min-w-0",
  },
  "as-export-dialog-option": {
    "": "scope-primary relative as-sorter-segment-btn justify-center !h-auto min-h-fingertip-s px-$m max-sm:px-$s text-body whitespace-nowrap max-sm:whitespace-normal max-sm:text-center",
    "[&:has(:checked)]:": "bg-current-hl/15 text-current-hl font-600",
    "[&:has(:focus-visible)]:": focusRing,
    "[&:has(:disabled)]:": "opacity-40 cursor-default",
    [whenCoarse]: "min-h-fingertip-m",
  },
  // Over the whole option, and not seen: the keys and the reader of the screen have it.
  "as-export-dialog-radio": "absolute inset-0 size-full m-0 opacity-0 cursor-inherit",
  "as-export-dialog-ticks": "flex flex-wrap items-center gap-x-$l gap-y-$xs flex-1 min-w-0",
  "as-export-dialog-tick": {
    "": "inline-flex items-center gap-$s min-h-fingertip-xs min-w-0 cursor-pointer",
    "[&>input]:": `scope-primary size-[1.2em] m-0 shrink-0 cursor-inherit [accent-color:rgb(var(--current-hl))] ${nativeDark}`,
    "[&>span]:": "min-w-0 break-words",
    "[&:has(:disabled)]:": "opacity-45 cursor-default",
    [whenCoarse]: "min-h-fingertip-m",
  },
  "as-export-dialog-more": {
    "": "inline-flex items-center gap-$xs min-h-fingertip-xs px-$xs -mx-$xs border-0 bg-transparent text-current rounded-base cursor-pointer",
    [whenHover]: "layer-2",
    "focus-visible:": focusRing,
    [whenCoarse]: "min-h-fingertip-m",
  },
  "as-export-dialog-columns": {
    "": "list-none m-0 p-0 border-1 rounded-base sm:max-h-[11em] sm:overflow-y-auto sm:ml-[7em]",
  },
  "as-export-dialog-column": {
    "": "flex items-center justify-between gap-$m min-h-fingertip-m px-$m",
    "[&+&]:": "border-t-1",
  },
  "as-export-dialog-select-wrap": "relative shrink-0 w-[12em] max-w-[50%]",
  "as-export-dialog-select": {
    "": `scope-primary layer-0 i8-bare h-fingertip-s w-full pl-$s pr-[1.75em] cursor-pointer appearance-none disabled:opacity-40 disabled:cursor-default ${nativeDark}`,
    [whenCoarse]: "h-fingertip-m",
  },
  "as-export-dialog-select-caret":
    "absolute right-$s top-1/2 -translate-y-1/2 text-current/65 pointer-events-none",

  // ── The start of the file ──
  "as-export-dialog-file": "shrink-0 border-1 rounded-base overflow-hidden",
  "as-export-dialog-file-head":
    "flex flex-wrap items-baseline justify-between gap-x-$m px-$m py-$xs layer-1 border-b-1",
  "as-export-dialog-file-name": "font-500 min-w-0 break-all",
  "as-export-dialog-scroll": {
    "": "overflow-x-auto outline-none [&[hidden]]:hidden",
    "focus-visible:": `scope-primary ${focusRing} [outline-offset:-2px]`,
  },
  "as-export-dialog-grid": {
    "": "min-w-full border-collapse text-callout whitespace-nowrap",
    "[&_:is(th,td)]:": "border-r-1 border-b-1 px-$s h-[2em] text-left font-normal",
    "[&_tr>:last-child]:": "border-r-0",
    "[&_tbody>tr:last-child>*]:": "border-b-0",
    "[&_tr:is([data-head])>td]:": "font-600",
  },
  "as-export-dialog-edge": {
    "": "layer-1 text-current/65 tabular-nums",
    "[.as-export-dialog-grid_&]:": "text-center",
    "[tbody_&]:": "w-[2.8em]",
  },
  "as-export-dialog-cell": "tabular-nums",
  "as-export-dialog-cell-number": "as-digits [.as-export-dialog-grid_td&]:text-right",
  "as-export-dialog-cell-more": "text-current/70",
  "as-export-dialog-tabs": `flex gap-$xs px-$s layer-1 border-t-1 overflow-x-auto ${scrollbarHidden}`,
  "as-export-dialog-tab": {
    "": "scope-good min-h-fingertip-xs px-$s border-0 border-b-2 border-b-transparent bg-transparent text-current/75 whitespace-nowrap cursor-pointer outline-none",
    "aria-[selected=true]:":
      "text-current-hl font-600 [border-bottom-color:rgb(var(--current-hl))]",
    "focus-visible:": focusRing,
    [whenCoarse]: "min-h-fingertip-m",
  },
  "as-export-dialog-csv": "m-0 px-$m pt-$s font-mono text-callout leading-relaxed whitespace-pre",
  "as-export-dialog-csv-more": "m-0 px-$m pb-$s font-mono text-callout text-current/70",

  // ── While it runs ──
  "as-export-dialog-bar":
    "scope-primary h-[0.5em] shrink-0 rounded-full bg-current-hl/15 overflow-hidden",
  "as-export-dialog-bar-fill":
    "block h-full rounded-full bg-current-hl w-[calc(var(--as-export-part,0)*1%)] motion-safe:transition-[width]",
});
