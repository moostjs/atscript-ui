import { createRowsPart } from "@atscript/ui-core/table";
import type { ComputedRef } from "vue";
import { useMountedUnit } from "./use-mounted-unit";
import { useTableContext } from "./use-table-state";

/**
 * "Offline, data from 14:05", for rows with your own markup: a text while there is no connection and
 * the page shows older rows or numbers, else empty. Show it when it is there: `<AsTable>`, the key
 * figures, the charts and the groups do the same, and only one of all has the text at a time.
 */
export function useTableOfflineNote(): ComputedRef<string> {
  const part = createRowsPart(useTableContext().state);
  useMountedUnit(part);
  return part.offlineNote;
}
