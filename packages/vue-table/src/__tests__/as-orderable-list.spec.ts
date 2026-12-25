import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import AsOrderableList from "../components/internal/as-orderable-list.vue";

describe("<AsOrderableList>", () => {
  afterEach(() => document.body.replaceChildren());

  function mounted(disabled?: string[]) {
    const wrapper = mount(AsOrderableList, {
      attachTo: document.body,
      props: {
        items: ["a", "b", "c"],
        getLabel: (item: string) => item,
        getValue: (item: string) => item,
        modelValue: ["a", "b", "c"],
        disabled,
        "onUpdate:modelValue": (modelValue: string[]) => wrapper.setProps({ modelValue } as never),
      } as never,
    });
    const box = wrapper.find("[role=listbox]").element;
    box.getBoundingClientRect = () => new DOMRect(0, 0, 100, 60);
    const rows = () => [...box.querySelectorAll<HTMLElement>("[role=option]")];
    const send = (type: string, y: number, on: EventTarget = window) => {
      // The rows change places on the page.
      for (const [at, row] of rows().entries()) {
        row.getBoundingClientRect = () => new DOMRect(0, at * 20, 100, 20);
      }
      const init = { bubbles: true, cancelable: true, isPrimary: true, clientX: 5, clientY: y };
      on.dispatchEvent(new PointerEvent(type, init));
    };
    async function drag(from: number, y: number) {
      send("pointerdown", from * 20 + 10, rows()[from]!.querySelector(".as-orderable-list-grip")!);
      send("pointermove", y);
      await nextTick();
      const marks = [".as-orderable-list-item-dragging", ".as-orderable-list-drop-indicator"];
      const shown = marks.map((mark) => box.querySelectorAll(mark).length);
      send("pointerup", y);
      await nextTick();
      return shown;
    }
    const order = () => rows().map((row) => row.textContent!.trim());
    return { wrapper, drag, order, rows };
  }

  it("the mouse, a pen or a finger drags the rows by their grips, also those moved before", async () => {
    const { wrapper, drag, order, rows } = mounted();
    expect(await drag(0, 45)).toEqual([1, 1]);
    expect(order()).toEqual(["b", "a", "c"]);
    await wrapper.find("[title='Move down']").trigger("click");
    expect(order()).toEqual(["a", "b", "c"]);
    await drag(0, 55);
    expect(order()).toEqual(["b", "c", "a"]);
    expect(wrapper.props()).toMatchObject({ modelValue: ["b", "c", "a"] });
    expect(rows().every((row) => row.getAttribute("aria-selected") === "true")).toBe(true);
  });

  it("a line shows a drop below the last row", async () => {
    const { wrapper, drag } = mounted();
    let end = 0;
    const line = () => wrapper.findAll(".as-orderable-list-drop-indicator-end").length;
    const stop = new MutationObserver(() => (end = Math.max(end, line())));
    stop.observe(wrapper.element, { childList: true, subtree: true });
    expect(await drag(0, 55)).toEqual([1, 0]);
    expect([end, line()]).toEqual([1, 0]);
    stop.disconnect();
  });

  it("a locked row stays where it is", async () => {
    const { wrapper, drag, order } = mounted(["a"]);
    expect(await drag(0, 45)).toEqual([0, 0]);
    expect(await drag(2, 5)).toEqual([1, 0]);
    expect(order()).toEqual(["a", "b", "c"]);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });
});
