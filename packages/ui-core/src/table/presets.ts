import {
  PresetsClient,
  PresetStoreClient,
  STANDARD_PRESET_ID,
  cachedPresetCapabilities,
  cachedPresetRows,
  isPresetsCacheActive,
  isUnavailableError,
  isSystemPresetId,
  loadPresetCapabilities,
  loadPresetRows,
  presetsCacheKey,
  publishPresetsWrite,
  resolveSystemPresets,
  sharedPresetsClient,
  subscribePresetsCache,
  type AsPresetEntryRow,
  type PresetCapabilities,
  type PresetRows,
  type PresetsCacheListener,
  type PresetsListResult,
  type PresetSnapshot,
  type PresetsAccess,
  type PresetStore,
  type SystemPreset,
  type SystemPresetInput,
  type UserConfData,
} from "@atscript/ui-table";
import { type ClientFactory, type UiTexts } from "@atscript/ui";
import {
  type ComputedRef,
  type Ref,
  type ShallowRef,
  computed,
  ref,
  shallowRef,
  type Unit,
} from "../reactivity";

/** Where the presets are: at an endpoint, or in a store of the app. One of the two. */
export type PresetSource =
  | {
      /** The endpoint for presets, e.g. `"/api/presets"`. */
      url: string;
      store?: undefined;
    }
  | {
      /** A place without an endpoint, such as `browserPresets()`. Made once. */
      store: PresetStore;
      url?: undefined;
    };

export type UsePresetsOptions = PresetsOptions & PresetSource;

export interface PresetsOptions {
  /** The name of the app the presets belong to. Default: the one the app provides. */
  app?: string;
  /** Per-table identifier. Required. */
  tableKey: string;
  /** Custom client factory (auth-configured). */
  clientFactory?: ClientFactory;
  /** Presets the app itself brings along (`sys:*`); they are not stored. */
  systemPresets?: SystemPresetInput[];
  /** Loads the presets at once. Default `true`; else call `reload()`. */
  autoLoad?: boolean;
}

export type ActivePresetView =
  | { kind: "system"; entry: SystemPreset }
  | { kind: "stored"; entry: AsPresetEntryRow };

export interface UsePresetsReturn {
  presets: ShallowRef<AsPresetEntryRow[]>;
  presetsById: ComputedRef<Map<string, AsPresetEntryRow>>;
  userConf: ShallowRef<AsPresetEntryRow | null>;
  /** The favourite preset ids (`userConf.favPresetIds`), stale ones included. */
  favoriteIds: ComputedRef<ReadonlySet<string>>;
  /**
   * The preset id pinned as default (`userConf.defaultPresetId`) as stored —
   * possibly stale, which `state.preset.resolveDefaultId()` falls back from —
   * or `null`.
   */
  defaultId: ComputedRef<string | null>;
  capabilities: Ref<PresetCapabilities | null>;
  systemPresets: ComputedRef<SystemPreset[]>;
  systemPresetsById: ComputedRef<Map<string, SystemPreset>>;
  /** False on 401, 403 or 404 from the initial load — UI hides itself. */
  available: ComputedRef<boolean>;
  /**
   * True while the preset rows load. Capabilities load beside it and never
   * hold it (they arrive in `capabilities`); a load served from the session
   * cache never sets it.
   */
  loading: Ref<boolean>;
  /**
   * Load failure from `reload()`, or null. Mutator failures are NOT recorded
   * here — they rethrow, and the table-state slice's
   * `state.preset.lastError` is the single channel UI renders.
   */
  error: Ref<unknown>;
  /**
   * Authoritative current-user id. `capabilities.userId` when caps are
   * loaded, else best-effort derivation from any private row.
   */
  currentUser: ComputedRef<string | null>;

  /** Currently applied preset id (`sys:*` for system or stored row id). */
  activePresetId: Ref<string | null>;
  /** Resolved view of the active preset (system / stored / null). */
  activePreset: ComputedRef<ActivePresetView | null>;

