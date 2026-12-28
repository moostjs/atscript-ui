import { act, StrictMode, useEffect, useState, type ReactNode } from "react";
import type { ClientFactory } from "@atscript/ui";
import type { AsPresetEntryRow } from "@atscript/ui-table";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/react-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AsPresetPicker,
  AsPresetsAppProvider,
  AsRefPicker,
  AsTable,
  AsTableRoot,
  browserPresets,
  createDefaultCellTypes,
  moveBrowserPresets,
  useAsPresetManager,
  usePresets,
  useTable,
  useTableState,
  type AsPresetConfig,
  type AsTableHandle,
  type PresetManagerRow,
} from "../index";
import { CityForm } from "./fixtures/products.as";
import { button, click, press, render, settle, type } from "./helpers";
import { server } from "./server";

const types = createDefaultCellTypes();

const preset = (id: string, label: string, over: Partial<AsPresetEntryRow> = {}) =>
  ({
    id,
    type: "preset",
    app: "demo",
    tableKey: "products",
    user: "me",
    label,
    data: { label, content: { columns: { columnNames: ["price", "name"] } } },
    createdAt: 0,
    updatedAt: 0,
    ...over,
  }) as AsPresetEntryRow;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ canPublish: true, userId: "me", currentUser: "me" })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** What a dialog or a menu shows once its code is loaded. */
const found = (selector: string) =>
  vi.waitFor(() => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`There is no ${selector}.`);
    return element;
  });

async function tableWithPresets(rows: AsPresetEntryRow[], children?: ReactNode) {
  const api = server();
  let nextId = 0;
  const presets = {
    query: vi.fn(async () => rows),
    insert: vi.fn(async () => ({ insertedId: `n${++nextId}` })),
    update: vi.fn(async () => ({ matchedCount: 1 })),
    remove: vi.fn(async () => ({ deletedCount: 1 })),
    one: vi.fn(async () => null),
  };
  const clientFactory = ((url: string, ...rest: []) =>
    url === "/db/presets" ? presets : api.clientFactory(url, ...rest)) as unknown as ClientFactory;
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory,
      preset: { url: "/db/presets", tableKey: "products" },
    });
    useEffect(() => {
      table = own;
    }, [own]);
    return (
      <AsTableRoot table={own} types={types}>
        <AsPresetPicker />
        <AsTable />
        {children}
      </AsTableRoot>
    );
  }
  const view = await render(
    <AsPresetsAppProvider app="demo">
      <Page />
    </AsPresetsAppProvider>,
  );
  const trigger = await found(".as-preset-picker-trigger");
  return { ...view, table, trigger, presets };
}

const names = (root: ParentNode, selector: string) =>
  [...root.querySelectorAll(selector)].map((element) => element.textContent);

/** The answers of the hooks of a list of one's own, as the page shows them. */
function Answers({ url, clientFactory }: { url: string; clientFactory: ClientFactory }) {
  const { canTogglePublic } = useAsPresetManager();
  const { isOwned } = usePresets({ url, clientFactory, tableKey: "products" });
  const row = { id: "a", kind: "owned", isPublic: false } as PresetManagerRow;
  return <output>{`${canTogglePublic(row)} ${isOwned("a")}`}</output>;
}

it("a list of one's own follows what the server lets the user do, and whose a preset is", async () => {
  const waiting: ((response: Response) => void)[] = [];
  vi.stubGlobal("fetch", () => new Promise((resolve) => waiting.push(resolve)));
  const api = server();
  const presets = { query: async () => [preset("a", "Mine")], one: async () => null };
  const clientFactory = ((url: string, ...rest: []) =>
    url === "/db/own" ? presets : api.clientFactory(url, ...rest)) as unknown as ClientFactory;
  const { container } = await render(
    <AsPresetsAppProvider app="demo">
      <AsTableRoot
        url={api.url}
        clientFactory={clientFactory}
        preset={{ url: "/db/own", tableKey: "products" }}
      >
        <Answers url="/db/own" clientFactory={clientFactory} />
      </AsTableRoot>
    </AsPresetsAppProvider>,
  );
  await settle();
  expect(container.textContent).toMatch(/^false/);
  const said = { canPublish: true, userId: "me", currentUser: "me" };
  for (const answer of waiting) answer(Response.json(said));
  await settle();
  expect(container.textContent).toBe("true true");
});

