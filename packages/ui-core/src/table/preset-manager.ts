import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { UiT } from "@atscript/ui";
import {
  errorMessage,
  isSystemPresetId,
  ownerNameOf,
  readPresetLabel,
  setsEqual,
  type PresetAspect,
} from "@atscript/ui-table";
import { isWithoutAnswer } from "../network";
import { createWatcher, startUnits } from "../units";
import { createSeedOnOpen } from "./seed-on-open";
import type { ReactiveTableState } from "./types";

export type PresetRowKind = "system" | "owned" | "public";

/** A preset in the dialog, with the user's edits. */
export interface PresetManagerRow {
  id: string;
  label: string;
  kind: PresetRowKind;
  isPublic: boolean;
  /** Whose it is, in words. */
  ownerLabel: string;
  aspects: PresetAspect[];
  /** Renamed, not saved yet. */
  pendingLabel: boolean;
}

export interface PresetManagerSection {
  kind: PresetRowKind;
  label: string;
  rows: PresetManagerRow[];
}

/**
 * The dialog that manages presets (`state.preset.dialogOpen`). Every change is staged; `save()`
 * writes them in one go and `discard()` drops them. A write that fails keeps its change staged and
 * the dialog open, with the reason in `errorText`. While started, the edits begin anew at each
 * opening and follow the server until the first change.
 */
export interface PresetManager extends Unit {
  search: Ref<string>;
  /** The rows matching `search`; no empty section. */
  sections: ComputedRef<PresetManagerSection[]>;
  matchCount: ComputedRef<number>;
  /** The user's presets, and how many are allowed: `3 / 10`. */
  counterText: ComputedRef<string>;
  /** There are presets of others, or may be: whose each is, and the user's favourites, are of use. */
  showsOwners: ComputedRef<boolean>;
  /** The user may make a preset public, or has a public one: which are public is of use. */
  showsPublic: ComputedRef<boolean>;
  isDirty: ComputedRef<boolean>;
  saving: Ref<boolean>;
  errorText: Ref<string>;

  favoriteIds: Ref<Set<string>>;
  defaultId: Ref<string | null>;
  /** The preset the save applies. */
  activeId: Ref<string | null>;
  deletedIds: Ref<Set<string>>;
  toggleFavorite: (id: string) => void;
  /** Makes it the default, or none when it is already. */
  toggleDefault: (id: string) => void;
  togglePublic: (id: string) => void;
  toggleDeleted: (id: string) => void;
  canTogglePublic: (row: PresetManagerRow) => boolean;

  /** The row being renamed. */
  editingId: Ref<string | null>;
  editingValue: Ref<string>;
  startRename: (row: PresetManagerRow) => void;
  /** Stages what `editingValue` holds; an empty name takes the rename back. */
  stageRename: () => void;
  /** Closes the input; what is staged stays. */
  endRename: () => void;

  save: () => Promise<void>;
  discard: () => void;
}

