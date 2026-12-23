import { lazy, Suspense, useState, type ComponentType } from "react";
import { useAsTableMaps, useTableState } from "../../hooks";
import type { AsTableControls } from "../types";

const FilterDialog = lazy(async () => ({
  default: (await import("../defaults/as-filter-dialog")).AsFilterDialog,
}));
const ConfigDialog = lazy(async () => ({
  default: (await import("../defaults/as-config-dialog")).AsConfigDialog,
}));
const ConfirmDialog = lazy(async () => ({
  default: (await import("../defaults/as-confirm-dialog")).AsConfirmDialog,
}));
const ActionFormDialog = lazy(async () => ({
  default: (await import("../defaults/as-action-form-dialog")).AsActionFormDialog,
}));
const PresetDialog = lazy(async () => ({
  default: (await import("../defaults/as-preset-dialog")).AsPresetDialog,
}));

const NO_CONTROLS: AsTableControls = {};

/** The dialogs of a table. Ours are loaded when one is opened first, and stay from then on. */
export function TableDialogs() {
  const controls = useAsTableMaps().controls ?? NO_CONTROLS;
  const filter = useTableState((state) => state.filterDialogColumn !== null);
  const config = useTableState((state) => state.configDialogOpen);
  const confirm = useTableState((state) => state.confirmDisplay !== null);
  const hasPresets = useTableState((state) => state.preset.available);
  const preset = useTableState((state) => state.preset.dialogOpen);
  const form = useTableState((state) => state.actionFormDisplay !== null);
  return (
    <>
      <Dialog own={controls.filterDialog} stock={FilterDialog} needed={filter} />
      <Dialog own={controls.configDialog} stock={ConfigDialog} needed={config} />
      <Dialog own={controls.confirmDialog} stock={ConfirmDialog} needed={confirm} />
      {hasPresets && <Dialog own={controls.presetDialog} stock={PresetDialog} needed={preset} />}
      <Dialog own={controls.actionFormDialog} stock={ActionFormDialog} needed={form} />
    </>
  );
}

interface DialogProps {
  /** The app's; `null`: none. */
  own: ComponentType | null | undefined;
  stock: ComponentType;
  needed: boolean;
}

function Dialog({ own: Own, stock: Stock, needed }: DialogProps) {
  const [used, setUsed] = useState(needed);
  if (needed && !used) setUsed(true);
  if (Own) return <Own />;
  if (Own === null || !used) return null;
  return (
    <Suspense>
      <Stock />
    </Suspense>
  );
}
