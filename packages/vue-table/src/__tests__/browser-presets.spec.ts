// @vitest-environment happy-dom
import type { Client } from "@atscript/db-client";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineComponent, h, ref, shallowRef } from "vue";
import AsPresetPicker from "../components/as-preset-picker.vue";
import AsTableRoot from "../components/as-table-root.vue";
import {
  AS_PRESETS_APP,
  browserPresets,
  moveBrowserPresets,
  type AsPresetConfig,
  type ReactiveTableState,
} from "../index";
import { createMockClient, createMockMeta } from "./helpers";

const mounted: { unmount: () => void }[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  vi.unstubAllGlobals();
});

it("presets in the browser are saved from the menu and there again, each user's own, without a request", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const { client } = createMockClient({ meta: createMockMeta(["name"]), data: [{ name: "a" }] });
  const clientFactory = vi.fn(() => client as unknown as Client);
  const user = ref<string | undefined>("ann");
  const show = async () => {
    const Page = defineComponent(() => {
      const preset = { store: browserPresets({ user }), tableKey: "products" };
      return () =>
        h(AsTableRoot, { url: "/products", clientFactory, preset } as never, () =>
          h(AsPresetPicker),
        );
    });
    const wrapper = mount(Page, {
      attachTo: document.body,
      global: { provide: { [AS_PRESETS_APP as symbol]: "shop" } },
    });
    mounted.push(wrapper);
    await flushPromises();
    return wrapper;
  };
  const trigger = () => document.querySelector<HTMLElement>(".as-preset-picker-trigger")!;
  const items = async () => {
    trigger().click();
    await flushPromises();
    return [...document.querySelectorAll(".as-preset-picker-item-label")].map((e) => e.textContent);
  };

  const first = await show();
  await items();
  [...document.querySelectorAll<HTMLElement>(".as-preset-picker-action")]
    .find((el) => el.textContent!.includes("Save as"))!
    .click();
  await flushPromises();
  expect(document.querySelector(".as-preset-picker-popover-public")).toBeNull();
  const input = document.querySelector<HTMLInputElement>(".as-preset-picker-popover-input")!;
  input.value = "Mine";
  input.dispatchEvent(new Event("input"));
  await flushPromises();
  document.querySelector<HTMLElement>(".as-preset-picker-popover-save")!.click();
  await flushPromises();
  expect(trigger().textContent).toBe("Mine");
  first.unmount();
  mounted.length = 0;

  await show();
  expect(await items()).toEqual(["Standard", "Mine"]);
  user.value = "bob";
  await flushPromises();
  expect(
    [...document.querySelectorAll(".as-preset-picker-item-label")].map((e) => e.textContent),
  ).toEqual(["Standard"]);
  user.value = undefined;
  await flushPromises();
  expect(trigger()).toBeNull();
  expect(clientFactory.mock.calls.every(([url]: string[]) => url === "/products")).toBe(true);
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
  const { client } = createMockClient({ meta: createMockMeta(["name"]), data: [{ name: "a" }] });
  const { client: presets, rows } = presetsEndpoint();
  const clientFactory = vi.fn(
    (url: string) => (url === "/presets" ? presets : client) as unknown as Client,
  );
  const preset = shallowRef<AsPresetConfig>({ store: browserPresets(), tableKey: "products" });
  let state!: ReactiveTableState;
  const Page = defineComponent(
    () => () =>
      h(
        AsTableRoot as unknown as Parameters<typeof h>[0],
        { url: "/products", clientFactory, preset: preset.value },
        {
          default: ({ state: own }: { state: ReactiveTableState }) => {
            state = own;
            return h(AsPresetPicker);
          },
        },
      ),
  );
  mounted.push(
    mount(Page, {
      attachTo: document.body,
      global: { provide: { [AS_PRESETS_APP as symbol]: "shop" } },
    }),
  );
  await flushPromises();
  await state.preset.saveAs("Mine");
  expect(presets.query).not.toHaveBeenCalled();

  await moveBrowserPresets({ to: "/presets", app: "shop", clientFactory: clientFactory as never });
  preset.value = { url: "/presets", tableKey: "products" };
  await flushPromises();
  expect(document.querySelector(".as-preset-picker-trigger")!.textContent).toBe("Mine");
  expect([state.preset.activeId.value, state.preset.isDirty.value]).toEqual(["s1", false]);
  await state.preset.saveAs("More");
  expect(rows).toHaveLength(2);
  expect(localStorage).toHaveLength(0);
  expect(warn).not.toHaveBeenCalled();
  // The rest is read once.
  preset.value = { url: "/presets", tableKey: "others" };
  await flushPromises();
  expect(warn).toHaveBeenCalledWith(expect.stringContaining(":preset changed after mount"));
  warn.mockRestore();
});