  /**
   * "Owned by current user" predicate for stored rows. Used by canSave /
   * delete / public-toggle gating. Returns false for system presets.
   */
  isOwned(id: string): boolean;

  reload(): Promise<void>;

  /**
   * Run `fn` with the trailing `reload()` of every mutator (save / saveAs /
   * rename / delete / togglePublic / setDefault / setFavorites / toggleFav)
   * deferred until `fn` resolves. One coalesced reload fires at the end —
   * collapses N round-trips into 1 for batched UI flows like the manage
   * dialog's Save button. Re-entrant; outer batch wins.
   */
  batch<T>(fn: () => Promise<T>): Promise<T>;

  /**
   * Overwrite the active preset's content with `snapshot`, for example what
   * `captureSnapshot()` of a table returns. Throws when the active preset is a
   * system preset (never saveable).
   */
  savePreset(snapshot: PresetSnapshot): Promise<void>;

  /**
   * Create a new preset row. Returns the new id; sets `activePresetId` to
   * it so the picker switches to the new preset.
   */
  savePresetAs(
    label: string,
    snapshot: PresetSnapshot,
    opts?: { public?: boolean },
  ): Promise<string>;

  renamePreset(id: string, label: string): Promise<void>;
  deletePreset(id: string): Promise<void>;
  togglePublic(id: string): Promise<void>;

  /** Pin a preset as default for this `(user, app, tableKey)`. */
  setDefault(id: string | null): Promise<void>;
  /** Toggle a preset's pinned-as-favorite state. */
  toggleFav(id: string): Promise<void>;
  /**
   * Replace the full favorites list in one upsert. Lets a batched UI
   * (e.g. the manage dialog's "Save" button) commit a whole new set instead
   * of N round-trips through {@link toggleFav}.
   */
  setFavorites(ids: string[]): Promise<void>;
}

/** Whether the server stores what is chosen in charts. One that does not say so does not. */
export const takesCharts = (capabilities: PresetCapabilities | null): boolean =>
  !!capabilities?.aspects?.includes("charts");

/** The presets of one table: `start()` loads them once and follows the session cache. */
export interface Presets extends Unit {
  handle: UsePresetsReturn;
}

