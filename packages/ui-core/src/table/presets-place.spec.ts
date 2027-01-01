import { getUiTexts, resetMetaCache, setMetaCacheIdentity } from "@atscript/ui";
import {
  type PresetEntry,
  type PresetSnapshot,
  type PresetStore,
  toWireSnapshot,
} from "@atscript/ui-table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shallowRef } from "vue";
import { presetsEndpoint } from "../__tests__/presets-endpoint";
import { browserPresets, moveBrowserPresets } from "./browser-presets";
import { createPresets, type PresetSource } from "./presets";

const open: PresetSnapshot = { filterOps: { status: [{ type: "eq", value: ["open"] }] } };
const texts = { ...getUiTexts(), locale: () => undefined } as never;
const settle = () => new Promise((resolve) => setTimeout(resolve));

const running: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const stop of running.splice(0)) stop();
  setMetaCacheIdentity(undefined);
  resetMetaCache();
  vi.restoreAllMocks();
});

const byText = (a = "", b = "") => a.localeCompare(b);

const URL: PresetSource = { url: "/api/presets" };

/** A table whose presets are in `store` first; `toServer()` is what an app does after the move. */
async function table(store: PresetStore = browserPresets()) {
  const endpoint = presetsEndpoint();
  const { clientFactory } = endpoint;
  const source = shallowRef<PresetSource>({ store });
  const presets = createPresets(
    { app: "shop", tableKey: "orders", clientFactory, store },
    texts,
    () => source.value,
  );
  const { handle } = presets;
  running.push(presets.start());
  await settle();
  const names = () => handle.presets.value.map((row) => row.label);
  const move = () => moveBrowserPresets({ to: "/api/presets", app: "shop", clientFactory });
  return { ...endpoint, handle, source, move, listed: names };
}

/** A store whose writes wait for `go()`. */
function slowStore() {
  const entries = new Map<string, PresetEntry>();
  let go!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  const store: PresetStore = {
    list: async () => [...entries.values()],
    async put(entry) {
      await gate;
      entries.set(entry.id, entry);
    },
    remove: async (id) => void entries.delete(id),
  };
  return { store, entries, go };
}

