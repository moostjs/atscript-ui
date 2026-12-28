import { useEffect, useState } from "react";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useHydrating } from "@atscript/react-form/internal";
import { useAsUnitTexts, useUnit } from "@atscript/react-form/reactivity";
import {
  createPresets,
  sharedAppPrefs,
  type UseAppPrefsOptions as AppPrefsOptions,
  type PresetsOptions as CorePresetsOptions,
  type PresetSource,
  type ActivePresetView,
} from "@atscript/ui-core/table";
import type {
  AppConfData,
  AsPresetEntryRow,
  PresetCapabilities,
  PresetSnapshot,
  SystemPreset,
} from "@atscript/ui-table";
import { useView } from "./plain";
import { useRequiredPresetsApp } from "./presets-app";

export type { ActivePresetView } from "@atscript/ui-core/table";

export interface UseAppPrefsOptions extends OrUndefined<AppPrefsOptions> {}
/** What `usePresets` takes beside the place of the presets. */
export interface PresetsOptions extends OrUndefined<CorePresetsOptions> {}
export type UsePresetsOptions = PresetsOptions & PresetSource;

export interface UseAppPrefsReturn {
  /** The preferences, `{}` until something is known. */
  prefs: AppConfData;
  loading: boolean;
  /** Why the last request failed. */
  error: unknown;
  /** `false`: the user may not have any (401, 403), or the server has none (404). Hide what changes them. */
  available: boolean;
  reload: () => Promise<void>;
  /** Changes single preferences, at once. When the server refuses, they are taken back and it fails. */
  save: (changes: Partial<AppConfData>) => Promise<void>;
  /** Forgets them, as at a sign-out. */
  reset: () => void;
}

/**
 * The preferences of the signed-in user in this app: appearance, language, time zone. They follow
 * the user to other browsers. All callers with the same `app` and `url` share them, and one
 * request.
 *
 * ```tsx
 * const { prefs, save } = useAppPrefs({ url: "/db/_presets" });
 * return <button onClick={() => save({ appearance: "dark" })}>Dark</button>;
 * ```
 */
export function useAppPrefs(options: UseAppPrefsOptions): UseAppPrefsReturn {
  const app = useRequiredPresetsApp(options.app);
  const texts = useAsUnitTexts();
  const [prefs] = useState(() => sharedAppPrefs({ ...options, app }));
  // In no unit of this component: they stay when the first component that used them goes.
  useEffect(() => {
    prefs.bindTexts(texts);
    prefs.start();
  }, [prefs, texts]);
  const view = useView(prefs.handle);
  return useHydrating() ? { ...view, ...ON_A_SERVER } : view;
}

/** What a server says, which loads nothing. */
const ON_A_SERVER = { prefs: {}, loading: false, error: null, available: true };

export interface UsePresetsReturn {
  /** The stored ones the user sees: the own ones, and the public ones of others. */
  presets: AsPresetEntryRow[];
  systemPresets: SystemPreset[];
  favoriteIds: ReadonlySet<string>;
  /** Id of the preset a table starts with. It may be gone. */
  defaultId: string | null;
  /** What the server lets the user do; `null` while it is not known. */
  capabilities: PresetCapabilities | null;
  /** `false`: the user may not have any (401, 403), or the server has none (404). */
  available: boolean;
  loading: boolean;
  /** Why they could not be loaded. A write that fails throws. */
  error: unknown;
  /** Id of the user, once it is known. */
  currentUser: string | null;
  /** Whether a stored preset is the user's. */
  isOwned: (id: string) => boolean;
  activePresetId: string | null;
  activePreset: ActivePresetView | null;

  reload: () => Promise<void>;
  /** Writes a snapshot into the active preset. */
  savePreset: (snapshot: PresetSnapshot) => Promise<void>;
  /** Writes it into a new one, which is active then. Resolves with its id. */
  savePresetAs: (
    label: string,
    snapshot: PresetSnapshot,
    options?: { public?: boolean },
  ) => Promise<string>;
  renamePreset: (id: string, label: string) => Promise<void>;
  deletePreset: (id: string) => Promise<void>;
  togglePublic: (id: string) => Promise<void>;
  setDefault: (id: string | null) => Promise<void>;
  toggleFav: (id: string) => Promise<void>;
  /** Replaces the whole list of favourites. */
  setFavorites: (ids: string[]) => Promise<void>;
  /** Several writes with one reload after them. */
  batch: <T>(write: () => Promise<T>) => Promise<T>;
}

/**
 * The presets of a table by themselves, without a table: for a page that lists them. Inside a
 * table, `useAsPresetPicker` has them with what is applied.
 */
export function usePresets(options: UsePresetsOptions): UsePresetsReturn {
  const app = useRequiredPresetsApp(options.app);
  const texts = useAsUnitTexts();
  const presets = useUnit(() => createPresets({ ...options, app }, texts));
  return useView(presets.handle, ["isOwned"]);
}
