import { getCurrentInstance } from "vue";

/**
 * Tells of a dialog, or a part of one, whose code could not be loaded: to the app's
 * `errorHandler`, else to the console.
 */
export function useNotLoaded(): (error: Error) => void {
  const { config } = getCurrentInstance()!.appContext;
  return (error) => {
    if (config.errorHandler) config.errorHandler(error, null, "a dialog of a table");
    else console.error("[atscript-ui] A dialog of the table could not be loaded.", error);
  };
}