describe("a table on the page whose presets come to another place", () => {
  it("shows the moved ones at once, with the active one and the default", async () => {
    const { handle, source, move, listed, rows } = await table();
    await handle.savePresetAs("All", {});
    const id = await handle.savePresetAs("Open", open);
    await handle.setDefault(id);
    await move();
    await settle();
    source.value = URL;
    await settle();
    expect(listed()).toEqual(["All", "Open"]);
    const there = rows.find((row) => (row.data as { label?: string }).label === "Open")!.id;
    expect([handle.activePresetId.value, handle.defaultId.value]).toEqual([there, there]);
    // From now on all goes to the server.
    await handle.savePresetAs("New", open);
    expect(rows.filter((row) => row.type === "preset")).toHaveLength(3);
    expect(localStorage).toHaveLength(0);
  });

  // WHY: both tabs are asked to move, and only one does. The other one showed "Standard" after that.
  it.each([
    ["before this one is asked", true],
    ["a moment ago, and this one has not heard of it", false],
  ])("another tab has moved them, %s: the active one stays", async (_, isHeard) => {
    const { handle, source, move, listed, rows, clientFactory } = await table();
    // The same name with another content, and the same content with another name.
    rows.push(
      {
        app: "shop",
        tableKey: "orders",
        type: "preset",
        user: "ann",
        id: "x1",
        data: { label: "Open", content: { filters: ["status"] } },
      } as never,
      {
        app: "shop",
        tableKey: "orders",
        type: "preset",
        user: "ann",
        id: "x2",
        data: { label: "Other", content: toWireSnapshot(open) },
      } as never,
    );
    const id = await handle.savePresetAs("Open", open);
    const keys = Object.keys(localStorage);

    vi.resetModules();
    const other = await import("./browser-presets");
    await other.moveBrowserPresets({ to: "/api/presets", app: "shop", clientFactory });
    if (isHeard) {
      for (const key of keys) window.dispatchEvent(new StorageEvent("storage", { key }));
      await settle();
      expect(handle.activePresetId.value).toBe("sys:standard");
    } else expect(handle.activePresetId.value).toBe(id);

    expect(await move()).toEqual({ moved: 0, left: [] });
    source.value = URL;
    await settle();
    expect(listed()).toEqual(["Open", "Other", "Open"]);
    expect(handle.activePresetId.value).toBe(rows.at(-1)!.id);
  });

  it("another tab has moved them, and this one has read the server a moment before: they are there", async () => {
    setMetaCacheIdentity("ann");
    const { handle, source, move, listed, clientFactory } = await table();
    await handle.savePresetAs("Open", open);
    source.value = URL;
    await settle();
    expect(listed()).toEqual([]);
    source.value = { store: browserPresets() };
    await settle();
    expect(listed()).toEqual(["Open"]);

    vi.resetModules();
    const other = await import("./browser-presets");
    await other.moveBrowserPresets({ to: "/api/presets", app: "shop", clientFactory });
    await move();
    source.value = URL;
    await settle();
    expect(listed()).toEqual(["Open"]);
  });

  it("changed before the move is through, it follows with the last rows", async () => {
    const { handle, source, move, listed, rows } = await table();
    await handle.savePresetAs("Open", open);
    const moving = move();
    source.value = URL;
    await moving;
    await handle.reload();
    expect(listed()).toEqual(["Open"]);
    expect(rows).toHaveLength(1);
  });

  it("another object for the same store changes nothing", async () => {
    const { handle, source, client } = await table();
    const id = await handle.savePresetAs("Open", open);
    source.value = { store: browserPresets() };
    await settle();
    expect(handle.activePresetId.value).toBe(id);
    expect(client.query).not.toHaveBeenCalled();
  });

  it("a save on its way to the old place ends in the new one alone", async () => {
    const { store, entries, go } = slowStore();
    const { handle, source, names, listed } = await table(store);
    const saving = handle.savePresetAs("Open", open);
    await settle();
    source.value = URL;
    const after = handle.savePresetAs("After", open);
    go();
    const [id] = await Promise.all([saving, after]);
    expect(names().toSorted()).toEqual(["After", "Open"]);
    expect(listed().toSorted(byText)).toEqual(["After", "Open"]);
    expect(handle.presetsById.value.get(id)?.label).toBe("Open");
    expect(entries.size).toBe(0);
  });

  it("a rename and a default on their way reach the moved preset", async () => {
    const { handle, source, move, rows, listed } = await table();
    const id = await handle.savePresetAs("Open", open);
    await move();
    source.value = URL;
    await Promise.all([handle.renamePreset(id, "Renamed"), handle.setDefault("sys:standard")]);
    expect(listed()).toEqual(["Renamed"]);
    expect(rows.map((row) => row.data)).toMatchObject([
      { label: "Renamed" },
      { defaultPresetId: "sys:standard" },
    ]);
    expect(localStorage).toHaveLength(0);
  });

  it("an answer of the old place that comes late does not count", async () => {
    let answer!: (entries: PresetEntry[]) => void;
    const late = new Promise<PresetEntry[]>((resolve) => (answer = resolve));
    const { store } = slowStore();
    const { handle, source, listed } = await table({ ...store, list: () => late });
    expect(handle.loading.value).toBe(true);
    source.value = URL;
    await settle();
    expect([handle.loading.value, listed()]).toEqual([false, []]);
    answer([
      { app: "shop", tableKey: "orders", id: "x", type: "preset", data: { label: "Old" } } as never,
    ]);
    await settle();
    expect(listed()).toEqual([]);
  });

  it("shows none of the old ones when the new place does not answer, and those there later", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { handle, source, move, listed, client } = await table();
    await handle.savePresetAs("Open", open);
    await move();
    client.query.mockRejectedValueOnce(new Error("no answer"));
    source.value = URL;
    await settle();
    expect([listed(), handle.error.value]).toEqual([[], expect.any(Error)]);
    await handle.reload();
    expect([listed(), handle.error.value]).toEqual([["Open"], null]);
  });

  it("a stopped table takes the new place with its next start", async () => {
    const source = shallowRef<PresetSource>({ store: browserPresets() });
    const { clientFactory, client } = presetsEndpoint();
    const presets = createPresets(
      { app: "shop", tableKey: "orders", clientFactory, store: source.value.store! },
      texts,
      () => source.value,
    );
    presets.start()();
    source.value = URL;
    await settle();
    expect(client.query).not.toHaveBeenCalled();
    running.push(presets.start());
    await settle();
    expect(client.query).toHaveBeenCalledTimes(1);
  });
});

it("a preset that is saved is in the list, also when that cannot be read again", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { handle, source, listed, client } = await table();
  source.value = URL;
  await settle();
  client.query.mockRejectedValueOnce(new Error("no answer"));
  const id = await handle.savePresetAs("Open", open);
  expect([listed(), handle.activePresetId.value]).toEqual([["Open"], id]);
  expect(handle.isOwned(id)).toBe(true);
  await handle.reload();
  expect(listed()).toEqual(["Open"]);
});
