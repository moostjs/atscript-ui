// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { touch } from "../../../ui-core/src/__tests__/dom-helpers";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

enableAutoUnmount(afterEach);

const status = mockColumn("status", { type: "enum", options: [{ key: "on", label: "On sale" }] });
const price = mockColumn("price", { type: "number", valueKind: "number" });

it.each([
  ["with a list", status, "on"],
  ["without one", price, 5],
] as const)(
  "a field %s: a press beside the chips is one on the input",
  async (_, column, value) => {
    const { state, wrapper } = mountWithTableContext(AsFilterField, {
      columns: [column],
      props: { column },
      onReady: (own) => (own.filters.value = { [column.path]: [{ type: "eq", value: [value] }] }),
    });
    await flushPromises();
    const input = wrapper.find("input").element;
    const isUsed = () => [
      document.activeElement === input,
      !!document.querySelector(".as-filter-field-dropdown"),
    ];
    const find = (part: string) => wrapper.find<HTMLElement>(`.as-filter-field-${part}`);
    for (const part of ["chips", "input"]) {
      await find(part).trigger("click");
      await flushPromises();
      expect(isUsed(), part).toEqual([true, column === status]);
      await wrapper.find("input").trigger("keydown", { key: "Escape" });
      input.blur();
      await flushPromises();
    }

    // The click that ends a drag of the chips.
    const send = (type: string, clientX: number) =>
      find("chip-text").element.dispatchEvent(
        new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, clientX }),
      );
    send("pointerdown", 50);
    send("pointermove", 20);
    send("pointerup", 20);
    await find("chips").trigger("click", { detail: 1 });
    await flushPromises();
    expect(isUsed()).toEqual([false, false]);

    // The browser gives the click of a finger to the closest button: it was on the chip beside the ×.
    touch(find("chip-remove").element, find("chip-text").element);
    await find("chip-remove").trigger("click", { detail: 1 });
    await flushPromises();
    expect(isUsed()).toEqual([true, column === status]);
    expect(state.filters.value[column.path]).toHaveLength(1);
    await wrapper.find("input").trigger("keydown", { key: "Escape" });

    // A press on a chip leaves the focus where it is: nothing moves before the click.
    input.focus();
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    find("chip-remove").element.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await find("chip-remove").trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(input);
    expect(state.filters.value[column.path]).toBeUndefined();
  },
);
