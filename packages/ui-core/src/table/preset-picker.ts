import { computed, ref, shallowRef, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { UiT } from "@atscript/ui";
import {
  errorMessage,
  isSystemPresetId,
  ownerNameOf,
  readPresetLabel,
  type AspectMask,
  type AsPresetEntryRow,
  type PresetAspect,
  type SystemPreset,
} from "@atscript/ui-table";
import { isWithoutAnswer } from "../network";
import { createWatcher, startUnits } from "../units";
import { createOpenShortcuts, hasCommandKey } from "./open-shortcuts";
import type { ReactiveTableState } from "./types";

/** A preset in the picker's menu. */
export interface PresetPickerItem {
  id: string;
  label: string;
  /** What is said beside the name: that it is public, or whose it is. */
  meta?: string;
  fav?: boolean;
  system?: boolean;
  /** What applying it writes. */
  aspects: PresetAspect[];
}

export interface PresetPickerSection {
  kind: "system" | "mine" | "fav";
  label: string;
  showHeader: boolean;
  items: PresetPickerItem[];
}

/** The "Save as" form. */
export interface PresetSaveAsForm {
  open: Ref<boolean>;
  label: Ref<string>;
  public: Ref<boolean>;
  /** What the new preset stores. */
  aspects: Ref<AspectMask>;
}

/**
 * The menu of presets: apply one, save or reset the active one, save the table as a new one.
 * While started and open it takes the keys S, A and R. A failed write keeps it open, with the
 * reason in `errorText`.
 */
export interface PresetPicker extends Unit {
  open: Ref<boolean>;
  sections: ComputedRef<PresetPickerSection[]>;
  /** Name of the active preset. */
  activeLabel: ComputedRef<string>;
  /** Why the last write failed; `""` once the user has moved on. */
  errorText: ComputedRef<string>;
  /** The active preset differs from the table and may be overwritten. */
  canSave: ComputedRef<boolean>;
  /** The user may make a preset public. */
  canPublish: ComputedRef<boolean>;
  saveAs: PresetSaveAsForm;
  openSaveAs: () => void;
  cancelSaveAs: () => void;
  commitSaveAs: () => Promise<void>;
  toggleAspect: (aspect: PresetAspect, on: boolean) => void;
  applyPreset: (id: string) => void;
  saveActive: () => Promise<void>;
  resetActive: () => void;
  /** Opens the dialog that manages the presets. */
  openManager: () => void;
}

export function createPresetPicker(state: ReactiveTableState, { t }: { t: UiT }): PresetPicker {
  const { preset } = state;
  const open = ref(false);
  const saveAs: PresetSaveAsForm = {
    open: ref(false),
    label: ref(""),
    public: ref(false),
    aspects: ref<AspectMask>({}),
  };

  // `preset.lastError` keeps the failure; here is only whether it is still worth showing.
  const dismissed = shallowRef<Error | null>(null);
  function clearError() {
    dismissed.value = preset.lastError.value;
  }
  const errorText = computed(() => {
    const err = preset.lastError.value;
    if (!err || err === dismissed.value) return "";
    if (isWithoutAnswer(err)) return t("UI_OFFLINE_NOT_SENT");
    return errorMessage(err, t("UI_PRESET_SAVE_FAILED"));
  });

  const activeLabel = computed(() => {
    const id = preset.activeId.value;
    if (!id) return t("UI_PRESET_STANDARD");
    if (isSystemPresetId(id)) {
      return preset.systemPresetsById.value.get(id)?.label ?? t("UI_PRESET_STANDARD");
    }
    const row = preset.presetsById.value.get(id);
    return row ? readPresetLabel(row) : "—";
  });

  function openSaveAs() {
    const base = activeLabel.value;
    saveAs.label.value = base ? t("UI_PRESET_COPY_OF", { name: base }) : "";
    saveAs.public.value = false;
    // What the active preset stores; without one, everything.
    const owned = new Set(preset.ownedAspects(preset.activeId.value));
    const mask: AspectMask = {};
    for (const aspect of preset.availableAspects) mask[aspect] = owned.has(aspect);
    saveAs.aspects.value = mask;
    clearError();
    saveAs.open.value = true;
  }
  function cancelSaveAs() {
    clearError();
    saveAs.open.value = false;
  }

  let saving = false;
  async function commitSaveAs() {
    const label = saveAs.label.value.trim();
    // Enter pressed twice saves once.
    if (!label || saving) return;
    saving = true;
    clearError();
    try {
      await preset.saveAs(label, { aspects: saveAs.aspects.value, public: saveAs.public.value });
      saveAs.open.value = false;
      open.value = false;
    } catch {
      // The form stays open to retry; `errorText` says why.
    } finally {
      saving = false;
    }
  }

  async function saveActive() {
    clearError();
    try {
      await preset.saveActive();
      open.value = false;
    } catch {
      // The menu stays open; `errorText` says why.
    }
  }
  function resetActive() {
    preset.resetActive();
    open.value = false;
  }

  const systemItem = (p: SystemPreset, fav?: boolean): PresetPickerItem => ({
    id: p.id,
    label: p.label,
    system: true,
    fav,
    aspects: preset.ownedAspects(p.id),
  });
  const storedItem = (row: AsPresetEntryRow, fav: boolean, meta?: string): PresetPickerItem => ({
    id: row.id,
    label: readPresetLabel(row),
    fav,
    meta,
    aspects: preset.ownedAspects(row.id),
  });

  const sections = computed<PresetPickerSection[]>(() => {
    const favorites = preset.favoriteIds.value;
    const system = preset.systemPresets.value;
    const mine: PresetPickerItem[] = [];
    const fav: PresetPickerItem[] = [];
    for (const row of preset.presets.value) {
      if (!preset.isOwned(row.id)) continue;
      mine.push(storedItem(row, favorites.has(row.id), row.public === true ? "public" : undefined));
    }
    // Not the user's own: these are listed already.
    for (const id of favorites) {
      if (isSystemPresetId(id)) {
        const found = preset.systemPresetsById.value.get(id);
        if (found) fav.push(systemItem(found, true));
        continue;
      }
      const row = preset.isOwned(id) ? undefined : preset.presetsById.value.get(id);
      if (!row) continue;
      const owner = ownerNameOf(row);
      fav.push(storedItem(row, true, owner ? `· ${owner}` : ""));
    }
    return [
      {
        kind: "system",
        label: t("UI_PRESET_SYSTEM"),
        // Standard alone needs no caption.
        showHeader: system.length > 1,
        items: system.map((p) => systemItem(p)),
      },
      { kind: "mine", label: t("UI_PRESET_MINE"), showHeader: true, items: mine },
      { kind: "fav", label: t("UI_PRESET_FAVORITES"), showHeader: true, items: fav },
    ];
  });

  // Not while it is unknown: the server would refuse it to a user who may not.
  const canPublish = computed(() => preset.capabilities.value?.canPublish === true);
  const canSave = computed(() => preset.isDirty.value && preset.canSaveActive.value);

  const units: Unit[] = [
    createOpenShortcuts(open, (event) => {
      // Not while a name is typed.
      if (saveAs.open.value || hasCommandKey(event)) return;
      const key = event.key.toLowerCase();
      if (key === "s" && canSave.value) void saveActive();
      else if (key === "a") openSaveAs();
      else if (key === "r" && preset.isDirty.value) resetActive();
      else return;
      event.preventDefault();
    }),
    createWatcher(open, (isOpen) => {
      if (!isOpen) clearError();
    }),
  ];

  return {
    open,
    sections,
    activeLabel,
    errorText,
    canSave,
    canPublish,
    saveAs,
    openSaveAs,
    cancelSaveAs,
    commitSaveAs,
    toggleAspect(aspect, on) {
      saveAs.aspects.value = { ...saveAs.aspects.value, [aspect]: on };
    },
    applyPreset(id) {
      preset.apply(id);
      open.value = false;
    },
    saveActive,
    resetActive,
    openManager() {
      preset.dialogOpen.value = true;
      open.value = false;
    },
    start: () => startUnits(units),
  };
}
