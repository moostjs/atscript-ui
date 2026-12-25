import { defineShortcuts } from "vunor/theme";

export const asWindowTableShortcuts = defineShortcuts({
  // As tall as its box also where that is no flex box or grid.
  "as-window-table-outer-wrap": "h-full",
  "as-window-table-scroll-area": "relative flex flex-row flex-1 min-h-0 w-full",
  "as-window-table-wrapper": "flex-1 min-w-0 overflow-x-auto overflow-y-hidden",
});