/** The preset in use, by each way to ask for the whole object it is in. */
function Active() {
  const own = useTableState((state) => state.preset);
  const { preset: inNew } = useTableState((state) => ({ preset: state.preset }));
  const { preset: inAll } = useTableState((state) => state);
  const { preset: unselected } = useTableState();
  const said = [own, inNew, inAll, unselected].map(({ activeId, isDirty }) =>
    [activeId, isDirty].join(" "),
  );
  return <output>{said.join(", ")}</output>;
}

describe("the presets of a table", () => {
  it("render who selects the whole object of the preset, or the whole state", async () => {
    const { table, container } = await tableWithPresets([preset("a", "Mine")], <Active />);
    const shown = () => container.querySelector("output")!.textContent;
    const four = (text: string) => Array(4).fill(text).join(", ");
    table.preset.apply("a");
    await settle();
    expect(shown()).toBe(four("a false"));
    table.set({ columnNames: ["name"] });
    await settle();
    expect(shown()).toBe(four("a true"));
  });

  it("are applied from the menu, and a change of the table is marked", async () => {
    const { table, trigger, container } = await tableWithPresets([preset("a", "Prices first")]);
    await click(trigger);
    expect(names(document, ".as-preset-picker-item-label")).toEqual(["Standard", "Prices first"]);
    await click(document.querySelectorAll(".as-preset-picker-item")[1]);
    expect(table.getState().columnNames).toEqual(["price", "name"]);
    expect(trigger.textContent).toBe("Prices first");
    table.set({ columnNames: ["name"] });
    await settle();
    expect(container.querySelector(".as-preset-picker-trigger-dirty")).not.toBeNull();
  });

  it("are saved under a new name: Cancel goes back to the menu, Escape closes all", async () => {
    const { trigger, presets } = await tableWithPresets([]);
    const saveAs = async () => {
      press(document.querySelector("[role=menu]")!, "a");
      await settle();
      return (await found(".as-preset-picker-popover-input")) as HTMLInputElement;
    };
    await click(trigger);
    await saveAs();
    expect(document.querySelector("[role=menu]")).toBeNull();
    await click(document.querySelector(".as-preset-picker-popover-cancel"));
    expect(document.querySelector("[role=menu]")).not.toBeNull();
    press(await saveAs(), "Escape");
    await settle();
    expect(document.querySelector(".as-preset-picker-popover, [role=menu]")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await click(trigger);
    const input = await saveAs();
    await type(input, "Mine");
    press(input, "Enter");
    await settle();
    expect(presets.insert).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(presets.insert.mock.calls)).toContain('"label":"Mine"');
  });

  it("say nothing of owners and sharing to a user who may not publish and has none of others", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ canPublish: false, userId: "me", currentUser: "me" })),
    );
    const manage = async (rows: AsPresetEntryRow[]) => {
      const { trigger, unmount } = await tableWithPresets(rows);
      await click(trigger);
      await click(
        [...document.querySelectorAll("[role=menuitem]")].find((item) =>
          item.textContent?.includes("Manage"),
        ),
      );
      const dialog = await found("[role=dialog]");
      const said = {
        text: dialog.textContent!,
        search: dialog.querySelector<HTMLInputElement>("input[type=search]")!.placeholder,
        legend: names(dialog, ".as-preset-dialog-legend-item"),
        parts: dialog.querySelectorAll(
          "[class*=as-preset-dialog-row-owner], [class*=as-preset-dialog-row-public], [class*=as-preset-dialog-row-fav]",
        ).length,
        owners: names(dialog, ".as-preset-dialog-row-owner"),
        stars: dialog.querySelectorAll(".as-preset-dialog-row-fav").length,
      };
      await click(button(dialog, "Cancel"));
      unmount();
      return said;
    };
    const alone = await manage([preset("a", "Mine")]);
    expect(alone.text).not.toMatch(/share|public|owner|favorite|\byou\b/i);
    expect(alone.search).toBe("Search by name…");
    expect(alone.legend).toEqual(["default", "delete"]);
    expect(alone.parts).toBe(0);

    const withBob = await manage([
      preset("a", "Mine"),
      preset("b", "Of Bob", { user: "bob", public: true } as Partial<AsPresetEntryRow>),
    ]);
    expect(withBob.text).toContain("Shared by others");
    expect(withBob.text).not.toMatch(/public/i);
    expect(withBob.search).toBe("Search by name or owner…");
    expect(withBob.legend).toEqual(["default", "favorite", "delete"]);
    expect(withBob.owners).toEqual(["—", "you", "bob"]);
    expect(withBob.stars).toBe(1);
  });

  it("are managed in a dialog that writes with Save alone", async () => {
    const { trigger, presets } = await tableWithPresets([
      preset("a", "Mine"),
      preset("b", "Of Bob", { user: "bob", public: true } as Partial<AsPresetEntryRow>),
    ]);
    const open = async () => {
      await click(trigger);
      await click(
        [...document.querySelectorAll("[role=menuitem]")].find((item) =>
          item.textContent?.includes("Manage"),
        ),
      );
      return found("[role=dialog]");
    };
    let dialog = await open();
    expect(names(dialog, ".as-preset-dialog-row-label")).toEqual(["Standard", "Mine", "Of Bob"]);
    const label = dialog.querySelector(".as-preset-dialog-row-label-text-editable")!;
    label.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await settle();
    const rename = dialog.querySelector<HTMLInputElement>(".as-preset-dialog-row-rename")!;
    expect(document.activeElement).toBe(rename);
    await type(rename, "Better");
    press(rename, "Escape");
    await settle();
    // Escape ended the renaming, not the dialog.
    expect(names(dialog, ".as-preset-dialog-row-label")[1]).toBe("Better");
    expect(presets.update).not.toHaveBeenCalled();
    await click(button(dialog, "Cancel"));
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());

    dialog = await open();
    expect(names(dialog, ".as-preset-dialog-row-label")[1]).toBe("Mine");
    expect(button(dialog, "Save").disabled).toBe(true);
    await click(dialog.querySelector(".as-preset-dialog-row-delete"));
    await click(button(dialog, "Save"));
    expect(presets.remove).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });
});

