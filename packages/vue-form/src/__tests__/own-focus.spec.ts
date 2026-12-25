import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { removeRowKeepingFocus, useAsGroupUse } from "../index";

// What a control or a list of the app's own needs so that a keyboard user stays where they are.
describe("useAsGroupUse", () => {
  it("tells once that the user has left all inputs of the group", async () => {
    const onLeave = vi.fn();
    const onChange = vi.fn();
    const Group = defineComponent(() => {
      const { groupProps } = useAsGroupUse(onLeave);
      return () => [
        h("div", { ...groupProps }, [
          h("input", { type: "checkbox", onChange }),
          h("input", { type: "checkbox" }),
        ]),
        h("button"),
      ];
    });
    const wrapper = mount(Group, { attachTo: document.body });
    const [first, second] = wrapper.findAll("input");
    first!.element.focus();
    second!.element.focus();
    expect(onLeave).not.toHaveBeenCalled();
    wrapper.find("button").element.focus();
    expect(onLeave).toHaveBeenCalledOnce();
    await first!.trigger("change");
    expect(onChange).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(first!.element);
    wrapper.unmount();
  });
});

describe("removeRowKeepingFocus", () => {
  it("the focus goes from the removed row to the next one, then to Add", async () => {
    const rows = ref(["a", "b"]);
    const list = ref<HTMLElement>();
    const add = ref<HTMLElement>();
    const remove = (index: number) =>
      removeRowKeepingFocus(() => rows.value.splice(index, 1), index, {
        rows: () => [...list.value!.children],
        removeButton: (row) => row.querySelector("button"),
        addButton: () => add.value,
      });
    const wrapper = mount(
      () => [
        h(
          "ul",
          { ref: list },
          rows.value.map((row, i) =>
            h("li", { key: row }, h("button", { id: row, onClick: () => remove(i) })),
          ),
        ),
        h("button", { ref: add, id: "add" }),
      ],
      { attachTo: document.body },
    );
    for (const next of ["b", "add"]) {
      const button = list.value!.querySelector("button")!;
      button.focus();
      button.click();
      await nextTick();
      await nextTick();
      expect(document.activeElement?.id).toBe(next);
    }
    wrapper.unmount();
  });
});
