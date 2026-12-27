import { useUnit } from "@atscript/react-form/reactivity";
import { createRowsPart } from "@atscript/ui-core/table";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";

const NOTHING = {};

/**
 * "Offline, data from 14:05", for rows with your own markup: a text while there is no connection and
 * the page shows older rows or numbers, else empty. Show it when it is there: `<AsTable>`, the key
 * figures, the charts and the groups do the same, and only one of all has the text at a time.
 */
export function useTableOfflineNote(table?: AsTableHandle): string {
  const state = useCoreState("useTableOfflineNote", table);
  const part = useUnit(() => createRowsPart(state), NOTHING, [state]);
  return useView(part).offlineNote;
}
