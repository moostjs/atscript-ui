import { getUiTexts } from "@atscript/ui";
import type { PresetEntry, PresetSnapshot } from "@atscript/ui-table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { presetsEndpoint } from "../__tests__/presets-endpoint";
import { browserPresets, moveBrowserPresets, type BrowserPresetsOptions } from "./browser-presets";
import { createPresets } from "./presets";

const ORDERS = "as-table-presets:shop::orders:";
const stored = (id: string) => JSON.parse(localStorage.getItem(ORDERS + id)!) as PresetEntry;
const byText = (a = "", b = "") => a.localeCompare(b);
const named = (entry: PresetEntry, label: string, id = entry.id) =>
  JSON.stringify({ ...entry, id, data: { ...entry.data, label } });
const open: PresetSnapshot = { filterOps: { status: [{ type: "eq", value: ["open"] }] } };
const texts = { ...getUiTexts(), locale: () => undefined } as never;

const running: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const stop of running.splice(0)) stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

async function table(options?: BrowserPresetsOptions, tableKey = "orders") {
  const presets = createPresets({ app: "shop", tableKey, store: browserPresets(options) }, texts);
  const { handle } = presets;
  running.push(presets.start());
  await settle();
  const names = () => handle.presets.value.map((row) => row.label);
  return { ...handle, names };
}

/** Writes go through `setItem` from now on. */
function interceptWrites(setItem: (key: string, text: string, storage: Storage) => void) {
  const real = localStorage;
  const own = new Proxy(real, {
    get(_, name) {
      if (name === "setItem") return (key: string, text: string) => setItem(key, text, real);
      const value = Reflect.get(real, name) as unknown;
      return typeof value === "function" ? value.bind(real) : value;
    },
  });
  vi.stubGlobal("localStorage", own);
}

/** From now on nothing more fits. */
const fillStorage = () =>
  interceptWrites(() => {
    throw new DOMException("exceeded", "QuotaExceededError");
  });

/** What the browser does in this tab when another one writes. */
function otherTab(key: string | null, text?: string) {
  if (key === null) localStorage.clear();
  else localStorage.setItem(key, text!);
  window.dispatchEvent(new StorageEvent("storage", { key }));
}

