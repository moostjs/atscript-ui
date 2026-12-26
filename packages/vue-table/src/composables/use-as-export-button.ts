import {
  createExportButton,
  type ExportButton,
  type ExportButtonHooks,
  type ExportButtonOptions,
} from "@atscript/ui-core/table";
import { getCurrentInstance, ref, toValue, type MaybeRefOrGetter, type Ref } from "vue";
import { useTableContext, type TableContext } from "./use-table-state";

export interface UseAsExportButtonOptions extends Pick<
  ExportButtonHooks,
  "onExported" | "onError"
> {
  /** The options of `exportRows`, read at each start. */
  options?: MaybeRefOrGetter<ExportButtonOptions>;
  /** The button that starts the export: it gets the focus back from one that cancels it. */
  button?: Readonly<Ref<HTMLElement | null>>;
}

/** What {@link useAsExportButton} gives. */
export type UseAsExportButtonReturn = Omit<ExportButton, "start">;

/**
 * What `<AsExportButton>` does, for a button of your own: the export with its progress and cancel.
 * It goes on when the component goes away.
 */
export function useAsExportButton(
  { options, button = ref(null), onExported, onError }: UseAsExportButtonOptions = {},
  ctx?: TableContext,
): UseAsExportButtonReturn {
  const { state } = ctx ?? useTableContext();
  return createExportButton(state, {
    button,
    options: () => toValue(options) ?? {},
    onExported,
    onError,
  });
}

/** Tells the app of an export that failed after its button had gone, and hears no event any more. */
export function useLateError(): (error: Error, tell: () => void) => void {
  const instance = getCurrentInstance()!;
  const { config } = instance.appContext;
  return (error, tell) => {
    if (!instance.isUnmounted) tell();
    else if (config.errorHandler) config.errorHandler(error, null, "an export of a table");
    else console.error("[atscript-ui] An export did not work.", error);
  };
}
