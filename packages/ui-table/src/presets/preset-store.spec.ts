import { getUiTexts } from "@atscript/ui";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRESET_ASPECTS } from "./preset-aspects";
import { PresetStoreClient, type PresetEntry, type PresetStore } from "./preset-store";
import { PresetsHttpError } from "./presets-client";

const scope = { app: "shop", tableKey: "orders" };
const { t } = getUiTexts();

/** A store of an app, as short as it can be. */
function memory(over: Partial<PresetStore> = {}) {
  const entries = new Map<string, PresetEntry>();
  const store: PresetStore = {
    list: async () => [...entries.values()],
    put: async (entry) => void entries.set(entry.id, entry),
    remove: async (id) => void entries.delete(id),
    ...over,
  };
  return { entries, store, client: new PresetStoreClient(store, scope, t) };
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1000 });
  return () => vi.useRealTimers();
});

describe("PresetStoreClient", () => {
  it("writes whole entries and reads them as rows of the user", async () => {
    const { client, entries } = memory();
    const { id } = await client.savePresetAs("Open", { filters: ["status"], sorters: [] });
    expect([...entries.values()]).toEqual([
      {
        ...scope,
        id,
        type: "preset",
        data: { label: "Open", content: { filters: ["status"], sorters: [] } },
        createdAt: 1000,
        updatedAt: 1000,
      },
    ]);
    const { presets, userConf, capabilities, denied } = await client.list();
    expect(presets).toMatchObject([
      { id, user: "me", label: "Open", aspects: ["filters", "sorters"] },
    ]);
    expect([userConf, denied]).toEqual([null, false]);
    // WHY: without `aspects` the choice in a chart was not saved.
    expect(capabilities).toEqual({
      canPublish: false,
      presetLimit: Infinity,
      userId: "me",
      aspects: PRESET_ASPECTS,
    });
    expect((await client.list({ capabilities: false })).capabilities).toBeUndefined();
  });

  it("a change keeps the rest of the entry", async () => {
    const { client, entries } = memory();
    const { id } = await client.savePresetAs("Open", { filters: ["status"] });
    vi.setSystemTime(2000);
    await client.renamePreset(id, "Still open");
    expect(entries.get(id)).toMatchObject({
      data: { label: "Still open", content: { filters: ["status"] } },
      createdAt: 1000,
      updatedAt: 2000,
    });
    await client.savePreset(id, "Still open", { sorters: [] });
    expect(entries.get(id)!.data).toEqual({ label: "Still open", content: { sorters: [] } });
    await client.setPublic(id, true);
    expect(entries.get(id)!.public).toBe(true);
    await client.deletePreset(id);
    expect(entries.size).toBe(0);
    await expect(client.renamePreset(id, "Gone")).rejects.toThrow("Could not save the preset.");
  });

  it("the settings of the user are one entry, merged with what is there now", async () => {
    const { client, entries } = memory();
    await client.upsertUserConf(null, { favPresetIds: ["a"] });
    // Another table does not know of it yet.
    await client.upsertUserConf(null, { defaultPresetId: "b" });
    expect(entries.size).toBe(1);
    expect((await client.list()).userConf).toMatchObject({
      type: "userConf",
      data: { favPresetIds: ["a"], defaultPresetId: "b" },
    });
  });

  it("a store with users, a limit and sharing says so", async () => {
    const { client, entries } = memory({
      capabilities: { canPublish: true, presetLimit: 1, userId: "ann" },
    });
    entries.set("b", {
      ...scope,
      id: "b",
      type: "preset",
      user: "bob",
      userLabel: "Bob",
      public: true,
      data: { label: "Of Bob" },
    });
    const { id } = await client.savePresetAs("Mine", {}, { public: true });
    const { presets, capabilities } = await client.list();
    expect(presets.map((row) => [row.id, row.user, row.public])).toEqual([
      ["b", "bob", true],
      [id, "ann", true],
    ]);
    expect(capabilities!.canPublish).toBe(true);
    await expect(client.savePresetAs("Too many", {})).rejects.toThrow(
      "There are 1 presets already. Delete one first.",
    );
  });

  it("a refused `list` hides the presets, any other failure is thrown", async () => {
    const refused = memory({ list: () => Promise.reject(new PresetsHttpError(403, "no")) });
    expect(await refused.client.list()).toMatchObject({ denied: true, presets: [] });
    const broken = memory({ list: () => Promise.reject(new Error("no answer")) });
    await expect(broken.client.list()).rejects.toThrow("no answer");
  });

  it("says that there is no more room; any other failure is as the store words it", async () => {
    const full = new DOMException("exceeded", "QuotaExceededError");
    const { client } = memory({ put: () => Promise.reject(full) });
    await expect(client.savePresetAs("A", {})).rejects.toThrow(
      "This browser has no more room for presets.",
    );
    const own = memory({ put: () => Promise.reject(new Error("The list is locked.")) });
    await expect(own.client.savePresetAs("A", {})).rejects.toThrow("The list is locked.");
  });

  it("makes an id without HTTPS too", async () => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(10) });
    const { client } = memory();
    expect(await client.savePresetAs("A", {})).toEqual({ id: "0a".repeat(16) });
    vi.unstubAllGlobals();
  });
});