it("presets in the browser are saved from the menu and there again, without a request for them", async () => {
  const api = server();
  const asked = vi.spyOn(api, "clientFactory");
  const show = async () => {
    const { container, unmount } = await render(
      <AsPresetsAppProvider app="demo">
        <AsTableRoot
          url={api.url}
          clientFactory={(url, ...rest) => api.clientFactory(url, ...rest)}
          types={types}
          preset={{ store: browserPresets({ user: "ann" }), tableKey: "products" }}
        >
          <AsPresetPicker />
        </AsTableRoot>
      </AsPresetsAppProvider>,
    );
    await settle();
    await click(await found(".as-preset-picker-trigger"));
    return { container, unmount };
  };
  const first = await show();
  press(document.querySelector("[role=menu]")!, "a");
  await settle();
  const input = (await found(".as-preset-picker-popover-input")) as HTMLInputElement;
  expect(document.querySelector(".as-preset-picker-popover-public")).toBeNull();
  await type(input, "Mine");
  press(input, "Enter");
  await settle();
  expect(first.container.querySelector(".as-preset-picker-trigger")!.textContent).toBe("Mine");
  first.unmount();

  await show();
  expect(names(document, ".as-preset-picker-item-label")).toEqual(["Standard", "Mine"]);
  expect(asked.mock.calls.every(([url]) => url === api.url)).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

/** An endpoint for presets that keeps what it gets. */
function presetsEndpoint() {
  const rows: Record<string, unknown>[] = [];
  const client = {
    query: vi.fn(async () =>
      rows.map((row) => ({ ...row, label: (row.data as { label?: string }).label })),
    ),
    insert: async (row: object) => {
      const id = `s${rows.length + 1}`;
      rows.push({ user: "ann", ...row, id });
      return { insertedId: id };
    },
    _request: async () => ({ canPublish: false, presetLimit: 50, userId: "ann" }),
  };
  return { rows, client };
}

it("a table on the page follows its `preset` from the browser to an endpoint, with the preset it shows", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const api = server();
  const { client: presets, rows } = presetsEndpoint();
  const clientFactory = ((url: string) =>
    url === "/presets" ? presets : api.clientFactory(url)) as unknown as ClientFactory;
  const page = {} as { table: AsTableHandle; setPreset: (preset: AsPresetConfig) => void };
  function Page() {
    const [preset, setPreset] = useState<AsPresetConfig>();
    const table = useTable({
      url: api.url,
      clientFactory,
      // Another object at every render.
      preset: preset ?? { store: browserPresets(), tableKey: "products" },
    });
    useEffect(() => void Object.assign(page, { table, setPreset }), [table]);
    return (
      <AsTableRoot table={table} types={types}>
        <AsPresetPicker />
      </AsTableRoot>
    );
  }
  const { container } = await render(
    <StrictMode>
      <AsPresetsAppProvider app="shop">
        <Page />
      </AsPresetsAppProvider>
    </StrictMode>,
  );
  await settle();
  const label = () => container.querySelector(".as-preset-picker-trigger")!.textContent;
  await act(() => page.table.preset.saveAs("Mine"));
  expect(label()).toBe("Mine");
  expect(presets.query).not.toHaveBeenCalled();

  await act(() => moveBrowserPresets({ to: "/presets", app: "shop", clientFactory }));
  await act(async () => page.setPreset({ url: "/presets", tableKey: "products" }));
  await settle();
  expect(label()).toBe("Mine");
  await act(() => page.table.preset.saveAs("More"));
  expect(rows).toHaveLength(2);
  expect(localStorage).toHaveLength(0);
  expect(warn).not.toHaveBeenCalled();
  // The rest is read once.
  await act(async () => page.setPreset({ url: "/presets", tableKey: "others" }));
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("`preset` changed"));
  warn.mockRestore();
});

