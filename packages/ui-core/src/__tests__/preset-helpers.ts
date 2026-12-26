import {
  resolveSystemPresets,
  toWireSnapshot,
  type AsPresetEntryRow,
  type PresetAspect,
  type PresetCapabilities,
  type PresetSnapshot,
  type SystemPreset,
} from "@atscript/ui-table";
import { vi, type Mock } from "vitest";
import { computed, ref, shallowRef } from "../reactivity";
import type { UsePresetsReturn } from "../table/presets";
import type { PresetSurface, ReactiveTableState } from "../table/types";

export const ME = "me";

export function presetRow(id: string, over: Partial<AsPresetEntryRow> = {}): AsPresetEntryRow {
  return {
    id,
    type: "preset",
    app: "demo",
    tableKey: "t",
    user: ME,
    label: id,
    data: { label: id },
    createdAt: 0,
    updatedAt: 0,
    ...over,
  } as AsPresetEntryRow;
}

type Write<T> = Mock<(...args: unknown[]) => T>;
const write = (): Write<Promise<void>> => vi.fn(async () => {});

/** A table state with the preset surface alone; its writes are mocks that change nothing. */
export function presetState(rows: AsPresetEntryRow[], system: SystemPreset[] = []) {
  const presets = shallowRef(rows);
  const presetsById = computed(() => new Map(presets.value.map((row) => [row.id, row])));
  const favorites = shallowRef<string[]>([]);
  const defaultId = ref<string | null>(null);
  const capabilities = ref<PresetCapabilities | null>(null);
  const lastError = shallowRef<Error | null>(null);
  const aspects: PresetAspect[] = ["columns", "filters"];
  const writes = {
    saveActive: write(),
    saveAs: vi.fn(async () => "new") as Write<Promise<string>>,
    rename: write(),
    remove: write(),
    togglePublic: write(),
    setDefault: write(),
    setFavorites: write(),
    apply: vi.fn() as Write<void>,
    resetActive: vi.fn() as Write<void>,
  };
  const isDirty = ref(false);
  const canSaveActive = ref(false);
  const activeId = ref<string | null>(null);
  const dialogOpen = ref(false);
  const preset = {
    presets,
    presetsById,
    favoriteIds: computed(() => new Set(favorites.value)),
    defaultId: computed(() => defaultId.value),
    capabilities,
    systemPresets: computed(() => system),
    systemPresetsById: computed(() => new Map(system.map((p) => [p.id, p]))),
    availableAspects: aspects,
    ownedAspects: (id: string | null) => (id === "narrow" ? ["columns"] : aspects),
    activeId,
    isDirty,
    canSaveActive,
    currentUser: computed(() => ME),
    isOwned: (id: string) => presetsById.value.get(id)?.user === ME,
    dialogOpen,
    batch: (fn: () => Promise<unknown>) => fn(),
    lastError,
    ...writes,
  } as unknown as PresetSurface;
  return {
    state: { preset } as unknown as ReactiveTableState,
    presets,
    favorites,
    defaultId,
    capabilities,
    lastError,
    isDirty,
    canSaveActive,
    activeId,
    dialogOpen,
    writes,
  };
}

/** Loaded presets of the user, by id; `savePreset` is a mock. `defaultId`: the table starts with it. */
export function presetsHandle(content: Record<string, PresetSnapshot>, defaultId?: string) {
  const rows = Object.entries(content).map(([id, snapshot]) =>
    presetRow(id, { data: { label: id, content: toWireSnapshot(snapshot) } } as never),
  );
  const system = resolveSystemPresets();
  const savePreset = vi.fn<(snapshot: PresetSnapshot) => Promise<void>>(async () => {});
  const handle = {
    presets: shallowRef(rows),
    presetsById: computed(() => new Map(rows.map((row) => [row.id, row]))),
    userConf: shallowRef(null),
    favoriteIds: computed(() => new Set<string>()),
    defaultId: computed(() => defaultId ?? null),
    capabilities: ref(null),
    systemPresets: computed(() => system),
    systemPresetsById: computed(() => new Map(system.map((p) => [p.id, p]))),
    available: computed(() => true),
    loading: ref(false),
    error: ref(null),
    currentUser: computed(() => ME),
    activePresetId: ref<string | null>(null),
    activePreset: computed(() => null),
    isOwned: () => true,
    savePreset,
  } as unknown as UsePresetsReturn;
  return { handle, savePreset };
}
