import { getUiTexts, type ClientFactory } from "@atscript/ui";
import type { AsPresetEntryRow, PresetSnapshot } from "@atscript/ui-table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { browserPresets, moveBrowserPresets, type BrowserPresetsOptions } from "./browser-presets";
import { createPresets } from "./presets";

const ORDERS = "as-table-presets:shop::orders";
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
    const [entry] = JSON.parse(localStorage.getItem(ORDERS)!);
    otherTab(ORDERS, JSON.stringify([{ ...entry, data: { ...entry.data, label: "Still open" } }]));
    await settle();
    expect([one.names(), two.names()]).toEqual([["Still open"], ["Still open"]]);
    expect(two.activePresetId.value).toBe(id);

    // Saved in the other tab a moment ago: the event is not here yet.
    localStorage.setItem(ORDERS, JSON.stringify([entry, { ...entry, id: "x" }]));
    await one.renamePreset(id, "Mine");
    expect(one.names()).toEqual(["Mine", "Open"]);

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
      "as-table-presets:shop:ann:orders",
      "as-table-presets:shop:bob%3Ax:orders",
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
    await orders.savePresetAs("Open", open);
    const real = localStorage;
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => real.getItem(key),
      setItem() {
        throw new DOMException("exceeded", "QuotaExceededError");
      },
    });
    await expect(orders.savePresetAs("More", open)).rejects.toThrow("no more room");
    await orders.reload();
    expect(orders.names()).toEqual(["Open"]);
  });

  it("has a limit", async () => {
    const orders = await table({ limit: 1 });
    await orders.savePresetAs("Open", open);
    await expect(orders.savePresetAs("More", open)).rejects.toThrow("There are 1 presets already");
  });

  it("puts a text it cannot read aside, with a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem(ORDERS, "[{");
    const orders = await table();
    expect(orders.names()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    await orders.savePresetAs("Open", open);
    expect(localStorage.getItem(`${ORDERS}:broken`)).toBe("[{");
    expect((await table()).names()).toEqual(["Open"]);
  });
});

describe("moveBrowserPresets", () => {
  /** An endpoint that keeps rows, and refuses the names in `refused`. */
  function server(refused: string[] = []) {
    const rows: AsPresetEntryRow[] = [];
    let next = 0;
    const client = {
      query: async ({ filter }: { filter: { tableKey: string } }) =>
        rows.filter((row) => row.tableKey === filter.tableKey),
      insert: async (row: AsPresetEntryRow) => {
        if (refused.includes((row.data as { label: string }).label)) throw new Error("refused");
        const id = `s${++next}`;
        rows.push({ ...row, id });
        return { insertedId: id };
      },
      update: vi.fn(),
    };
    const clientFactory = vi.fn(() => client) as unknown as ClientFactory;
    const move = () => moveBrowserPresets({ to: "/api/presets", app: "shop", clientFactory });
    return { rows, client, move };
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
    expect(Object.keys(localStorage)).toEqual(["as-table-presets:shop:ann:orders"]);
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
    client.insert = async (row) => {
      if (row.type === "userConf") throw new Error("no answer");
      return insert(row);
    };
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
    client.query = vi.fn();
    expect(await move()).toEqual({ moved: 0, left: [] });
    expect(client.query).not.toHaveBeenCalled();
  });

  it("rejects when the server cannot be asked, and everything stays", async () => {
    await (await table()).savePresetAs("Open", open);
    const { client, move } = server();
    client.query = () => Promise.reject(new Error("no answer"));
    await expect(move()).rejects.toThrow("no answer");
    expect((await table()).names()).toEqual(["Open"]);
  });
});
