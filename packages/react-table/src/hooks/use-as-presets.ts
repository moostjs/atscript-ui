import { useAsUnitTexts } from "@atscript/react-form/locale";
import { useUnit } from "@atscript/react-form/reactivity";
import { createPresetManager, createPresetPicker } from "@atscript/ui-core/table";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-handle";

/**
 * The presets of a table to choose from, and what saves the table as one. While `open` its keys
 * work: S saves, A saves as another, R takes the changes back.
 */
export function useAsPresetPicker(table?: AsTableHandle) {
  const state = useCoreState("useAsPresetPicker", table);
  const { t } = useAsUnitTexts();
  const picker = useUnit(() => createPresetPicker(state, { t }), {}, [state, t]);
  const { saveAs, ...view } = useView(picker);
  return { ...view, saveAs: useView(saveAs) };
}

/**
 * The presets being managed: renamed, deleted, made public, chosen as the default. Nothing is
 * written before `save`, and each time the dialog opens it starts from what is saved.
 */
export function useAsPresetManager(table?: AsTableHandle) {
  const state = useCoreState("useAsPresetManager", table);
  const { t } = useAsUnitTexts();
  const manager = useUnit(() => createPresetManager(state, { t }), {}, [state, t]);
  return useView(manager, ["canTogglePublic"]);
}
