import { useEffect, useState, type ComponentType } from "react";
import { useAsActionForm, useAsConfirm, useAsTableMaps, useTableState } from "../../hooks";
import { AsConfirmDialog } from "../defaults/as-confirm-dialog";
import type { AsTableControls } from "../types";
import { lazyPart } from "./lazy-part";

const FilterDialog = lazyPart(
  async () => (await import("../defaults/as-filter-dialog")).AsFilterDialog,
);
const ConfigDialog = lazyPart(
  async () => (await import("../defaults/as-config-dialog")).AsConfigDialog,
);
const PresetDialog = lazyPart(
  async () => (await import("../defaults/as-preset-dialog")).AsPresetDialog,
);
const ActionFormDialog = lazyPart(
  async () => (await import("../defaults/as-action-form-dialog")).AsActionFormDialog,
);

const NO_CONTROLS: AsTableControls = {};

export type LoadedDialog = "filter" | "config" | "preset" | "actionForm";

export interface TableDialogsProps {
  /** The code of a dialog could not be loaded: closes it. */
  onFailed: (dialog: LoadedDialog, error: Error) => void;
}

/**
 * The dialogs of a table. Ours are loaded when one is opened first, the form of an action when the
 * table has one that asks for input, and stay from then on. The one that asks before an action is
 * there from the start.
 */
export function TableDialogs({ onFailed }: TableDialogsProps) {
  const controls = useAsTableMaps().controls ?? NO_CONTROLS;
  const { confirmDialog: Confirm = AsConfirmDialog } = controls;
  const filter = useTableState((state) => state.filterDialogColumn !== null);
  const config = useTableState((state) => state.configDialogOpen);
  const hasPresets = useTableState((state) => state.preset.available);
  const preset = useTableState((state) => state.preset.dialogOpen);
  const asksForInput = useTableState(({ tableDef }) =>
    [tableDef?.actions.table, tableDef?.actions.row, tableDef?.actions.rows].some((actions) =>
      actions?.some((action) => action.inputForm),
    ),
  );
  const hasStockForm = controls.actionFormDialog === undefined;
  useEffect(() => {
    if (asksForInput && hasStockForm) ActionFormDialog.preload();
  }, [asksForInput, hasStockForm]);
  return (
    <>
      <Dialog
        own={controls.filterDialog}
        stock={FilterDialog}
        needed={filter}
        onFailed={(error) => onFailed("filter", error)}
      />
      <Dialog
        own={controls.configDialog}
        stock={ConfigDialog}
        needed={config}
        onFailed={(error) => onFailed("config", error)}
      />
      {Confirm && <Confirmation dialog={Confirm} />}
      {hasPresets && (
        <Dialog
          own={controls.presetDialog}
          stock={PresetDialog}
          needed={preset}
          onFailed={(error) => onFailed("preset", error)}
        />
      )}
      {controls.actionFormDialog !== null && (
        <ActionForm
          own={controls.actionFormDialog}
          onFailed={(error) => onFailed("actionForm", error)}
        />
      )}
    </>
  );
}

// The table takes what reads a request for a dialog that can answer it. So these two read it, also
// for a dialog of the app that is still loading, and they are only there when there is a dialog.

function Confirmation({ dialog: Part }: { dialog: ComponentType }) {
  useAsConfirm();
  return <Part />;
}

function ActionForm(props: Pick<DialogProps, "own" | "onFailed">) {
  return <Dialog {...props} stock={ActionFormDialog} needed={useAsActionForm().form !== null} />;
}

interface DialogProps {
  /** The app's; `null`: none. */
  own: ComponentType | null | undefined;
  stock: ComponentType<{ onFailed: (error: Error) => void }>;
  needed: boolean;
  onFailed: (error: Error) => void;
}

function Dialog({ own: Own, stock: Stock, needed, onFailed }: DialogProps) {
  const [used, setUsed] = useState(needed);
  if (needed && !used) setUsed(true);
  if (Own) return <Own />;
  if (Own === null || !used) return null;
  return (
    <Stock
      onFailed={(error) => {
        onFailed(error);
        setUsed(false);
      }}
    />
  );
}
