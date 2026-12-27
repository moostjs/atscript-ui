import { defineShortcuts } from "vunor/theme";

/**
 * "Offline, data from 14:05": a quiet strip above the key figures, a chart or a table, whichever is
 * the first on the page.
 */
export const asOfflineNoteShortcuts = defineShortcuts({
  "as-offline-note": {
    "": "scope-neutral layer-1 flex items-center gap-$s px-$m py-$xs text-callout text-current shrink-0",
    // At the edge of a table it is a part of it, else a box of its own.
    "[:not(.as-table-outer-wrap)>&]:": "rounded-base",
    "[.as-table-outer-wrap_&]:": "border-b-1",
    "[.as-kpis>&]:": "mb-$s",
    "[.as-analytical-table-wrap>&]:": "mb-$s",
  },
  "as-offline-note-icon": "shrink-0 text-[1.25em]",
  // Around what stands above a window table, to measure it.
  "as-window-table-above": "shrink-0",
});
