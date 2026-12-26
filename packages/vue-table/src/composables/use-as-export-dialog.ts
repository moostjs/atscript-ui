import {
  createExportDialog,
  type ExportDialog,
  type ExportSettings,
} from "@atscript/ui-core/table";
import type { Ref } from "vue";
import type { UseAsExportButtonReturn } from "./use-as-export-button";
import { useTableContext, type TableContext } from "./use-table-state";

export interface UseAsExportDialogOptions {
  /** What the user has chosen before; written when he exports. Without it: that of this tab. */
  choice?: Ref<ExportSettings | undefined>;
}

/** What {@link useAsExportDialog} gives. */
export type UseAsExportDialogReturn = Omit<ExportDialog, "start">;

/**
 * The settings of an export and what the file would start with, for a dialog of your own. Call it in
 * a component that is there while the dialog is open: each opening begins anew.
 */
export function useAsExportDialog(
  exporter: UseAsExportButtonReturn,
  { choice }: UseAsExportDialogOptions = {},
  ctx?: TableContext,
): UseAsExportDialogReturn {
  const { state } = ctx ?? useTableContext();
  return createExportDialog(state, exporter, {
    choice: () => choice?.value,
    onChoice: (next) => {
      if (choice) choice.value = next;
    },
  });
}
