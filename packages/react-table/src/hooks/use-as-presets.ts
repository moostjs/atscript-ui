import { useAsUnitTexts, useUnit } from "@atscript/react-form/reactivity";
import {
  createPresetManager,
  createPresetPicker,
  type PresetManagerRow,
  type PresetManagerSection,
  type PresetPickerSection,
} from "@atscript/ui-core/table";
import type { PresetAspect } from "@atscript/ui-table";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";

/** The form that saves the table as a new preset. */
export interface AsPresetSaveAs {
  isOpen: boolean;
  label: string;
  public: boolean;
  /** What the preset is to hold. */
  aspects: Partial<Record<PresetAspect, boolean>>;
  set: (values: {
    label?: string | undefined;
    public?: boolean | undefined;
    aspects?: Partial<Record<PresetAspect, boolean>> | undefined;
  }) => void;
}

export interface UseAsPresetPickerReturn {
  /** The menu or the form is open. */
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** The app's presets, the user's, and the favourites. */
  sections: PresetPickerSection[];
  /** Name of the active preset. */
  activeLabel: string;
  applyPreset: (id: string) => void;
  /** The active preset differs from the table and may be written. */
  canSave: boolean;
  saveActive: () => Promise<void>;
  /** Applies the active preset again. */
  resetActive: () => void;
  /** Why the last write failed; `""` once the user has moved on. */
  errorText: string;

  saveAs: AsPresetSaveAs;
  openSaveAs: () => void;
  cancelSaveAs: () => void;
  commitSaveAs: () => Promise<void>;
  toggleAspect: (aspect: PresetAspect, on: boolean) => void;
  /** The user may make a preset public. */
  canPublish: boolean;

  /** Opens the dialog that manages the presets. */
  openManager: () => void;
}

/**
 * The presets of a table to choose from, and what saves the table as one. While it is open its keys
 * work: S saves, A saves as another, R takes the changes back.
 */
export function useAsPresetPicker(table?: AsTableHandle): UseAsPresetPickerReturn {
  const state = useCoreState("useAsPresetPicker", table);
  const { t } = useAsUnitTexts();
  const picker = useUnit(() => createPresetPicker(state, { t }), {}, [state, t]);
  const { saveAs, open, set, ...view } = useView(picker);
  const { open: isSavingAs, ...form } = useView(saveAs);
  return {
    ...view,
    isOpen: open,
    setOpen: (next) => set({ open: next }),
    saveAs: { ...form, isOpen: isSavingAs },
  };
}

export interface UseAsPresetManagerReturn {
  search: string;
  /** The rows that match `search`; no empty section. */
  sections: PresetManagerSection[];
  matchCount: number;
  /** The user's presets, and how many are allowed: `3 / 10`. */
  counterText: string;
  /** There are presets of others, or may be: whose each is, and the user's favourites, are of use. */
  showsOwners: boolean;
  /** The user may make a preset public, or has a public one: which are public is of use. */
  showsPublic: boolean;

  favoriteIds: ReadonlySet<string>;
  toggleFavorite: (id: string) => void;
  defaultId: string | null;
  /** Makes it the default, or none when it is already. */
  toggleDefault: (id: string) => void;
  /** The preset the save applies. */
  activeId: string | null;
  canTogglePublic: (row: PresetManagerRow) => boolean;
  togglePublic: (id: string) => void;
  deletedIds: ReadonlySet<string>;
  toggleDeleted: (id: string) => void;

  /** The row being renamed. */
  editingId: string | null;
  editingValue: string;
  startRename: (row: PresetManagerRow) => void;
  /** Takes `editingValue` as the new name; an empty one takes the rename back. */
  stageRename: () => void;
  /** Closes the input. */
  endRename: () => void;

  /** Something is to be saved. */
  isDirty: boolean;
  saving: boolean;
  errorText: string;
  save: () => Promise<void>;
  /** Takes everything back, and closes the dialog. */
  discard: () => void;
  set: (values: {
    search?: string | undefined;
    activeId?: string | null | undefined;
    editingValue?: string | undefined;
  }) => void;
}

/**
 * The presets being managed: renamed, deleted, made public, chosen as the default. Nothing is
 * written before `save`, and each time the dialog opens it starts from what is saved.
 */
export function useAsPresetManager(table?: AsTableHandle): UseAsPresetManagerReturn {
  const state = useCoreState("useAsPresetManager", table);
  const { t } = useAsUnitTexts();
  const manager = useUnit(() => createPresetManager(state, { t }), {}, [state, t]);
  return useView(manager, [], ["canTogglePublic"]);
}
