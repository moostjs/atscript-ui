import type { ClientFactory } from "@atscript/ui";
import {
  fromWireSnapshot,
  invalidatePresetsCache,
  isSystemPresetId,
  PresetsClient,
  PresetsHttpError,
  readPresetLabel,
  type AsPresetEntryRow,
  type PresetData,
  type PresetEntry,
  type PresetScope,
  type PresetStore,
  type UserConfData,
} from "@atscript/ui-table";
import { toValue, watch, type MaybeRefOrGetter } from "../reactivity";

export interface BrowserPresetsOptions {
  /**
   * Whose presets: the id of the signed-in user, on a device that several people use. There are
   * none while it is `undefined`. Without this option all users of the browser share them.
   */
  user?: MaybeRefOrGetter<string | undefined>;
  /** How many presets a table may have. Default 50. */
  limit?: number | undefined;
}

/**
 * Keeps the presets of a table in this browser (`localStorage`), for an app without an endpoint for
 * them: `preset: { store: browserPresets(), tableKey: "orders" }`. The other tabs follow.
 */
export function browserPresets(options: BrowserPresetsOptions = {}): PresetStore {
  const { limit = 50 } = options;
  const userNow = () => ("user" in options ? toValue(options.user) || undefined : "");

  /** The storage and the key of a table. It rejects where there can be no presets. */
  function place({ app, tableKey }: PresetScope): { storage: Storage; key: string } {
    const user = userNow();
    if (user === undefined) throw new PresetsHttpError(401, "Nobody is signed in.");
    return { storage: browserStorage(), key: prefixOf(app, user) + tableKey };
  }

  return {
    capabilities: { presetLimit: limit },
    async list(scope) {
      if (typeof window === "undefined") return [];
      const { storage, key } = place(scope);
      return readEntries(storage, key);
    },
    async put(entry) {
      const { storage, key } = place(entry);
      const entries = readEntries(storage, key);
      const at = entries.findIndex((e) => e.id === entry.id);
      if (at < 0) entries.push(entry);
      else entries[at] = entry;
      writeEntries(storage, key, entries);
    },
    async remove(id, scope) {
      const { storage, key } = place(scope);
      removeEntry(storage, key, id);
    },
    watch(changed, scope) {
      if (typeof window === "undefined") return () => {};
      const isOurs = (key: string | null) => {
        const user = userNow();
        // `null`: all of the storage was emptied.
        return (
          key === null || (user !== undefined && key === prefixOf(scope.app, user) + scope.tableKey)
        );
      };
      const onWrite = (key: string | null) => isOurs(key) && changed();
      const onStorage = (event: StorageEvent) => onWrite(event.key);
      writes.add(onWrite);
      window.addEventListener("storage", onStorage);
      const stopUser = watch(userNow, changed);
      return () => {
        writes.delete(onWrite);
        window.removeEventListener("storage", onStorage);
        stopUser();
      };
    },
  };
}

export interface MoveBrowserPresetsOptions {
  /** The endpoint for presets, such as `/api/presets`. */
  to: string;
  /** The name of the app, as the tables have it. */
  app: string;
  /** Whose presets: the `user` of `browserPresets`, if the app gave one. */
  user?: string | undefined;
  /** Default: the one of the app (`setDefaultClientFactory`). */
  clientFactory?: ClientFactory | undefined;
}

export interface MovedPresets {
  /** How many are on the server now, and no longer in the browser. */
  moved: number;
  /** What the server refused. It is still in the browser. */
  left: { tableKey: string; label: string; error: unknown }[];
}

/**
 * Brings the presets of `browserPresets` to a server, with the default preset of each table. To be
 * called after the sign-in and before the first table. Called again it moves what is left, so
 * nothing when all is there. It rejects when the server cannot be asked at all.
 */
export async function moveBrowserPresets(
  options: MoveBrowserPresetsOptions,
): Promise<MovedPresets> {
  const move = () => moveAll(options);
  // Two tabs would copy everything twice.
  const { locks } = navigator as { locks?: LockManager };
  if (locks) return await locks.request(prefixOf(options.app, options.user ?? ""), move);
  const next = lastMove.then(move, move);
  lastMove = next;
  return next;
}
let lastMove: Promise<unknown> = Promise.resolve();

