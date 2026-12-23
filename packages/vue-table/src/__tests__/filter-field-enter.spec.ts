// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

enableAutoUnmount(afterEach);
afterEach(() => vi.useRealTimers());

const CITIES = ["Aachen", "Berlin", "Bern"];

async function openCity() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const answers: (() => void)[] = [];
  const city = mockColumn("city", { distinct: { url: "/orders", field: "city" } });
  const { state, wrapper } = mountWithTableContext(AsFilterField, {
    columns: [city],
    props: { column: city },
    onReady: (table) => {
      table.valuePickers.distinctPager = () => (text) =>
        new Promise((resolve) => {
          const data = CITIES.filter((name) => name.toLowerCase().includes(text)).map((name) => ({
            __value: name,
            __label: name,
          }));
          answers.push(() =>
            resolve({ data, count: data.length, page: 1, itemsPerPage: 100, pages: 1 }),
          );
        });
    },
  });
  const settle = async () => {
    await flushPromises();
    vi.advanceTimersByTime(1000);
    await flushPromises();
  };
  const input = wrapper.find("input");
  await flushPromises();
  await input.trigger("focus");
  await settle();
  answers.at(-1)!();
  await settle();
  return {
    input,
    settle,
    answer: async () => {
      answers.at(-1)!();
      await settle();
    },
    enter: async () => {
      const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
      input.element.dispatchEvent(event);
      await flushPromises();
      return event.defaultPrevented;
    },
    picked: () => state.filters.value.city ?? [],
  };
}

// WHY: "ber" and Enter filtered by the first value of the list before, "Aachen".
it("Enter takes the typed text until the values for it are there, then the marked value", async () => {
  const { input, settle, answer, enter, picked } = await openCity();
  await input.setValue("ber");
  expect(await enter()).toBe(true);
  expect(picked()).toEqual([{ type: "contains", value: ["ber"] }]);
  expect(input.element.value).toBe("");
  await settle();
  await input.setValue("bern");
  await settle();
  // The request runs.
  expect(await enter()).toBe(true);
  expect(picked().at(-1)).toEqual({ type: "contains", value: ["bern"] });
  await input.setValue("berl");
  await settle();
  await answer();
  await enter();
  expect(picked()).toContainEqual({ type: "eq", value: ["Berlin"] });
});

it("Enter picks nothing while the list still shows the matches of a text that was deleted", async () => {
  const { input, settle, answer, enter, picked } = await openCity();
  await input.setValue("ber");
  await settle();
  await answer();
  await input.setValue("");
  expect(await enter()).toBe(true);
  expect(picked()).toEqual([]);
});
