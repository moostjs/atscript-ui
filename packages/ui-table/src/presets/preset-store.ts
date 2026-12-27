import type { UiT } from "@atscript/ui";

import { derivePresetAspects, PRESET_ASPECTS } from "./preset-aspects";
import type {
  AsPresetEntryRow,
  PresetCapabilities,
  PresetData,
  UserConfData,
} from "./preset-data-types";
import { userConfId } from "./preset-id";
import type { PresetSnapshot } from "./preset-types";
import { toWireSnapshot } from "./preset-wire";
import {
  isUnavailableError,
  type PresetsClient,
  type PresetsListResult,
  type PresetsSaveAsOptions,
  type PresetsSaveResult,
} from "./presets-client";

/** The table whose presets are meant. */
export interface PresetScope {
  app: string;
  tableKey: string;
}

/** What a {@link PresetStore} keeps: a preset, or the default preset and the favourites of the user. */
export interface PresetEntry extends PresetScope {
  id: string;
  type: "preset" | "userConf";
  data: PresetData | UserConfData;
  /** Whose it is. Left out: the user's own. */
  user?: string;
  /** The name of `user`, for others. */
  userLabel?: string;
  /** Others see it too. */
  public?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

/**
 * A place for the presets of an app without an endpoint for them: `preset: { store, tableKey }`. It
 * gets whole entries, and needs to know nothing of what is in their `data`. A function that rejects
 * with a `PresetsHttpError` of the status 401, 403 or 404 in `list` hides the presets.
 */
export interface PresetStore {
  /** The entries the user sees in this table. */
  list(scope: PresetScope): Promise<PresetEntry[]>;
  /** Writes a new entry, or the whole of the one with this `id`. */
  put(entry: PresetEntry): Promise<void>;
  remove(id: string, scope: PresetScope): Promise<void>;
  /** Calls `changed` when somebody else has written, such as another tab. Returns what ends it. */
  watch?(changed: () => void, scope: PresetScope): () => void;
  /** Default: no limit, nobody may publish, all parts of a view are kept, and the user is `"me"`. */
  capabilities?: Partial<PresetCapabilities>;
}

/**
 * What the presets of a table are read and written with.
 *
 * @internal
 */
export type PresetsAccess = Pick<
  PresetsClient,
  | "list"
  | "loadCapabilities"
  | "savePreset"
  | "savePresetAs"
  | "renamePreset"
  | "setPublic"
  | "deletePreset"
  | "upsertUserConf"
>;

/**
 * `PresetsClient` over a store: what an endpoint does with an entry is done here.
 *
 * @internal
 */
export class PresetStoreClient implements PresetsAccess {
  constructor(
    private readonly store: PresetStore,
    private readonly scope: PresetScope,
    private readonly t: UiT,
  ) {}

  private get capabilities(): PresetCapabilities {
    return {
      canPublish: false,
      presetLimit: Infinity,
      userId: "me",
      // Whole entries go to it, whatever is in them.
      aspects: PRESET_ASPECTS,
      ...this.store.capabilities,
    };
  }

  async list(opts: { capabilities?: boolean } = {}): Promise<PresetsListResult> {
    const capabilities = opts.capabilities === false ? undefined : this.capabilities;
    try {
      const presets: AsPresetEntryRow[] = [];
      let userConf: AsPresetEntryRow | null = null;
      for (const entry of await this.store.list(this.scope)) {
        const row = this.rowOf(entry);
        if (entry.type === "preset") presets.push(row);
        else if (entry.type === "userConf") userConf = row;
      }
      return { presets, userConf, capabilities, denied: false };
    } catch (err) {
      if (!isUnavailableError(err)) throw err;
      return { presets: [], userConf: null, capabilities: null, denied: true };
    }
  }

  async loadCapabilities(): Promise<PresetCapabilities> {
    return this.capabilities;
  }

  savePreset(id: string, label: string, snapshot: PresetSnapshot): Promise<void> {
    return this.change(id, { data: { label, content: toWireSnapshot(snapshot) } });
  }

  async savePresetAs(
    label: string,
    snapshot: PresetSnapshot,
    opts: PresetsSaveAsOptions = {},
  ): Promise<PresetsSaveResult> {
    const { presetLimit, userId } = this.capabilities;
    const entries = await this.store.list(this.scope);
    const own = entries.filter((e) => e.type === "preset" && (e.user ?? userId) === userId);
    if (own.length >= presetLimit) {
      throw new Error(this.t("UI_PRESET_LIMIT_REACHED", { limit: presetLimit }));
    }
    const id = newId();
    await this.put({
      ...this.scope,
      id,
      type: "preset",
      ...(opts.public === true && { public: true }),
      data: { label, content: toWireSnapshot(snapshot) },
      createdAt: Date.now(),
    });
    return { id };
  }

  renamePreset(id: string, label: string): Promise<void> {
    return this.change(id, { data: { label } });
  }

  setPublic(id: string, value: boolean): Promise<void> {
    return this.change(id, { public: value });
  }

  async deletePreset(id: string): Promise<void> {
    await this.store.remove(id, this.scope);
  }

  /** The entry as it is now counts, not `existing`: another tab may have written it since. */
  async upsertUserConf(
    existing: AsPresetEntryRow | null,
    patch: Partial<UserConfData>,
    user = this.capabilities.userId,
  ): Promise<void> {
    const id = existing?.id ?? userConfId(user, this.scope.app, this.scope.tableKey);
    const entry = (await this.store.list(this.scope)).find((e) => e.type === "userConf");
    await this.put({
      ...this.scope,
      id,
      type: "userConf",
      createdAt: Date.now(),
      ...entry,
      data: { ...entry?.data, ...patch },
    });
  }

  private async change(
    id: string,
    { data, ...patch }: { data?: Partial<PresetData>; public?: boolean },
  ): Promise<void> {
    const entry = (await this.store.list(this.scope)).find((e) => e.id === id);
    // Deleted in the meantime.
    if (!entry) throw new Error(this.t("UI_PRESET_SAVE_FAILED"));
    await this.put({ ...entry, ...patch, data: { ...entry.data, ...data } as PresetData });
  }

  private async put(entry: PresetEntry): Promise<void> {
    try {
      await this.store.put({ ...entry, updatedAt: Date.now() });
    } catch (err) {
      throw isFullError(err) ? new Error(this.t("UI_PRESET_STORE_FULL"), { cause: err }) : err;
    }
  }

  private rowOf(entry: PresetEntry): AsPresetEntryRow {
    const { label, content } = entry.data as PresetData;
    return {
      createdAt: 0,
      updatedAt: 0,
      ...entry,
      user: entry.user ?? this.capabilities.userId,
      ...(entry.type === "preset" && { label, aspects: derivePresetAspects(content) }),
    };
  }
}

/** The storage of a browser has no room; Firefox has had a name of its own. */
const isFullError = (err: unknown): boolean =>
  err instanceof Error &&
  (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");

/** Also on a page without HTTPS, where `randomUUID` is missing. */
function newId(): string {
  const { crypto } = globalThis;
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