async function moveAll(options: MoveBrowserPresetsOptions): Promise<MovedPresets> {
  const { to, app, user = "", clientFactory } = options;
  const result: MovedPresets = { moved: 0, left: [] };
  const storage = allowedStorage();
  // Then there is nothing to move either.
  if (!storage) return result;
  const prefix = prefixOf(app, user);
  const keys = Array.from({ length: storage.length }, (_, at) => storage.key(at)!);
  for (const key of keys) {
    if (!key.startsWith(prefix) || key.endsWith(BROKEN)) continue;
    const entries = readEntries(storage, key);
    if (entries.length === 0) continue;
    const tableKey = key.slice(prefix.length);
    const client = new PresetsClient({ url: to, app, tableKey, clientFactory });
    const there = await client.list({ capabilities: false });
    if (there.denied) {
      throw new PresetsHttpError(403, `The endpoint ${to} gives this user no presets.`);
    }
    /** The ids on the server, by those of the browser. */
    const ids = new Map<string, string>();
    for (const entry of entries) {
      if (entry.type !== "preset") continue;
      const { label, content } = entry.data as PresetData;
      try {
        const { id } = await client.savePresetAs(label, content ? fromWireSnapshot(content) : {});
        ids.set(entry.id, id);
        // At once, so that nothing is copied twice when the page closes now.
        const rest = readEntries(storage, key).filter((e) => e.id !== entry.id);
        writeEntries(
          storage,
          key,
          rest.map((e) => withDefault(e, entry.id, id)),
        );
        result.moved++;
      } catch (error) {
        result.left.push({ tableKey, label: readPresetLabel(entry as AsPresetEntryRow), error });
      }
    }
    const conf = entries.find((entry) => entry.type === "userConf");
    if (!conf) continue;
    const wanted = (conf.data as UserConfData).defaultPresetId ?? "";
    const isThere = isSystemPresetId(wanted) || there.presets.some((row) => row.id === wanted);
    const defaultPresetId = isThere ? wanted : ids.get(wanted);
    // The user may have chosen one there already.
    const chosen = (there.userConf?.data as UserConfData | undefined)?.defaultPresetId;
    if (defaultPresetId && !chosen)
      await client.upsertUserConf(there.userConf, { defaultPresetId });
    // One that is left goes on being the default of the browser.
    if (defaultPresetId || !entries.some((entry) => entry.id === wanted)) {
      removeEntry(storage, key, conf.id);
    }
  }
  if (result.moved > 0) invalidatePresetsCache();
  return result;
}

/** The settings of the user with the default preset `from` name it `to`. */
function withDefault(entry: PresetEntry, from: string, to: string): PresetEntry {
  const data = entry.data as UserConfData;
  if (entry.type !== "userConf" || data.defaultPresetId !== from) return entry;
  return { ...entry, data: { ...data, defaultPresetId: to } };
}

/** Who wants to know of a write in this tab: the browser tells the other tabs alone. */
const writes = new Set<(key: string) => void>();

const BROKEN = ":broken";

const prefixOf = (app: string, user: string) =>
  `as-table-presets:${encodeURIComponent(app)}:${encodeURIComponent(user)}:`;

function allowedStorage(): Storage | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    // Cookies and data of pages are forbidden.
    return undefined;
  }
}

/** Throws, as an endpoint that refuses, where the browser allows no storage. */
function browserStorage(): Storage {
  const storage = allowedStorage();
  if (!storage) throw new PresetsHttpError(403, "This browser allows no storage.");
  return storage;
}

function readEntries(storage: Storage, key: string): PresetEntry[] {
  const text = storage.getItem(key);
  if (!text) return [];
  try {
    const entries: unknown = JSON.parse(text);
    if (Array.isArray(entries)) return entries.filter(isEntry);
  } catch {
    // Handled below, as a text of another shape is.
  }
  // eslint-disable-next-line no-console
  console.warn(
    `[atscript-ui] browserPresets: "${key}" cannot be read. It is now "${key + BROKEN}".`,
  );
  try {
    storage.setItem(key + BROKEN, text);
    storage.removeItem(key);
  } catch {
    // No room for a copy: it stays until the next write.
  }
  return [];
}

const isEntry = (entry: unknown): entry is PresetEntry => {
  const { id, data } = (entry ?? {}) as Partial<PresetEntry>;
  return typeof id === "string" && typeof data === "object" && data !== null;
};

function writeEntries(storage: Storage, key: string, entries: PresetEntry[]): void {
  if (entries.length > 0) storage.setItem(key, JSON.stringify(entries));
  else storage.removeItem(key);
  for (const onWrite of writes) onWrite(key);
}

function removeEntry(storage: Storage, key: string, id: string): void {
  writeEntries(
    storage,
    key,
    readEntries(storage, key).filter((entry) => entry.id !== id),
  );
}
