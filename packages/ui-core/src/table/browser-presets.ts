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
  type PresetSnapshot,
  type PresetStore,
  type UserConfData,
} from "@atscript/ui-table";
import { movedPresets } from "./moved-presets";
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

  /** The storage, and what the keys of a table start with. It throws where there can be no presets. */
  function place({ app, tableKey }: PresetScope): { storage: Storage; prefix: string } {
    const user = userNow();
    if (user === undefined) throw new PresetsHttpError(401, "Nobody is signed in.");
    return { storage: browserStorage(), prefix: tablePrefix(app, user, tableKey) };
  }

  return {
    capabilities: { presetLimit: limit },
    async list(scope) {
      if (typeof window === "undefined") return [];
      const { storage, prefix } = place(scope);
      return readEntries(storage, prefix).map(({ entry }) => entry);
    },
    async put(entry) {
      const { storage, prefix } = place(entry);
      writeEntry(storage, prefix + encodeURIComponent(entry.id), entry);
    },
    async remove(id, scope) {
      const { storage, prefix } = place(scope);
      removeEntry(storage, prefix + encodeURIComponent(id));
    },
    watch(changed, scope) {
      if (typeof window === "undefined") return () => {};
      const onWrite = (key: string | null) => {
        const user = userNow();
        // `null`: all of the storage was emptied.
        const isOurs =
          key === null ||
          (user !== undefined && key.startsWith(tablePrefix(scope.app, user, scope.tableKey)));
        if (isOurs) changed();
      };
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
 *
 * A table finds them there by the same `app` and `tableKey`. One that is on the page already can
 * change its `preset` from `store` to `url` then, and keeps the preset it shows.
 */
export async function moveBrowserPresets(
  options: MoveBrowserPresetsOptions,
): Promise<MovedPresets> {
  const move = () => moveAll(options);
  // Two tabs would copy everything twice.
  const { locks } = navigator as { locks?: LockManager };
  if (locks) return await locks.request(userPrefix(options.app, options.user ?? ""), move);
  const next = lastMove.then(move, move);
  lastMove = next;
  return next;
}
let lastMove: Promise<unknown> = Promise.resolve();

async function moveAll(options: MoveBrowserPresetsOptions): Promise<MovedPresets> {
  const { app, user = "" } = options;
  const result: MovedPresets = { moved: 0, left: [] };
  const storage = allowedStorage();
  // Then there is nothing to move either.
  if (!storage) return result;
  const prefix = userPrefix(app, user);
  /** The keys that stay in the browser. */
  const staying = new Set<string>();
  // Again, for what was saved while the others were on their way.
  for (;;) {
    const tables = new Set<string>();
    for (const key of keysOf(storage, prefix)) {
      if (!staying.has(key)) tables.add(key.slice(prefix.length).split(":", 1)[0]!);
    }
    if (tables.size === 0) break;
    for (const table of tables) {
      await moveTable(options, storage, `${prefix}${table}:`, staying, result);
    }
  }
  // Also when nothing was left to move: another tab may have done it while this one waited.
  invalidatePresetsCache();
  return result;
}

async function moveTable(
  { to, app, clientFactory }: MoveBrowserPresetsOptions,
  storage: Storage,
  prefix: string,
  staying: Set<string>,
  result: MovedPresets,
): Promise<void> {
  const entries = readEntries(storage, prefix).filter(({ key }) => !staying.has(key));
  if (entries.length === 0) {
    // What nobody can read.
    for (const key of keysOf(storage, prefix)) staying.add(key);
    return;
  }
  const tableKey = decodeURIComponent(prefix.split(":").at(-2)!);
  const client = new PresetsClient({ url: to, app, tableKey, clientFactory });
  const there = await client.list({ capabilities: false });
  if (there.denied) {
    throw new PresetsHttpError(403, `The endpoint ${to} gives this user no presets.`);
  }
  /** The ids at the server. */
  const ids = new Set(there.presets.map((row) => row.id));
  for (const { key, text, entry } of entries) {
    if (entry.type !== "preset") {
      if (entry.type !== "userConf") staying.add(key);
      continue;
    }
    try {
      const id = await movePreset(client, storage, key, text);
      if (!id) continue;
      renameDefault(storage, prefix, entry.id, id);
      ids.add(id);
      movedPresets.set(entry.id, id);
      result.moved++;
    } catch (error) {
      staying.add(key);
      result.left.push({ tableKey, label: readPresetLabel(entry as AsPresetEntryRow), error });
    }
  }
  // As it is now: the user may have changed it in the meantime.
  const conf = readEntries(storage, prefix).find(({ entry }) => entry.type === "userConf");
  if (!conf) return;
  const wanted = (conf.entry.data as UserConfData).defaultPresetId ?? "";
  // One that is left goes on being the default of the browser.
  if (staying.has(prefix + encodeURIComponent(wanted))) {
    staying.add(conf.key);
    return;
  }
  const isThere = isSystemPresetId(wanted) || ids.has(wanted);
  const defaultPresetId = isThere ? wanted : movedPresets.get(wanted);
  // The user may have chosen one there already.
  const chosen = (there.userConf?.data as UserConfData | undefined)?.defaultPresetId;
  if (defaultPresetId && !chosen) await client.upsertUserConf(there.userConf, { defaultPresetId });
  if (storage.getItem(conf.key) === conf.text) removeEntry(storage, conf.key);
}

function partsOf(stored: string): [label: string, snapshot: PresetSnapshot] {
  const { label, content } = (JSON.parse(stored) as PresetEntry).data as PresetData;
  return [label, content ? fromWireSnapshot(content) : {}];
}

/** Gives its id at the server, or `undefined` when the user has deleted it in the meantime. */
async function movePreset(
  client: PresetsClient,
  storage: Storage,
  key: string,
  text: string,
): Promise<string | undefined> {
  const { id } = await client.savePresetAs(...partsOf(text));
  try {
    for (let sent = text; ;) {
      const now = storage.getItem(key);
      if (now === sent) {
        // Only here, with the word of the server, and at once: nothing is copied twice when the
        // page closes now.
        removeEntry(storage, key);
        return id;
      }
      // Deleted, or changed, while it was on its way.
      if (now === null) {
        await client.deletePreset(id);
        return undefined;
      }
      await client.savePreset(id, ...partsOf(now));
      sent = now;
    }
  } catch (error) {
    // It stays in the browser as it is now, and must not be there twice after the next move.
    await client.deletePreset(id).catch(() => {});
    throw error;
  }
}

/** The default of the browser names the preset at the server, should this move end here. */
function renameDefault(storage: Storage, prefix: string, from: string, to: string): void {
  const conf = readEntries(storage, prefix).find(({ entry }) => entry.type === "userConf");
  const data = conf?.entry.data as UserConfData | undefined;
  if (!conf || data?.defaultPresetId !== from) return;
  try {
    writeEntry(storage, conf.key, { ...conf.entry, data: { ...data, defaultPresetId: to } });
  } catch {
    // The preset is there, and `movedPresets` knows its id.
  }
}

/** Who wants to know of a write in this tab: the browser tells the other tabs alone. */
const writes = new Set<(key: string) => void>();

const BROKEN = ":broken";

/**
 * Each entry has a key of its own, `as-table-presets:<app>:<user>:<table>:<id>`: two tabs that write
 * at the same time never write over each other's entries, and a full storage refuses the new one
 * alone.
 */
const userPrefix = (app: string, user: string) =>
  `as-table-presets:${encodeURIComponent(app)}:${encodeURIComponent(user)}:`;
const tablePrefix = (app: string, user: string, tableKey: string) =>
  `${userPrefix(app, user)}${encodeURIComponent(tableKey)}:`;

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

/** The keys that start with `prefix`, without those of texts that could not be read. */
function keysOf(storage: Storage, prefix: string): string[] {
  const keys: string[] = [];
  for (let at = 0; at < storage.length; at++) {
    const key = storage.key(at);
    if (key?.startsWith(prefix) && !key.endsWith(BROKEN)) keys.push(key);
  }
  return keys;
}

interface StoredEntry {
  key: string;
  text: string;
  entry: PresetEntry;
}

/** The entries of a table, the oldest first. */
function readEntries(storage: Storage, prefix: string): StoredEntry[] {
  const found: StoredEntry[] = [];
  for (const key of keysOf(storage, prefix)) {
    const text = storage.getItem(key);
    if (text === null) continue;
    const entry = entryOf(text);
    if (entry) found.push({ key, text, entry });
    else putAside(storage, key, text);
  }
  return found.sort(
    ({ entry: a }, { entry: b }) =>
      (a.createdAt ?? 0) - (b.createdAt ?? 0) || (a.id < b.id ? -1 : 1),
  );
}

function entryOf(text: string): PresetEntry | undefined {
  try {
    const entry = JSON.parse(text) as PresetEntry | null;
    if (typeof entry?.id === "string" && typeof entry.data === "object" && entry.data) return entry;
  } catch {
    // As a text of another shape.
  }
  return undefined;
}

function putAside(storage: Storage, key: string, text: string): void {
  // eslint-disable-next-line no-console
  console.warn(
    `[atscript-ui] browserPresets: "${key}" cannot be read. It is now "${key + BROKEN}".`,
  );
  // The copy may need the room of the original.
  storage.removeItem(key);
  try {
    storage.setItem(key + BROKEN, text);
  } catch {
    storage.setItem(key, text);
  }
}

function writeEntry(storage: Storage, key: string, entry: PresetEntry): void {
  storage.setItem(key, JSON.stringify(entry));
  for (const onWrite of writes) onWrite(key);
}

function removeEntry(storage: Storage, key: string): void {
  storage.removeItem(key);
  for (const onWrite of writes) onWrite(key);
}
