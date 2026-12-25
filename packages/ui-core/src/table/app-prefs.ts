import {
  computed,
  effectScope,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type Unit,
  type WritableComputedRef,
} from "../reactivity";
import {
  AppPrefsClient,
  isUnavailableError,
  type AppConfData,
  type AsPresetEntryRow,
} from "@atscript/ui-table";
import { getUiTexts, type ClientFactory, type UiTexts } from "@atscript/ui";

export interface UseAppPrefsOptions {
  /** The name of the app the preferences belong to. Default: the one the app provides for its presets. */
  app?: string;
  /** Presets controller URL, e.g. `"/db/_presets"`. */
  url: string;
  /** Custom client factory (auth-configured). Defaults to `getDefaultClientFactory()`. */
  clientFactory?: ClientFactory;
  /** Loads the preferences at once. Default `true`; else call `reload()`. */
  autoLoad?: boolean;
  /**
   * Keeps the last preferences in `localStorage`, one entry per app: the next
   * page shows them at once instead of the defaults, also when the request
   * fails. The server's answer replaces them, so another user who signs in sees
   * the previous one's until it arrives. Default `true`.
   */
  cache?: boolean;
}

export interface UseAppPrefsReturn {
  /**
   * The preferences: `{}` until something is known. Change them with `save()`.
   */
  prefs: WritableComputedRef<AppConfData>;
  loading: Ref<boolean>;
  /** Last non-auth error, or `null`. Auth errors flip `available` instead. */
  error: Ref<unknown>;
  /** False on 401, 403 or 404 from the initial load; UI should hide pref-bound controls. */
  available: ComputedRef<boolean>;
  reload(): Promise<void>;
  /**
   * Optimistic shallow-merge save. The local `prefs` is updated immediately
   * for snappy UI; on server error the optimistic write is rolled back and
   * the error is re-thrown for the caller to surface.
   */
  save(patch: Partial<AppConfData>): Promise<void>;
  /** Drop in-memory state. Useful from sign-out flows. */
  reset(): void;
}

/** The options of {@link createAppPrefs}: the app is known. */
export type AppPrefsOptions = UseAppPrefsOptions & { app: string };

/**
 * The preferences of the user in one app. The start reads the cached ones and asks the server
 * (once); while started, they follow the other instances and tabs of the app.
 */
export interface AppPrefs extends Unit {
  handle: UseAppPrefsReturn;
  /** The texts whose UI locale the requests are asked in; the first ones stay. */
  bindTexts: (texts: UiTexts) => void;
}

type Message =
  | { type: "save"; prefs: AppConfData; row: AsPresetEntryRow | null }
  | { type: "reset" };

/** Reach the instances of the same app with another `url`, in this window. */
const LISTENERS = new Set<(app: string, message: Message) => void>();

const CACHE_PREFIX = "as-app-prefs";

