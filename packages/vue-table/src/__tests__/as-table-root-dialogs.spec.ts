// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import type { Client, TDbActionInfo } from "@atscript/db-client";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import { clearTableCache } from "../composables/use-table";
import type { ReactiveTableState } from "../types";
import { createMockClient, createMockMeta } from "./helpers";
import { mountSales, openSalesClient, settle } from "./totals-helpers";

// A chunk that cannot be fetched: the import of the module gives an error.
const { net, failing } = vi.hoisted(() => {
  const net = { blocked: "" };
  const failing = <T extends object>(name: string, module: T): T =>
    new Proxy(
      { ...module },
      {
        get(target, key) {
          if (net.blocked === name && key === "default") throw new Error(`blocked ${name}`);
          return target[key as keyof T];
        },
      },
    );
  return { net, failing };
});
vi.mock("../components/defaults/as-config-dialog.vue", async (load) =>
  failing("config", await load()),
);
vi.mock("../components/defaults/as-action-form-dialog.vue", async (load) =>
  failing("form", await load()),
);
vi.mock("../components/defaults/as-group-rows-dialog.vue", async (load) =>
  failing("rows", await load()),
);
vi.mock("../components/internal/as-grouping-config.vue", async (load) =>
  failing("groups", await load()),
);

afterEach(() => {
  net.blocked = "";
  clearTableCache();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const dialog = () => document.querySelector("[role=dialog]");
const approve: TDbActionInfo = {
  name: "approve",
  label: "Approve",
  level: "row",
  processor: "backend",
  value: "approve",
  inputForm: "ApproveForm",
};

async function page(props: Record<string, unknown> = {}, actions: TDbActionInfo[] = []) {
  const { client, pagesFn } = createMockClient({
    meta: createMockMeta(["id", "status"], { actions }),
    data: [{ id: "1", status: "open" }],
  });
  const wrapper = mount(AsTableRoot, {
    attachTo: document.body,
    props: { url: "/orders", clientFactory: () => client as Client, ...props },
    slots: { default: () => h(AsTable) },
  });
  await flushPromises();
  await flushPromises();
  const { state } = wrapper.vm as unknown as { state: ReactiveTableState };
  return { wrapper, state, pagesFn };
}

describe("@error of <AsTableRoot>", () => {
  // First: a dialog that was loaded once stays.
  it("tells of a dialog that cannot be loaded, which opens at the next try", async () => {
    const onError = vi.fn();
    const { wrapper, state } = await page({ onError });
    net.blocked = "config";
    for (const times of [1, 2]) {
      state.showConfigDialog();
      await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(times));
      expect(onError).toHaveBeenLastCalledWith(new Error("blocked config"), "dialog");
      await flushPromises();
      expect(state.configDialogOpen.value).toBe(false);
      expect(dialog()).toBeNull();
      expect(wrapper.findAll("tbody tr").length).toBeGreaterThan(0);
    }
    net.blocked = "";
    state.showConfigDialog();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("tells of the form of an action once it is asked for, and ends the action", async () => {
    net.blocked = "form";
    const onError = vi.fn();
    const { state } = await page({ onError }, [approve]);
    expect(onError).not.toHaveBeenCalled();
    const run = state.actions.trigger(state.actions.row[0]!, { row: { id: "1" } });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledWith(new Error("blocked form"), "dialog");
    expect(await run).toBeUndefined();
    expect(state.actionFormDisplay.value).toBeNull();
  });

  it("tells of the rows of a group and the settings of the groups, which open at the next try", async () => {
    const onError = vi.fn();
    const grouping = { by: ["country"], totals: [{ fn: "count", field: "*" }] };
    const { wrapper, state } = mountSales(await openSalesClient(), { grouping, onError }, () =>
      h(AsAnalyticalTable),
    );
    await settle();
    const parts = {
      rows: () => wrapper.get("tbody button").trigger("click"),
      groups: () => state.showConfigDialog("groups"),
    };
    for (const [name, open] of Object.entries(parts)) {
      onError.mockClear();
      net.blocked = name;
      void open();
      await vi.waitFor(() => expect(onError).toHaveBeenCalled());
      expect(onError.mock.calls).toEqual([[new Error(`blocked ${name}`), "dialog"]]);
      await settle();
      expect(state.configDialogOpen.value).toBe(false);
      net.blocked = "";
      void open();
      await vi.waitFor(() => expect(dialog()).not.toBeNull());
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await vi.waitFor(() => expect(dialog()).toBeNull());
    }
  });

  it("tells of a failed request, each once", async () => {
    const onError = vi.fn();
    const { state, pagesFn } = await page({ onError });
    pagesFn.mockRejectedValue(new Error("offline"));
    state.query();
    await flushPromises();
    state.query();
    await flushPromises();
    expect(onError.mock.calls).toEqual([
      [new Error("offline"), "query"],
      [new Error("offline"), "query"],
    ]);
  });

  it("without a listener a dialog that cannot be loaded goes to the console", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { state } = await page();
    net.blocked = "config";
    state.showConfigDialog();
    const text = "[atscript-ui] A dialog of the table could not be loaded.";
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(text, new Error("blocked config")));
    expect(state.configDialogOpen.value).toBe(false);
  });
});

describe("`null` in `controls`", () => {
  it("leaves the dialog out", async () => {
    const { state } = await page(
      { controls: { configDialog: null, confirmDialog: null, actionFormDialog: null } },
      [approve],
    );
    state.showConfigDialog();
    void state.prompt("Sure?");
    void state.actions.trigger(state.actions.row[0]!, { row: { id: "1" } });
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector("[role=dialog], [role=alertdialog]")).toBeNull();
    expect(state.configDialogOpen.value).toBe(true);
    expect(state.confirmDisplay.value).not.toBeNull();
    expect(state.actionFormDisplay.value).not.toBeNull();
  });
});