describe("AsRefPicker", () => {
  it("opens the dictionary as a table, from the button and from the end of the list", async () => {
    const api = server();
    const { def, formData } = createAsFormDef(CityForm);
    def.fields.find((field) => field.path === "product")!.valueHelpInfo = {
      url: api.url,
      targetField: "id",
      columns: ["name", "price"],
    };
    const query = vi.fn(async () => [{ id: "p1", name: "Product 1" }]);
    const clientFactory = ((url: string) => ({
      ...(api.clientFactory(url) as object),
      query,
    })) as unknown as ClientFactory;
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={{ ...createDefaultTypes(), ref: AsRefPicker }}
        clientFactory={clientFactory}
      />,
    );
    const browse = container.querySelector<HTMLElement>(".as-ref-picker-browse")!;
    browse.focus();
    await click(browse);
    let dialog = await found(".as-value-help-dialog-content");
    expect(names(dialog, "th .as-th-label")).toEqual(["Name", "Price"]);
    expect(dialog.querySelector(".as-value-help-dialog-title")!.textContent).toBe("Product");
    await click(dialog.querySelector(".as-value-help-dialog-close"));
    expect(document.activeElement).toBe(browse);

    const input = container.querySelector<HTMLInputElement>(".as-ref-input")!;
    input.focus();
    await settle();
    await type(input, "Prod");
    await click(container.querySelector(".as-ref-picker-see-all"));
    dialog = await found(".as-value-help-dialog-content");
    expect(dialog.querySelector<HTMLInputElement>(".as-filter-value-help-search")!.value).toBe(
      "Prod",
    );
    await click(dialog.querySelector(".as-value-help-dialog-close"));
    expect(document.activeElement).toBe(input);
    expect(container.querySelector(".as-ref-content")).toBeNull();
  });
});