export function createAppPrefs(opts: AppPrefsOptions): AppPrefs {
  const { app } = opts;
  let texts: UiTexts | undefined;
  const client = new AppPrefsClient({
    url: opts.url,
    app,
    clientFactory: opts.clientFactory,
    // Each request asks in the app's UI locale of the moment.
    locale: () => (texts ?? getUiTexts()).locale(),
  });

  // What is shown; `null`: nothing known.
  const shown = ref<AppConfData | null>(null);
  const cache =
    opts.cache === false ? undefined : createCache(`${CACHE_PREFIX}:${app}`, shown, adopt);
  function clear(): void {
    shown.value = null;
    cache?.remove();
  }

  // The saves under way, laid over what the server holds: a load that answers meanwhile
  // keeps them, and a refused one takes back its own change only.
  let confirmed: AppConfData = {};
  const pending: Partial<AppConfData>[] = [];
  function show(): void {
    shown.value = Object.assign({}, confirmed, ...pending);
  }
  function confirm(data: AppConfData | null): void {
    confirmed = { ...data };
    show();
  }
  /**
   * Takes over what another tab or instance has. Not for what is being saved here: the other one
   * holds the old value, or this change, which may still be refused.
   */
  function adopt(data: AppConfData | null): void {
    if (pending.length === 0) {
      shown.value = data && { ...data };
      return;
    }
    const next: Record<string, unknown> = { ...data };
    const held: Record<string, unknown> = { ...confirmed };
    for (const key of pending.flatMap((patch) => Object.keys(patch))) {
      if (key in held) next[key] = held[key];
      else delete next[key];
    }
    confirm(next);
  }

  // One write at a time, after the load that says whether the row exists: the server
  // keeps one row per user, so a second insert is refused.
  let loaded: Promise<void> = Promise.resolve();
  let writes: Promise<unknown> = Promise.resolve();
  const existing = shallowRef<AsPresetEntryRow | null>(null);
  const loading = ref(false);
  const error = ref<unknown>(null);
  const denied = ref(false);

  function deny(): void {
    denied.value = true;
    clear();
    existing.value = null;
  }

  let asked = false;
  function reload(): Promise<void> {
    asked = true;
    return (loaded = load());
  }
  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      const result = await client.load();
      if (result.denied) {
        deny();
        return;
      }
      denied.value = false;
      confirm(result.prefs);
      existing.value = result.row;
    } catch (err) {
      if (isUnavailableError(err)) {
        deny();
        return;
      }
      error.value = err;
      // eslint-disable-next-line no-console
      console.warn("[atscript-ui] useAppPrefs load failed:", err);
    } finally {
      loading.value = false;
    }
  }

  function save(patch: Partial<AppConfData>): Promise<void> {
    if (pending.length === 0) confirmed = { ...shown.value };
    pending.push(patch);
    show();
    const written = writes.then(() => loaded).then(() => write(patch));
    writes = written.catch(() => {});
    return written;
  }
  async function write(patch: Partial<AppConfData>): Promise<void> {
    // `reset()` dropped it
    if (!pending.includes(patch)) return;
    try {
      const id = await client.save(existing.value, patch);
      if (!pending.includes(patch)) return;
      pending.splice(pending.indexOf(patch), 1);
      confirm({ ...confirmed, ...patch });
      // What the server holds: a save still under way may be refused.
      const prefs = { ...confirmed };
      if (!existing.value && id) {
        existing.value = {
          id,
          type: "appConf",
          app,
          user: "",
          data: prefs,
          createdAt: 0,
          updatedAt: 0,
        };
      }
      // With the row: the others then update it instead of inserting another.
      tell({ type: "save", prefs, row: existing.value });
    } catch (err) {
      if (pending.includes(patch)) {
        pending.splice(pending.indexOf(patch), 1);
        show();
      }
      throw err;
    }
  }

  /** Drops what this instance holds, the saves under way included. */
  function forget(): void {
    confirmed = {};
    pending.length = 0;
    clear();
    existing.value = null;
  }

  // ── The other instances and tabs ──────────────────────────
  let channel: BroadcastChannel | null = null;
  function tell(message: Message): void {
    for (const listener of LISTENERS) listener(app, message);
    channel?.postMessage(message);
  }
  function hear(message: Message): void {
    if (message.type === "reset") forget();
    else if (message.type === "save") {
      adopt(message.prefs);
      if (message.row && !existing.value) existing.value = message.row;
    }
  }
  const listener = (from: string, message: Message) => {
    if (from === app) hear(message);
  };

  return {
    handle: {
      prefs: computed<AppConfData>({
        get: () => shown.value ?? {},
        set: (value) => {
          shown.value = value;
        },
      }),
      loading,
      error,
      available: computed(() => !denied.value),
      reload,
      save,
      reset() {
        forget();
        error.value = null;
        denied.value = false;
        tell({ type: "reset" });
      },
    },
    bindTexts(own) {
      texts ??= own;
    },
    start() {
      // A server render shows the defaults and asks nothing.
      if (typeof window === "undefined") return () => {};
      const stopCache = cache?.start();
      LISTENERS.add(listener);
      channel = openChannel(app);
      channel?.addEventListener("message", (event: MessageEvent) => {
        const message = event.data as Message | null;
        if (message && typeof message === "object") hear(message);
      });
      if (opts.autoLoad !== false && !asked) void reload();
      return () => {
        stopCache?.();
        LISTENERS.delete(listener);
        channel?.close();
        channel = null;
      };
    },
  };
}

