import { getCurrentInstance } from "vue";
import type { TableContext } from "./use-table-state";

/**
 * Tells of a dialog, or a part of one, whose code could not be loaded: to the `table` it belongs to
 * (`@error` of `<AsTableRoot>`), else to the app's `errorHandler`, else to the console.
 */
export function useNotLoaded(table?: TableContext): (error: Error) => void {
  if (table?.onNotLoaded) return table.onNotLoaded;
  const { config } = getCurrentInstance()!.appContext;
  return (error) => {
    if (config.errorHandler) config.errorHandler(error, null, "a dialog of a table");
    else console.error("[atscript-ui] A dialog of the table could not be loaded.", error);
  };
}
