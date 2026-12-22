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
