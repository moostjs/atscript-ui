import { afterEach, describe, expect, it, vi } from "vitest";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/react-form";
import {
  AsAnalyticalTable,
  AsRefPicker,
  AsTable,
  AsTableRoot,
  useTable,
  type AsTableHandle,
} from "../index";
import { CityForm } from "./fixtures/products.as";
import { click, render, settle } from "./helpers";
import { salesServer } from "./sales";
import { server } from "./server";

// A chunk that cannot be fetched: the import of the module gives an error.
const { net, failing } = vi.hoisted(() => {
  const net = { blocked: false };
  const failing = <T extends object>(module: T): T =>
    new Proxy(
      { ...module },
      {
        get(target, name) {
          if (net.blocked && String(name).startsWith("As"))
            throw new Error(`blocked ${String(name)}`);
          return target[name as keyof T];
        },
      },
    );
  return { net, failing };
});
vi.mock("../components/defaults/as-config-dialog", async (load) => failing(await load()));
vi.mock("../components/defaults/as-value-help-dialog", async (load) => failing(await load()));
vi.mock("../components/defaults/as-group-rows-dialog", async (load) => failing(await load()));

afterEach(() => {
  net.blocked = false;
  vi.restoreAllMocks();
});

const settings = () => document.querySelector("[role=dialog]");

describe("a dialog that cannot be loaded", () => {
  async function page(onError?: (error: Error, kind: string) => void) {
    const api = server();
    let table!: AsTableHandle;
    function Page() {
      table = useTable({ url: api.url, clientFactory: api.clientFactory, onError });
      return (
        <AsTableRoot table={table}>
          <AsTable />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    return { container, table };
  }

  // First: a dialog that was loaded once stays.
  it("is told to the console without an `onError`", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { table } = await page();
    net.blocked = true;
    table.showConfigDialog();
    await vi.waitFor(() =>
      expect(log).toHaveBeenCalledWith(
        expect.stringMatching(/^\[atscript-ui\] /),
        new Error("blocked AsConfigDialog"),
      ),
    );
  });

  it("does not open, tells the app, leaves the table, and opens at the next try", async () => {
    const onError = vi.fn();
    const { container, table } = await page(onError);
    net.blocked = true;
    for (const times of [1, 2]) {
      table.showConfigDialog();
      await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(times));
      await settle();
      expect(onError).toHaveBeenLastCalledWith(new Error("blocked AsConfigDialog"), "dialog");
      expect(table.getState().configDialogOpen).toBe(false);
      expect(settings()).toBeNull();
      expect(container.querySelectorAll("tbody tr").length).toBeGreaterThan(1);
    }
    net.blocked = false;
    table.showConfigDialog();
    await vi.waitFor(() => expect(settings()).not.toBeNull());
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("of the rows of a group is told to the app, and opens at the next try", async () => {
    const onError = vi.fn();
    const api = await salesServer();
    const { container } = await render(
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        defaultGrouping={{ by: ["country"] }}
        queryRows={false}
        onError={onError}
      >
        <AsAnalyticalTable />
      </AsTableRoot>,
    );
    await settle();
    const group = container.querySelector("tbody button");
    net.blocked = true;
    await click(group);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledWith(new Error("blocked AsGroupRowsDialog"), "dialog");
    expect(settings()).toBeNull();
    net.blocked = false;
    await click(group);
    await vi.waitFor(() => expect(settings()).not.toBeNull());
  });

  it("leaves the form of a reference picker, which opens at the next try", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const api = server();
    const { def, formData } = createAsFormDef(CityForm);
    def.fields.find((field) => field.path === "product")!.valueHelpInfo = {
      url: api.url,
      targetField: "id",
      columns: ["name"],
    };
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={{ ...createDefaultTypes(), ref: AsRefPicker }}
        clientFactory={api.clientFactory}
      />,
    );
    const browse = () => container.querySelector(".as-ref-picker-browse");
    net.blocked = true;
    await click(browse());
    await vi.waitFor(() =>
      expect(log).toHaveBeenCalledWith(
        expect.stringMatching(/^\[atscript-ui\] /),
        new Error("blocked AsValueHelpDialog"),
      ),
    );
    expect(settings()).toBeNull();
    net.blocked = false;
    await click(browse());
    await vi.waitFor(() => expect(settings()).not.toBeNull());
  });
});