describe("browserPresets", () => {
  it("keeps presets and the default over a reload, each table by itself", async () => {
    const orders = await table();
    const id = await orders.savePresetAs("Open", open);
    await orders.setDefault(id);
    expect(orders.names()).toEqual(["Open"]);
    expect(orders.capabilities.value).toMatchObject({ canPublish: false, presetLimit: 50 });

    const again = await table();
    expect(again.names()).toEqual(["Open"]);
    expect([again.defaultId.value, again.isOwned(id)]).toEqual([id, true]);
    expect((await table({}, "customers")).names()).toEqual([]);

    await orders.deletePreset(id);
    await orders.setDefault(null);
    expect((await table()).names()).toEqual([]);
  });

  it("another table with the same key follows, and another tab", async () => {
    const [one, two] = [await table(), await table()];
    const id = await one.savePresetAs("Open", open);
    await settle();
    expect(two.names()).toEqual(["Open"]);

    two.activePresetId.value = id;
    const entry = stored(id);
    otherTab(ORDERS + id, named(entry, "Still open"));
    await settle();
    expect([one.names(), two.names()]).toEqual([["Still open"], ["Still open"]]);
    expect(two.activePresetId.value).toBe(id);

    // Saved in the other tab a moment ago: the event is not here yet.
    localStorage.setItem(`${ORDERS}zz`, named(entry, "Other", "zz"));
    await one.renamePreset(id, "Mine");
    expect(one.names()).toHaveLength(2);
    expect(one.names()).toEqual(expect.arrayContaining(["Mine", "Other"]));

    otherTab(null);
    await settle();
    expect(two.names()).toEqual([]);
    // It is deleted: the menu does not name it any more.
    expect(two.activePresetId.value).toBe("sys:standard");
  });

  it("each user has their own; nobody signed in has none", async () => {
    const user = ref<string | undefined>("ann");
    const orders = await table({ user });
    await orders.savePresetAs("Of Ann", open);
    user.value = "bob:x";
    await settle();
    expect(orders.names()).toEqual([]);
    await orders.savePresetAs("Of Bob", open);
    user.value = undefined;
    await settle();
    expect([orders.available.value, orders.names()]).toEqual([false, []]);
    await expect(orders.savePresetAs("Nobody", open)).rejects.toThrow("Nobody is signed in.");
    user.value = "ann";
    await settle();
    expect([orders.available.value, orders.names()]).toEqual([true, ["Of Ann"]]);
    expect(orders.capabilities.value).not.toBeNull();
    expect(Object.keys(localStorage).toSorted()).toEqual([
      expect.stringMatching(/^as-table-presets:shop:ann:orders:[\w-]+$/u),
      expect.stringMatching(/^as-table-presets:shop:bob%3Ax:orders:[\w-]+$/u),
    ]);
    // Empty is nobody too, and not the presets of all.
    expect((await table({ user: "" })).available.value).toBe(false);
  });

  it("without storage there are no presets, and the table starts all the same", async () => {
    vi.stubGlobal("localStorage", undefined);
    const orders = await table();
    expect([orders.available.value, orders.loading.value]).toEqual([false, false]);
  });

  it("says that the storage is full, and keeps what is there", async () => {
    const orders = await table();
    const id = await orders.savePresetAs("Open", open);
    fillStorage();
    await expect(orders.savePresetAs("More", open)).rejects.toThrow("no more room");
    orders.activePresetId.value = id;
    await expect(orders.savePreset({})).rejects.toThrow("no more room");
    await orders.reload();
    expect(orders.names()).toEqual(["Open"]);
    expect(stored(id).data).toHaveProperty("content.filterOps");
    // There is room again after one is deleted.
    await orders.deletePreset(id);
    expect(localStorage).toHaveLength(0);
  });

  it("two tabs save at the same time: both presets are there, also those over the limit", async () => {
    const orders = await table({ limit: 2 });
    const first = stored(await orders.savePresetAs("One", open));
    interceptWrites((key, text, storage) => {
      // The other tab is first, after this one has counted.
      storage.setItem(`${ORDERS}zz`, named(first, "Three", "zz"));
      storage.setItem(key, text);
    });
    await orders.savePresetAs("Two", open);
    expect(orders.names().toSorted(byText)).toEqual(["One", "Three", "Two"]);
    await expect(orders.savePresetAs("Four", open)).rejects.toThrow("There are 2 presets already");
  });

  it("the default chosen last counts, whichever tab it was", async () => {
    const orders = await table();
    const [one, two] = [
      await orders.savePresetAs("One", open),
      await orders.savePresetAs("Two", {}),
    ];
    await orders.setDefault(one);
    const key = Object.keys(localStorage).find((k) =>
      localStorage.getItem(k)!.includes("userConf"),
    )!;
    const conf = JSON.parse(localStorage.getItem(key)!);
    otherTab(key, JSON.stringify({ ...conf, data: { defaultPresetId: two } }));
    await settle();
    expect(orders.defaultId.value).toBe(two);
    await orders.setDefault(one);
    expect((await table()).defaultId.value).toBe(one);
    expect(localStorage).toHaveLength(3);
  });

  it("changes at the same time do not undo each other", async () => {
    const orders = await table();
    const id = await orders.savePresetAs("One", {});
    orders.activePresetId.value = id;
    await Promise.all([
      orders.renamePreset(id, "Renamed"),
      orders.savePreset(open),
      ...Array.from({ length: 20 }, (_, at) => orders.savePresetAs(`No. ${at}`, open)),
    ]);
    expect(orders.names()).toEqual([
      "Renamed",
      ...Array.from({ length: 20 }, (_, at) => `No. ${at}`),
    ]);
    expect(stored(id).data).toHaveProperty("content.filterOps");
  });

  it("has a limit", async () => {
    const orders = await table({ limit: 1 });
    await orders.savePresetAs("Open", open);
    await expect(orders.savePresetAs("More", open)).rejects.toThrow("There are 1 presets already");
  });

  it("puts a text it cannot read aside, with a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem(`${ORDERS}x`, "[{");
    const orders = await table();
    expect(orders.names()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    await orders.savePresetAs("Open", open);
    expect(localStorage.getItem(`${ORDERS}x:broken`)).toBe("[{");
    expect((await table()).names()).toEqual(["Open"]);
  });
});

describe("moveBrowserPresets", () => {
  function server(refused?: string[]) {
    const endpoint = presetsEndpoint(refused);
    const { clientFactory } = endpoint;
    const move = () => moveBrowserPresets({ to: "/api/presets", app: "shop", clientFactory });
    return { ...endpoint, move };
  }

  it("copies the presets and the default of each table, and leaves nothing behind", async () => {
    const orders = await table();
    await orders.savePresetAs("All", {});
    await orders.setDefault(await orders.savePresetAs("Open", open));
    await (await table({}, "customers")).setDefault("sys:standard");
    await (await table({ user: "ann" })).savePresetAs("Of Ann", open);

    const { rows, move } = server();
    // Two at once, as from two tabs.
    const answers = await Promise.all([move(), move()]);
    expect(answers).toEqual([
      { moved: 2, left: [] },
      { moved: 0, left: [] },
    ]);
    const names = rows.map(({ type, tableKey, data }) => [type, tableKey, data]);
    expect(names).toEqual([
      ["preset", "orders", { label: "All", content: {} }],
      [
        "preset",
        "orders",
        {
          label: "Open",
          content: {
            filterOps: [{ field: "status", conditions: [{ type: "eq", value: ["open"] }] }],
          },
        },
      ],
      ["userConf", "orders", { defaultPresetId: "s2" }],
      ["userConf", "customers", { defaultPresetId: "sys:standard" }],
    ]);
    expect(Object.keys(localStorage)).toEqual([
      expect.stringMatching(/^as-table-presets:shop:ann:orders:/u),
    ]);
  });

  it("what the server refuses stays, and goes with the next call", async () => {
    const orders = await table();
    await orders.setDefault(await orders.savePresetAs("Open", open));
    await orders.savePresetAs("All", {});
    const refused = ["Open"];
    const { rows, move } = server(refused);
    const { moved, left } = await move();
    expect([moved, left]).toEqual([
      1,
      [
        {
          tableKey: "orders",
          label: "Open",
          error: expect.objectContaining({ message: "refused" }),
        },
      ],
    ]);
    const again = await table();
    expect(again.names()).toEqual(["Open"]);
    expect(again.defaultId.value).toBe(again.presets.value[0]!.id);

    refused.length = 0;
    expect(await move()).toEqual({ moved: 1, left: [] });
    expect(rows.at(-1)!.data).toEqual({ defaultPresetId: rows.at(-2)!.id });
    expect(localStorage).toHaveLength(0);
  });

  it("a default the user has on the server already stays", async () => {
    const orders = await table();
    await orders.setDefault(await orders.savePresetAs("Open", open));
    const { rows, client, move } = server();
    rows.push({
      id: "c",
      type: "userConf",
      tableKey: "orders",
      data: { defaultPresetId: "x" },
    } as never);
    expect(await move()).toMatchObject({ moved: 1 });
    expect(client.update).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
  });

  it("a default whose write got lost comes with the next call", async () => {
    const orders = await table();
    await orders.setDefault(await orders.savePresetAs("Open", open));
    const { rows, client, move } = server();
    const { insert } = client;
    client.insert = vi.fn(async (row) => {
      if (row.type === "userConf") throw new Error("no answer");
      return insert(row);
    });
    await expect(move()).rejects.toThrow("no answer");
    client.insert = insert;
    expect(await move()).toEqual({ moved: 0, left: [] });
    expect(rows.map((row) => row.data)).toMatchObject([
      { label: "Open" },
      { defaultPresetId: "s1" },
    ]);
  });

  it("without storage there is nothing to move, and nobody is asked", async () => {
    vi.stubGlobal("localStorage", undefined);
    const { client, move } = server();
    expect(await move()).toEqual({ moved: 0, left: [] });
    expect(client.query).not.toHaveBeenCalled();
  });

  it("rejects when the server cannot be asked, and everything stays", async () => {
    await (await table()).savePresetAs("Open", open);
    const { client, move } = server();
    client.query.mockRejectedValue(new Error("no answer"));
    await expect(move()).rejects.toThrow("no answer");
    expect((await table()).names()).toEqual(["Open"]);
  });

  it("a preset leaves the browser once the server has confirmed it, one by one", async () => {
    const orders = await table();
    for (const name of ["One", "Two", "Three"]) await orders.savePresetAs(name, open);
    const { client, names, move } = server();
    const { insert } = client;
    client.insert = vi.fn(async (row) => {
      if ((row.data as { label: string }).label !== "One") throw new Error("no answer");
      const answer = await insert(row);
      await settle();
      // The answer is not here yet.
      expect(localStorage).toHaveLength(3);
      return answer;
    });
    expect(await move()).toMatchObject({ moved: 1, left: [{ label: "Two" }, { label: "Three" }] });
    expect(names()).toEqual(["One"]);
    expect(orders.names()).toEqual(["Two", "Three"]);
  });

  it("goes well with a full storage, which it empties", async () => {
    const orders = await table();
    await orders.setDefault(await orders.savePresetAs("Open", open));
    const { rows, move } = server();
    fillStorage();
    expect(await move()).toEqual({ moved: 1, left: [] });
    expect(rows.map((row) => row.data)).toMatchObject([
      { label: "Open" },
      { defaultPresetId: "s1" },
    ]);
    expect(localStorage).toHaveLength(0);
  });

  it("what is changed, deleted or saved while it is on its way arrives as it is then", async () => {
    const orders = await table();
    const [changed, deleted] = [
      await orders.savePresetAs("Changed", {}),
      await orders.savePresetAs("Deleted", open),
    ];
    const { rows, client, names, move } = server();
    const { insert } = client;
    client.insert = vi.fn(async (row) => {
      const answer = await insert(row);
      const { label } = row.data as { label: string };
      if (label === "Changed") {
        await orders.renamePreset(changed, "Renamed");
        orders.activePresetId.value = changed;
        await orders.savePreset(open);
        await orders.savePresetAs("New", open);
      }
      if (label === "Deleted") await orders.deletePreset(deleted);
      return answer;
    });
    expect(await move()).toEqual({ moved: 2, left: [] });
    expect(names()).toEqual(["Renamed", "New"]);
    expect(rows[0]!.data).toHaveProperty("content.filterOps");
    expect(localStorage).toHaveLength(0);
  });

  it("a change that the server does not get leaves the preset in the browser, and there alone", async () => {
    const orders = await table();
    const id = await orders.savePresetAs("Open", open);
    const { client, names, move } = server();
    const { insert } = client;
    client.insert = vi.fn(async (row) => {
      const answer = await insert(row);
      await orders.renamePreset(id, "Renamed");
      return answer;
    });
    client.update.mockRejectedValueOnce(new Error("no answer"));
    expect(await move()).toMatchObject({ moved: 0, left: [{ label: "Open" }] });
    expect([orders.names(), names()]).toEqual([["Renamed"], []]);
  });
});