export function createPresetManager(state: ReactiveTableState, { t }: { t: UiT }): PresetManager {
  const { preset } = state;
  const { favoriteIds: serverFavorites, defaultId: serverDefault } = preset;
  const serverPublic = computed(
    () => new Set(preset.presets.value.filter((row) => row.public === true).map((row) => row.id)),
  );

  const favoriteIds = ref(new Set<string>());
  const defaultId = ref<string | null>(null);
  const publicIds = ref(new Set<string>());
  const labels = ref(new Map<string, string>());
  const activeId = ref<string | null>(null);
  const deletedIds = ref(new Set<string>());

  function takeFromServer() {
    favoriteIds.value = new Set(serverFavorites.value);
    defaultId.value = serverDefault.value;
    publicIds.value = new Set(serverPublic.value);
    labels.value = new Map();
    activeId.value = preset.activeId.value;
    deletedIds.value = new Set();
  }
  // Made for a dialog that is open already: whoever reads it before the start finds the presets.
  if (preset.dialogOpen.value) takeFromServer();

  const isDirty = computed(
    () =>
      !setsEqual(favoriteIds.value, serverFavorites.value) ||
      defaultId.value !== serverDefault.value ||
      !setsEqual(publicIds.value, serverPublic.value) ||
      labels.value.size > 0 ||
      activeId.value !== preset.activeId.value ||
      deletedIds.value.size > 0,
  );

  // ── Rows ──────────────────────────────────────────────────
  const rows = computed(() => {
    const system: PresetManagerRow[] = preset.systemPresets.value.map((p) => ({
      id: p.id,
      label: p.label,
      kind: "system",
      isPublic: false,
      ownerLabel: "—",
      aspects: preset.ownedAspects(p.id),
      pendingLabel: false,
    }));
    const stored: PresetManagerRow[] = preset.presets.value.map((row) => {
      const owned = preset.isOwned(row.id);
      const saved = readPresetLabel(row);
      const label = labels.value.get(row.id) ?? saved;
      return {
        id: row.id,
        label,
        kind: owned ? "owned" : "public",
        isPublic: publicIds.value.has(row.id),
        ownerLabel: owned ? t("UI_PRESET_OWNER_YOU") : ownerNameOf(row, "—"),
        aspects: preset.ownedAspects(row.id),
        pendingLabel: label !== saved,
      };
    });
    stored.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
    return [...system, ...stored];
  });

  // Not while it is unknown: the server would refuse it to a user who may not.
  const canPublish = computed(() => preset.capabilities.value?.canPublish === true);
  const showsOwners = computed(
    () => canPublish.value || preset.presets.value.some((row) => !preset.isOwned(row.id)),
  );
  const showsPublic = computed(
    () => canPublish.value || [...serverPublic.value].some((id) => preset.isOwned(id)),
  );

  const search = ref("");
  const sections = computed(() => {
    const term = search.value.trim().toLowerCase();
    const found = rows.value.filter(
      (row) =>
        !term ||
        row.label.toLowerCase().includes(term) ||
        (showsOwners.value && row.ownerLabel.toLowerCase().includes(term)),
    );
    const section = (kind: PresetRowKind, label: string): PresetManagerSection => ({
      kind,
      label,
      rows: found.filter((row) => row.kind === kind),
    });
    return [
      section("system", t("UI_PRESET_SYSTEM")),
      section("owned", t("UI_PRESET_MINE")),
      section("public", t("UI_PRESET_SHARED")),
    ].filter((s) => s.rows.length > 0);
  });

  const counterText = computed(() => {
    const me = preset.currentUser.value;
    const own = me === null ? 0 : preset.presets.value.filter((row) => row.user === me).length;
    const limit = preset.capabilities.value?.presetLimit ?? null;
    return limit === null ? `${own}` : `${own} / ${limit}`;
  });

  // ── Rename ────────────────────────────────────────────────
  const editingId = ref<string | null>(null);
  const editingValue = ref("");
  function endRename() {
    editingId.value = null;
    editingValue.value = "";
  }
  function stageRename() {
    const id = editingId.value;
    if (!id) return;
    const label = editingValue.value.trim();
    const row = preset.presetsById.value.get(id);
    const next = new Map(labels.value);
    if (!label || label === (row ? readPresetLabel(row) : "")) next.delete(id);
    else next.set(id, label);
    labels.value = next;
  }

  // ── Save ──────────────────────────────────────────────────
  const saving = ref(false);
  const errorText = ref("");

  async function save() {
    if (!isDirty.value || saving.value) return;
    saving.value = true;
    errorText.value = "";
    try {
      const failed = await writeStaged();
      if (failed.reasons.length > 0) {
        // What was written is the server's now; only what failed stays staged.
        takeFromServer();
        labels.value = new Map(failed.labels);
        publicIds.value = failed.publicIds.reduce(toggled, publicIds.value);
        deletedIds.value = new Set(failed.deletedIds);
        errorText.value =
          failed.reasons.length === 1
            ? failed.reasons[0]!
            : t("UI_PRESET_CHANGES_FAILED", { count: failed.reasons.length });
        return;
      }
      // Last, so that it applies with its new name.
      const active = activeId.value;
      if (active !== null && active !== preset.activeId.value && !deletedIds.value.has(active)) {
        preset.apply(active);
      }
      preset.dialogOpen.value = false;
    } finally {
      saving.value = false;
    }
  }

  /** Writes every staged change, past the ones that fail, with one reload at the end. */
  async function writeStaged() {
    const failed = {
      reasons: [] as string[],
      labels: [] as [string, string][],
      publicIds: [] as string[],
      deletedIds: [] as string[],
    };
    async function attempt(write: () => Promise<void>, onFail?: () => void) {
      try {
        await write();
      } catch (err) {
        onFail?.();
        failed.reasons.push(
          isWithoutAnswer(err)
            ? t("UI_OFFLINE_NOT_SENT")
            : errorMessage(err, t("UI_PRESET_CHANGE_FAILED")),
        );
      }
    }

    await preset.batch(async () => {
      const deleted = deletedIds.value;
      if (!setsEqual(favoriteIds.value, serverFavorites.value)) {
        // Only presets of others can be favourites here; anything else is left over.
        const ids = [...favoriteIds.value].filter(
          (id) =>
            !isSystemPresetId(id) &&
            !deleted.has(id) &&
            preset.presetsById.value.has(id) &&
            !preset.isOwned(id),
        );
        await attempt(() => preset.setFavorites(ids));
      }
      if (defaultId.value !== serverDefault.value) {
        const id = defaultId.value;
        const next = id !== null && deleted.has(id) ? null : id;
        if (next !== serverDefault.value) await attempt(() => preset.setDefault(next));
      }
      for (const [id, label] of labels.value) {
        if (deleted.has(id)) continue;
        await attempt(
          () => preset.rename(id, label),
          () => failed.labels.push([id, label]),
        );
      }
      const before = serverPublic.value;
      const flips = [
        ...[...publicIds.value].filter((id) => !before.has(id)),
        ...[...before].filter((id) => !publicIds.value.has(id)),
      ];
      for (const id of flips) {
        if (deleted.has(id)) continue;
        await attempt(
          () => preset.togglePublic(id),
          () => failed.publicIds.push(id),
        );
      }
      for (const id of deleted) {
        await attempt(
          () => preset.remove(id),
          () => failed.deletedIds.push(id),
        );
      }
    });
    return failed;
  }

  const units: Unit[] = [
    createSeedOnOpen(
      () => preset.dialogOpen.value,
      () => {
        takeFromServer();
        search.value = "";
        errorText.value = "";
        endRename();
      },
    ),
    // Somebody else has written, such as another tab. What the user has not touched follows: else
    // the save here would write the old values back.
    createWatcher(
      [serverFavorites, serverDefault, serverPublic, preset.activeId],
      ([favorites, byDefault, isPublic, active], before) => {
        if (!preset.dialogOpen.value) return;
        favoriteIds.value = rebased(favoriteIds.value, before[0], favorites);
        if (defaultId.value === before[1]) defaultId.value = byDefault;
        publicIds.value = rebased(publicIds.value, before[2], isPublic);
        if (activeId.value === before[3]) activeId.value = active;
      },
    ),
  ];

  return {
    search,
    sections,
    matchCount: computed(() => sections.value.reduce((sum, s) => sum + s.rows.length, 0)),
    counterText,
    showsOwners,
    showsPublic,
    isDirty,
    saving,
    errorText,
    favoriteIds,
    defaultId,
    activeId,
    deletedIds,
    toggleFavorite(id) {
      favoriteIds.value = toggled(favoriteIds.value, id);
    },
    toggleDefault(id) {
      defaultId.value = defaultId.value === id ? null : id;
    },
    togglePublic(id) {
      publicIds.value = toggled(publicIds.value, id);
    },
    toggleDeleted(id) {
      deletedIds.value = toggled(deletedIds.value, id);
      if (deletedIds.value.has(id) && editingId.value === id) endRename();
    },
    canTogglePublic(row) {
      // Of what is saved: a user who may not publish can take the staged "private" back.
      return row.kind === "owned" && (canPublish.value || serverPublic.value.has(row.id));
    },
    editingId,
    editingValue,
    startRename(row) {
      if (row.kind !== "owned") return;
      editingId.value = row.id;
      editingValue.value = row.label;
    },
    stageRename,
    endRename,
    save,
    discard() {
      takeFromServer();
      errorText.value = "";
      preset.dialogOpen.value = false;
    },
    start: () => startUnits(units),
  };
}

/** `now`, with what `staged` has changed in `before`. */
function rebased(
  staged: ReadonlySet<string>,
  before: ReadonlySet<string>,
  now: ReadonlySet<string>,
): Set<string> {
  const next = new Set(now);
  for (const id of staged) if (!before.has(id)) next.add(id);
  for (const id of before) if (!staged.has(id)) next.delete(id);
  return next;
}

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}
