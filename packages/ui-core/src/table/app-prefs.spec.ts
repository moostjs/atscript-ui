import type { Client } from "@atscript/db-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { createAppPrefs, disposeAppPrefs, sharedAppPrefs } from "./app-prefs";
import { countListeners } from "../__tests__/dom-helpers";
import { flushPromises } from "../__tests__/table-helpers";

const KEY = "as-app-prefs:demo";
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

/** Another tab wrote to the storage. */
const tell = (key: string | null, newValue: string | null) =>
  window.dispatchEvent(new StorageEvent("storage", { key, newValue, storageArea: localStorage }));

const row = (data: Record<string, unknown>) => ({
  id: "1",
  type: "appConf",
  app: "demo",
  user: "me",
  data,
  createdAt: 0,
  updatedAt: 0,
});

function setup(data: Record<string, unknown> | undefined, opts: { url?: string } = {}) {
  const query = vi.fn(async () => (data ? [row(data)] : []));
  const client = {
    query,
    insert: vi.fn(async () => ({ insertedId: "1" })),
    update: vi.fn(async () => ({})),
  };
  const options = {
    app: "demo",
    url: opts.url ?? "/p",
    clientFactory: () => client as unknown as Client,
  };
  return { query, client, options };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  disposeAppPrefs("demo", "/p");
  vi.restoreAllMocks();
});

describe("createAppPrefs", () => {
  it("reads and asks nothing before its start", async () => {
    localStorage.setItem(KEY, JSON.stringify({ appearance: "dark" }));
    const { query, options } = setup({ appearance: "light" });
    const listeners = countListeners(window);
    const unit = createAppPrefs(options);
    const { handle } = unit;
    await flushPromises();
    expect(handle.prefs.value).toEqual({});
    expect(query).not.toHaveBeenCalled();
    expect(listeners()).toBe(0);
    const stop = unit.start();
    expect(handle.prefs.value).toEqual({ appearance: "dark" });
    await flushPromises();
    expect(handle.prefs.value).toEqual({ appearance: "light" });
    expect(stored()).toEqual({ appearance: "light" });
    stop();
  });

  it("asks once over a start, a stop and a start, and leaves nothing behind", async () => {
    const { query, options } = setup({ appearance: "light" });
    const listeners = countListeners(window);
    const unit = createAppPrefs(options);
    const { handle } = unit;
    unit.start()();
    expect(listeners()).toBe(0);
    const stop = unit.start();
    await flushPromises();
    expect(query).toHaveBeenCalledTimes(1);
    expect(handle.prefs.value).toEqual({ appearance: "light" });
    stop();
    expect(listeners()).toBe(0);
  });

  it("caches every change, also two at once", async () => {
    const { options } = setup({});
    const unit = createAppPrefs(options);
    const { handle } = unit;
    const stop = unit.start();
    await flushPromises();
    const saves = [handle.save({ appearance: "dark" }), handle.save({ language: "de" })];
    expect(stored()).toEqual({ appearance: "dark", language: "de" });
    await Promise.all(saves);
    handle.reset();
    expect(localStorage.getItem(KEY)).toBeNull();
    stop();
  });

  it("follows the cache of another tab, and a cleared storage", async () => {
    const { options } = setup(undefined);
    const unit = createAppPrefs({ ...options, autoLoad: false });
    const { handle } = unit;
    const stop = unit.start();
    tell(KEY, JSON.stringify({ language: "fr" }));
    expect(handle.prefs.value).toEqual({ language: "fr" });
    tell("other", "{}");
    expect(handle.prefs.value).toEqual({ language: "fr" });
    tell(null, null);
    expect(handle.prefs.value).toEqual({});
    stop();
  });

  it("writes nothing back of what another tab wrote", () => {
    const { options } = setup(undefined);
    const unit = createAppPrefs({ ...options, autoLoad: false });
    const stop = unit.start();
    const newest = JSON.stringify({ language: "de" });
    localStorage.setItem(KEY, newest);
    const written = vi.fn();
    window.addEventListener("storage", written);
    // The event of an older write comes late.
    tell(KEY, JSON.stringify({ language: "fr" }));
    expect(localStorage.getItem(KEY)).toBe(newest);
    tell(null, null);
    expect(localStorage.getItem(KEY)).toBe(newest);
    tell(KEY, newest);
    expect(unit.handle.prefs.value).toEqual({ language: "de" });
    // The three from here: a write tells this window too.
    expect(written).toHaveBeenCalledTimes(3);
    window.removeEventListener("storage", written);
    stop();
  });

  it("tells the instances of the same app, with the row, while they are started", async () => {
    const a = createAppPrefs(setup({}).options);
    const other = setup(undefined, { url: "/q" });
    const b = createAppPrefs({ ...other.options, cache: false, autoLoad: false });
    const [stopA, stopB] = [a.start(), b.start()];
    await flushPromises();
    await a.handle.save({ appearance: "dark" });
    expect(b.handle.prefs.value).toEqual({ appearance: "dark" });
    await b.handle.save({ language: "de" });
    expect(other.client.insert).not.toHaveBeenCalled();
    stopB();
    await a.handle.save({ appearance: "light" });
    expect(b.handle.prefs.value).toMatchObject({ appearance: "dark" });
    stopA();
  });
});

