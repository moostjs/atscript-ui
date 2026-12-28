import { defineShortcuts } from "vunor/theme";
import { whenCoarse } from "../form/_shared";

/** A quiet strip above the key figures, a chart or a table, whichever is the first on the page. */
const strip = {
  "": "scope-neutral layer-1 flex flex-wrap items-center gap-x-$s px-$m py-$xs text-callout text-current shrink-0",
  // At the edge of a table it is a part of it, else a box of its own.
  "[:not(.as-table-outer-wrap)>&]:": "rounded-base",
  "[.as-table-outer-wrap_&]:": "border-b-1",
  "[.as-kpis>&]:": "mb-$s",
  "[.as-analytical-table-wrap>&]:": "mb-$s",
};

/**
 * "Offline, data from 14:05", with a button that asks the server at once; and "The server is busy,
 * waiting…", which goes away by itself.
 */
export const asOfflineNoteShortcuts = defineShortcuts({
  "as-offline-note": strip,
  "as-offline-note-icon": "shrink-0 text-[1.25em]",
  "as-offline-note-btn": {
    // No higher than the strip was without it.
    "": "scope-primary c8-flat btn h-fingertip-s -my-$xs px-$xs font-500 tracking-normal text-current-hl shrink-0 cursor-pointer",
    "[&[aria-disabled]]:": "text-current cursor-default",
    [whenCoarse]: "h-fingertip-m",
  },
  "as-busy-note": strip,
  "as-busy-note-icon": "shrink-0 text-[1.25em]",
  // Around what stands above a window table, to measure it.
  "as-window-table-above": "shrink-0",
});
