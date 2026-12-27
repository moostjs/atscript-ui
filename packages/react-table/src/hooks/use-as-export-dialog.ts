import { useCallback } from "react";
import { keep } from "@atscript/react-form/internal";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createExportDialog,
  type ExportDialog,
  type ExportPreviewSheet,
  type ExportSettings,
} from "@atscript/ui-core/table";
import { computed, isRef } from "@atscript/ui-core/reactivity";
import { useCoreState } from "./context";
import { useView, type Plain } from "./plain";
import type { AsTableHandle } from "./table-types";
import type { UseAsExportButtonReturn } from "./use-as-export-button";

export interface UseAsExportDialogOptions {
  /** What the user has chosen before. Without it: that of this browser tab. */
  choice?: ExportSettings | undefined;
  /** The user exports with this choice; `undefined`: wants the defaults of the app again. */
  onChoiceChange?: ((choice: ExportSettings | undefined) => void) | undefined;
}

/** What the dialog takes of {@link useAsExportButton}. */
type Exporter = Pick<UseAsExportButtonReturn, "run" | "options"> &
  Partial<Pick<UseAsExportButtonReturn, "off">>;

export interface UseAsExportDialogReturn extends Omit<Plain<ExportDialog>, "set" | "sheet"> {
  sheet: ExportPreviewSheet["key"];
  setSheet: (sheet: ExportPreviewSheet["key"]) => void;
  set: ExportDialog["set"];
}

/**
 * The settings of an export and what the file would start with, for a dialog of your own. Call it in
 * a component that is there while the dialog is open: each opening begins anew.
 */
export function useAsExportDialog(
  exporter: Exporter,
  { choice, onChoiceChange }: UseAsExportDialogOptions = {},
  table?: AsTableHandle,
): UseAsExportDialogReturn {
  const state = useCoreState("useAsExportDialog", table);
  const { run, options, off } = exporter;
  const unit = useUnit(
    (live: UseAsExportDialogOptions & Exporter) => {
      const dialog = createExportDialog(
        state,
        {
          run: (own) => live.run(own),
          options: computed(() => live.options),
          off: computed(() => live.off ?? ""),
        },
        { choice: () => live.choice, onChoice: (next) => live.onChoiceChange?.(next) },
      );
      // `set` of a view writes its refs.
      return { ...dialog, ...keepSame(dialog), change: dialog.set };
    },
    { run, options, off, choice, onChoiceChange },
    [state],
  );
  const { set, change, ...view } = useView(unit);
  return {
    ...view,
    set: change,
    setSheet: useCallback((sheet: ExportPreviewSheet["key"]) => set({ sheet }), [set]),
  };
}

/**
 * Refs that go on with what they said while they say the same: the rows or columns that a component
 * makes at each of its renders make another preview each time.
 */
function keepSame(dialog: ExportDialog): Partial<ExportDialog> {
  return Object.fromEntries(
    Object.entries(dialog).flatMap(([name, said]) =>
      isRef(said) && name !== "sheet"
        ? [[name, computed((before: unknown) => keep(before, said.value))]]
        : [],
    ),
  );
}