// WHY: what another tab wrote took the place of a change whose request was still on its way: a
// switched theme fell back until the server had answered.
describe("a save under way while another tab writes", () => {
  async function saving(change: Record<string, unknown>) {
    const { client, options } = setup({ appearance: "light", density: "cozy" });
    const unit = createAppPrefs(options);
    const { handle } = unit;
    const stop = unit.start();
    await flushPromises();
    let answer!: { resolve: (value: object) => void; reject: (error: Error) => void };
    client.update.mockReturnValueOnce(
      new Promise((resolve, reject) => (answer = { resolve, reject })),
    );
    const saved = handle.save(change);
    await flushPromises();
    return { handle, answer, saved, stop };
  }
  /** As the browser does: the storage holds it when the event comes. */
  function write(prefs: Record<string, unknown> | null) {
    const value = prefs && JSON.stringify(prefs);
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
    tell(KEY, value);
  }

  it("shows both changes at once, and keeps both", async () => {
    const { handle, answer, saved, stop } = await saving({ appearance: "dark" });
    const other = { appearance: "light", density: "compact" };
    write(other);
    expect(handle.prefs.value).toEqual({ appearance: "dark", density: "compact" });
    // Not written back: two tabs that save the same preference would answer each other for ever.
    expect(stored()).toEqual(other);
    answer.resolve({});
    await saved;
    expect(handle.prefs.value).toEqual({ appearance: "dark", density: "compact" });
    expect(stored()).toEqual(handle.prefs.value);
    stop();
  });

  it("refused, takes back its own change alone", async () => {
    const { handle, answer, saved, stop } = await saving({ appearance: "dark", language: "de" });
    // The other tab has seen the change, and wrote it with its own.
    write({ appearance: "dark", language: "de", density: "compact" });
    answer.reject(new Error("refused"));
    await expect(saved).rejects.toThrow("refused");
    expect(handle.prefs.value).toEqual({ appearance: "light", density: "compact" });
    expect(stored()).toEqual(handle.prefs.value);
    stop();
  });

  it("goes on showing its change when the storage is cleared", async () => {
    const { handle, answer, saved, stop } = await saving({ appearance: "dark" });
    write(null);
    expect(handle.prefs.value).toEqual({ appearance: "dark" });
    answer.resolve({});
    await saved;
    expect(stored()).toEqual({ appearance: "dark" });
    stop();
  });

  it("another instance's save, which had seen the change, does not keep a refused one", async () => {
    const { handle, answer, saved, stop } = await saving({ appearance: "dark" });
    const other = createAppPrefs({
      ...setup(undefined, { url: "/q" }).options,
      autoLoad: false,
    });
    const stopOther = other.start();
    other.handle.prefs.value = { appearance: "dark", density: "cozy" };
    await other.handle.save({ density: "compact" });
    expect(handle.prefs.value).toEqual({ appearance: "dark", density: "compact" });
    answer.reject(new Error("refused"));
    await expect(saved).rejects.toThrow("refused");
    expect(handle.prefs.value).toEqual({ appearance: "light", density: "compact" });
    stopOther();
    stop();
  });
});

describe("sharedAppPrefs", () => {
  it("is one instance per app and URL, running until it is disposed", async () => {
    const { query, options } = setup({ appearance: "dark" });
    const first = sharedAppPrefs(options);
    const second = sharedAppPrefs(options);
    expect(second.handle).toBe(first.handle);
    first.start()();
    second.start();
    await flushPromises();
    expect(query).toHaveBeenCalledTimes(1);
    expect(first.handle.prefs.value).toEqual({ appearance: "dark" });
    disposeAppPrefs("demo", "/p");
    expect(sharedAppPrefs(options).handle).not.toBe(first.handle);
  });

  it("outlives the scope it is started in", async () => {
    const { options } = setup({});
    const listeners = countListeners(window);
    const scope = effectScope();
    const prefs = scope.run(() => {
      const shared = sharedAppPrefs(options);
      shared.start();
      return shared;
    })!;
    await flushPromises();
    scope.stop();
    await prefs.handle.save({ appearance: "dark" });
    expect(stored()).toEqual({ appearance: "dark" });
    disposeAppPrefs("demo", "/p");
    expect(listeners()).toBe(0);
    prefs.handle.prefs.value = { appearance: "light" };
    expect(stored()).toEqual({ appearance: "dark" });
  });
});
