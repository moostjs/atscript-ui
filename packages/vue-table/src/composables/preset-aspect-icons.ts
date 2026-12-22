import type { PresetAspect } from "@atscript/ui-table";

export const ASPECT_ICONS: Record<PresetAspect, string> = {
  columns: "i-as-columns",
  filters: "i-as-filter",
  filterOps: "i-as-filter-ops",
  sorters: "i-as-sorters",
  itemsPerPage: "i-as-pin",
};

// Through this file, so that every component that reaches the preset state keeps
// the icons above in its class list (`component-classes.ts`).
export { aspectsOf } from "@atscript/ui-table";