function openChannel(app: string): BroadcastChannel | null {
  if (typeof BroadcastChannel !== "function") return null;
  try {
    return new BroadcastChannel(`${CACHE_PREFIX}:${app}`);
  } catch {
    return null;
  }
}

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined; // sandboxed iframes
  }
}

/** Keeps `value` and the `localStorage` entry `key` the same while started. `adopt`: sets it to what was read. */
function createCache(
  key: string,
  value: Ref<AppConfData | null>,
  adopt: (data: AppConfData | null) => void,
): Unit & { remove: () => void } {
  // What was read is not written back: the storage may hold a newer value of another tab.
  let reading = false;
  function read(raw: string | null | undefined): void {
    reading = true;
    try {
      adopt(raw ? (JSON.parse(raw) as AppConfData) : null);
    } catch (err) {
      console.error("[atscript-ui] useAppPrefs: corrupted localStorage entry, ignoring", err);
    } finally {
      reading = false;
    }
  }
  // The browser tells only the other documents of a write; this one is told here.
  function write(): void {
    if (reading) return;
    const area = storage();
    if (!area) return;
    const newValue = value.value === null ? null : JSON.stringify(value.value);
    const oldValue = area.getItem(key);
    if (newValue === oldValue) return;
    try {
      if (newValue === null) area.removeItem(key);
      else area.setItem(key, newValue);
      window.dispatchEvent(
        new StorageEvent("storage", { key, oldValue, newValue, storageArea: area }),
      );
    } catch (err) {
      console.error("[atscript-ui] useAppPrefs: localStorage write failed", err); // the quota
    }
  }
  function onStorage(event: StorageEvent): void {
    if (event.storageArea !== storage()) return;
    // No key: the whole storage was cleared.
    if (event.key === null) read(null);
    else if (event.key === key && event.newValue !== JSON.stringify(value.value)) {
      read(event.newValue);
    }
  }
  return {
    // Also an entry another tab wrote while `value` was `null` already.
    remove() {
      if (typeof window !== "undefined") storage()?.removeItem(key);
    },
    start() {
      // On a start after a stop, what was saved meanwhile stays.
      if (value.value === null) read(storage()?.getItem(key));
      else write();
      window.addEventListener("storage", onStorage, { passive: true });
      const stop = watch(value, write, { flush: "sync", deep: true });
      return () => {
        stop();
        window.removeEventListener("storage", onStorage);
      };
    },
  };
}

// ── One instance per app and URL ────────────────────────────

interface SharedAppPrefs {
  prefs: AppPrefs;
  cache: boolean;
  stop?: () => void;
}
const SHARED = new Map<string, SharedAppPrefs>();
const sharedKey = (app: string, url: string) => `${app}|${url}`;

/**
 * The instance all callers with the same `(app, url)` share, so that several widgets make one
 * request. It runs from the first `start()` on: views come and go, so their stops leave it running,
 * until {@link disposeAppPrefs}.
 */
export function sharedAppPrefs(opts: AppPrefsOptions): AppPrefs {
  const key = sharedKey(opts.app, opts.url);
  const cache = opts.cache !== false;
  let shared = SHARED.get(key);
  if (!shared) {
    shared = { prefs: createAppPrefs(opts), cache };
    SHARED.set(key, shared);
  } else if (shared.cache !== cache) {
    // eslint-disable-next-line no-console
    console.warn(
      `[atscript-ui] useAppPrefs("${opts.app}", "${opts.url}"): cache=${cache} ignored — first caller registered cache=${shared.cache}.`,
    );
  }
  const own = shared;
  return {
    ...own.prefs,
    start() {
      if (!own.stop) {
        // Detached: the view that starts it goes, the instance stays.
        const scope = effectScope(true);
        const stop = scope.run(() => own.prefs.start())!;
        own.stop = () => {
          stop();
          scope.stop();
        };
      }
      return () => {};
    },
  };
}

/** Stops the shared instance of `(app, url)` and forgets it. */
export function disposeAppPrefs(app: string, url: string): void {
  const key = sharedKey(app, url);
  SHARED.get(key)?.stop?.();
  SHARED.delete(key);
}
