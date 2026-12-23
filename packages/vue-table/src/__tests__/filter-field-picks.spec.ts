// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import type { ColumnDef } from "@atscript/ui";
import type { ReactiveTableState } from "@atscript/ui-core/table";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

enableAutoUnmount(afterEach);
afterEach(() => vi.useRealTimers());

const CITIES = ["Berlin", "Bonn", "New Delhi", "New Jersey", "New York"];
const withText = (text: string) =>
  CITIES.filter((city) => city.toLowerCase().includes(text.toLowerCase()));

async function openField(column: ColumnDef, onReady?: (state: ReactiveTableState) => void) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { state, wrapper } = mountWithTableContext(AsFilterField, {
    columns: [column],
    props: { column },
    onReady,
  });
  /** Longer than a search waits for more typing. */
  const later = async () => {
    await flushPromises();
    vi.advanceTimersByTime(1000);
    await flushPromises();
  };
  await flushPromises();
  const input = wrapper.find("input");
  const options = () => [...document.querySelectorAll<HTMLElement>("[role=option]")];
  await input.trigger("focus");
  await later();
  return {
    input,
    later,
    listed: () => options().map((option) => option.textContent!.trim()),
    type: async (text: string) => {
      await input.setValue(text);
      await later();
    },
    click: async (index: number) => {
      options()[index]!.click();
      await later();
    },
    press: async (key: string, init: KeyboardEventInit = {}) => {
      await input.trigger("keydown", { key, ...init });
      await later();
    },
    picked: () => (state.filters.value[column.path] ?? []).map((c) => c.value[0]),
  };
}

const status = mockColumn("status", {
  type: "enum",
  options: Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, label: `Label ${i}` })),
});

it("two values are picked after one search that the server did", async () => {
  const asked: string[] = [];
  const city = mockColumn("city", { distinct: { url: "/orders", field: "city" } });
  const { input, listed, type, click, picked } = await openField(city, (state) => {
    state.valuePickers.distinctPager = () => async (text) => {
      asked.push(text);
      const data = withText(text).map((name) => ({ __value: name, __label: name }));
      return { data, count: data.length, page: 1, itemsPerPage: 100, pages: 1 };
    };
  });
  await type("new");
  await click(2);
  expect([input.element.value, listed()]).toEqual(["", withText("new")]);
  await click(1);
  expect(picked()).toEqual(["New York", "New Jersey"]);
  expect(asked).toEqual(["", "new"]);
  await type("bo");
  expect(listed()).toEqual(["Bonn"]);
});

it("two options are picked after one search in them, and Enter takes the marked one out", async () => {
  const { input, listed, type, click, press, picked } = await openField(status);
  await type("Label 1");
  const found = ["Label 1", "Label 10", "Label 11"];
  await click(0);
  expect([input.element.value, listed()]).toEqual(["", found]);
  await press("Enter");
  expect([picked(), listed()]).toEqual([[], found]);
  await click(1);
  await click(2);
  expect(picked()).toEqual(["k10", "k11"]);
});

it("Ctrl or Cmd with Backspace takes all chips, but not while it is held down", async () => {
  const { input, press, click, picked } = await openField(status);
  await click(0);
  await click(1);
  await input.trigger("keydown", { key: "Backspace", metaKey: true, repeat: true });
  expect(picked()).toEqual(["k0", "k1"]);
  await press("Backspace", { metaKey: true });
  expect(picked()).toEqual([]);
});