export function createPresets(opts: UsePresetsOptions & { app: string }, texts: UiTexts): Presets {
  const { app } = opts;
  if (!opts.tableKey) {
    throw new Error("[atscript-ui] usePresets: `tableKey` is required");
  }
  // Session cache: browser only, and only once the app binds the viewer
  // (`setMetaCacheIdentity`) — otherwise a sign-out / sign-in in the same tab
  // could show the previous user's presets.
  const { store, url = "" } = opts;
  // A store needs none: it is read at once, and tells of changes itself.
  const cached = !store && isPresetsCacheActive();
  const cacheKey = presetsCacheKey(url, app, opts.tableKey);
  // The app's UI locale, like the table's: the server answers (errors,
  // preflight messages) in it. A new locale applies to what mounts next.
  const { t } = texts;
  const locale = texts.locale();
  const scope = { app, tableKey: opts.tableKey };
  let ownClient: PresetsAccess | undefined;
  const client = () =>
    (ownClient ??= store
      ? new PresetStoreClient(store, scope, t)
      : new PresetsClient({
          url,
          ...scope,
          client: cached ? sharedPresetsClient(url, opts.clientFactory, locale) : undefined,
          clientFactory: opts.clientFactory,
          locale,
        }));
  const systemPresetsResolved = computed(() => resolveSystemPresets(opts.systemPresets, t));

  const presets = shallowRef<AsPresetEntryRow[]>([]);
  const userConf = shallowRef<AsPresetEntryRow | null>(null);
  // The one read of the userConf row's data: favourites and the pinned default.
  const userConfData = computed(() => (userConf.value?.data ?? {}) as UserConfData);
  const favoriteIds = computed<ReadonlySet<string>>(
    () => new Set(userConfData.value.favPresetIds ?? []),
  );
  const defaultId = computed(() => userConfData.value.defaultPresetId ?? null);
  const capabilities = ref<PresetCapabilities | null>(null);
  const loading = ref(false);
  const error = ref<unknown>(null);
  const denied = ref(false);
  const activePresetId = ref<string | null>(null);

  const available = computed(() => !denied.value);

  const presetsById = computed(() => {
    const map = new Map<string, AsPresetEntryRow>();
    for (const row of presets.value) map.set(row.id, row);
    return map;
  });
  const systemPresetsById = computed(() => {
    const map = new Map<string, SystemPreset>();
    for (const sp of systemPresetsResolved.value) map.set(sp.id, sp);
    return map;
  });

  const activePreset = computed<ActivePresetView | null>(() => {
    const id = activePresetId.value;
    if (!id) return null;
    if (isSystemPresetId(id)) {
      const entry = systemPresetsById.value.get(id);
      return entry ? { kind: "system", entry } : null;
    }
    const entry = presetsById.value.get(id);
    return entry ? { kind: "stored", entry } : null;
  });

  // Read gate guarantees that if `public !== true`, then `user === currentUser`.
  // For public rows the server-stamped `currentUser` (caps → row scan) is the
  // only source that distinguishes own-public from others-public.
  const currentUser = computed<string | null>(() => {
    const fromCaps = capabilities.value?.userId;
    if (typeof fromCaps === "string" && fromCaps.length > 0) return fromCaps;
    for (const row of presets.value) {
      if (row.public !== true && typeof row.user === "string" && row.user.length > 0) {
        return row.user;
      }
    }
    return null;
  });

  function isOwned(id: string): boolean {
    if (isSystemPresetId(id)) return false;
    const row = presetsById.value.get(id);
    if (!row) return false;
    if (row.public !== true) return true;
    const me = currentUser.value;
    return me !== null && row.user === me;
  }

  function applyRows(rows: PresetRows): void {
    denied.value = false;
    presets.value = rows.presets;
    userConf.value = rows.userConf;
  }

  function applyDenied(): void {
    denied.value = true;
    presets.value = [];
    userConf.value = null;
    capabilities.value = null;
  }

  function applyResult(result: PresetsListResult): void {
    if (result.denied) applyDenied();
    else applyRows(result);
  }

  const listener: PresetsCacheListener = {
    onRows: applyRows,
    onCapabilities: (caps) => {
      if (!denied.value) capabilities.value = caps;
    },
    refresh: (full) => {
      void revalidate();
      if (full) void loadCapabilities();
    },
  };
  function fetchRows(force: boolean): Promise<PresetsListResult> {
    const fetch = () => client().list({ capabilities: false });
    return cached ? loadPresetRows(cacheKey, fetch, { force, origin: listener }) : fetch();
  }

  /**
   * Capabilities load beside the rows and never block the first query —
   * only the rows (default preset) and the table definition do. They only
   * gate save / publish / limit UI.
   */
  async function loadCapabilities(): Promise<void> {
    // A cache hit lands synchronously, before the first render.
    const hit = cached ? cachedPresetCapabilities(cacheKey) : undefined;
    if (hit) {
      if (!denied.value) capabilities.value = hit;
      return;
    }
    const fetch = () => client().loadCapabilities();
    try {
      const caps = await (cached ? loadPresetCapabilities(cacheKey, fetch, listener) : fetch());
      if (!denied.value) capabilities.value = caps;
    } catch {
      // Best-effort: the UI degrades gracefully when capabilities are null.
      capabilities.value = null;
    }
  }

  /** Background row refresh: no `loading`, failures keep what is shown. */
  async function revalidate(): Promise<void> {
    try {
      applyResult(await fetchRows(true));
    } catch {
      /* keep the rows on screen; the next load retries */
    }
  }

  /** Somebody else has written into the store, or it is that of another user now. */
  async function followStore(): Promise<void> {
    await revalidate();
    await loadCapabilities();
    const id = activePresetId.value;
    // Deleted there, or of the user before.
    if (id !== null && !isSystemPresetId(id) && !presetsById.value.has(id)) {
      activePresetId.value = STANDARD_PRESET_ID;
    }
  }

  /**
   * @param opts.capabilities — set `false` for refresh-after-mutation calls
   *   (fav-toggle, save, rename, delete, public-toggle, set-default) where
   *   role-derived capabilities can't have changed. Default `true`.
   */
  // Reload-deferral: when batch depth > 0, mutators flag a pending reload
  // and skip their trailing call; one coalesced reload fires when depth
  // returns to zero.
  let batchDepth = 0;
  let reloadPending = false;

  async function maybeReloadAfterMutation(): Promise<void> {
    if (batchDepth > 0) {
      reloadPending = true;
      return;
    }
    await reloadAfterWrite();
  }

  /** The trailing reload of a write: refreshes the shared entry (other mounted tables follow) and tells other tabs. */
  async function reloadAfterWrite(): Promise<void> {
    await reload({ capabilities: false });
    if (cached) publishPresetsWrite(cacheKey);
  }

  async function batch<T>(fn: () => Promise<T>): Promise<T> {
    batchDepth++;
    try {
      return await fn();
    } finally {
      batchDepth--;
      if (batchDepth === 0 && reloadPending) {
        reloadPending = false;
        await reloadAfterWrite();
      }
    }
  }

  async function reload(reloadOpts: { capabilities?: boolean } = {}): Promise<void> {
    if (reloadOpts.capabilities !== false) void loadCapabilities();
    await load(true);
  }

  /** Foreground row load: drives `loading` and `error`. */
  async function load(force: boolean): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      applyResult(await fetchRows(force));
    } catch (err) {
      if (isUnavailableError(err)) {
        applyDenied();
        return;
      }
      error.value = err;
      // eslint-disable-next-line no-console
      console.warn("[atscript-ui] usePresets load failed:", err);
    } finally {
      loading.value = false;
    }
  }

  /**
   * Initial load. From the session cache when it holds this scope: rows are
   * applied synchronously (the default preset resolves with no network
   * wait) and revalidated in the background once past the max age — a
   * revalidation updates the list but never re-applies the default.
   */
  async function initialLoad(): Promise<void> {
    const hit = cached ? cachedPresetRows(cacheKey) : undefined;
    if (hit) applyRows(hit.rows);
    void loadCapabilities();
    // `load` raises `loading` synchronously, before the preset bootstrap looks.
    if (!hit) await load(false);
    else if (!hit.fresh) await revalidate();
  }

  /** Without what a server of before it would refuse, with the whole preset. */
  function contentFor({ charts, ...others }: PresetSnapshot): PresetSnapshot {
    return charts && takesCharts(capabilities.value) ? { ...others, charts } : others;
  }

  async function savePreset(snapshot: PresetSnapshot): Promise<void> {
    const id = activePresetId.value;
    if (!id) throw new Error("[atscript-ui] usePresets.savePreset: no active preset");
    if (isSystemPresetId(id)) {
      throw new Error("[atscript-ui] usePresets.savePreset: system presets cannot be overwritten");
    }
    const row = presetsById.value.get(id);
    const label = row?.label ?? (row?.data as { label?: string } | null)?.label ?? "";
    if (!label) {
      throw new Error("[atscript-ui] usePresets.savePreset: existing preset has no label");
    }
    await client().savePreset(id, label, contentFor(snapshot));
    await maybeReloadAfterMutation();
  }

  async function savePresetAs(
    label: string,
    snapshot: PresetSnapshot,
    saveOpts: { public?: boolean } = {},
  ): Promise<string> {
    const result = await client().savePresetAs(label, contentFor(snapshot), saveOpts);
    await maybeReloadAfterMutation();
    activePresetId.value = result.id;
    return result.id;
  }

  async function renamePreset(id: string, label: string): Promise<void> {
    if (isSystemPresetId(id)) {
      throw new Error("[atscript-ui] usePresets.renamePreset: system presets cannot be renamed");
    }
    await client().renamePreset(id, label);
    await maybeReloadAfterMutation();
  }

  async function deletePreset(id: string): Promise<void> {
    if (isSystemPresetId(id)) {
      throw new Error("[atscript-ui] usePresets.deletePreset: system presets cannot be deleted");
    }
    await client().deletePreset(id);
    if (activePresetId.value === id) {
      // Active row gone — picker falls back to Standard via the table state.
      activePresetId.value = STANDARD_PRESET_ID;
    }
    await maybeReloadAfterMutation();
  }

  async function togglePublic(id: string): Promise<void> {
    if (isSystemPresetId(id)) {
      throw new Error("[atscript-ui] usePresets.togglePublic: system presets are not public");
    }
    const row = presetsById.value.get(id);
    if (!row) return;
    await client().setPublic(id, row.public !== true);
    await maybeReloadAfterMutation();
  }

  // The user's one row (default preset, favourites) is written one write at a time, after
  // the load that says whether it exists: the server refuses a second insert.
  let userConfWrites: Promise<unknown> = Promise.resolve();
  /** Set once this instance inserted the row; its id comes with the next read. */
  let inserted = false;

  /** `patchOf` runs once the writes before it are done. */
  function writeUserConf(patchOf: () => Partial<UserConfData>): Promise<void> {
    const written = userConfWrites.then(async () => {
      if (!userConf.value && inserted) applyResult(await fetchRows(true));
      const patch = patchOf();
      await client().upsertUserConf(userConf.value, patch, currentUser.value ?? undefined);
      // Merged at once, so the picker's filled-in star re-renders before the trailing
      // reload settles.
      if (userConf.value) {
        userConf.value = { ...userConf.value, data: { ...userConf.value.data, ...patch } };
      } else {
        inserted = true;
      }
    });
    userConfWrites = written.catch(() => {});
    return written.then(maybeReloadAfterMutation);
  }

  function setDefault(id: string | null): Promise<void> {
    return writeUserConf(() => ({ defaultPresetId: id ?? undefined }));
  }

  function toggleFav(id: string): Promise<void> {
    return writeUserConf(() => {
      const set = new Set(favoriteIds.value);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { favPresetIds: [...set] };
    });
  }

  function setFavorites(ids: string[]): Promise<void> {
    return writeUserConf(() => ({ favPresetIds: ids }));
  }

  let started = false;

  function start(): () => void {
    const unsubscribe = cached
      ? subscribePresetsCache(cacheKey, listener)
      : (store?.watch?.(() => void followStore(), scope) ?? (() => {}));
    if (opts.autoLoad !== false) {
      if (!started) userConfWrites = initialLoad();
      else if (cached) {
        // What other tables and tabs wrote since the last stop.
        const hit = cachedPresetRows(cacheKey);
        if (hit) applyRows(hit.rows);
        else if (!loading.value) void revalidate();
      } else if (store && !loading.value) void followStore();
    }
    started = true;
    return unsubscribe;
  }

  const handle: UsePresetsReturn = {
    presets,
    presetsById,
    userConf,
    favoriteIds,
    defaultId,
    capabilities,
    systemPresets: systemPresetsResolved,
    systemPresetsById,
    available,
    loading,
    error,
    currentUser,
    activePresetId,
    activePreset,
    isOwned,
    reload,
    batch,
    savePreset,
    savePresetAs,
    renamePreset,
    deletePreset,
    togglePublic,
    setDefault,
    toggleFav,
    setFavorites,
  };
  return { handle, start };
}
