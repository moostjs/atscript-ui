import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import AsOrderableList from "../components/internal/as-orderable-list.vue";

describe("<AsOrderableList>", () => {
  it("something dropped from outside moves nothing and is not opened by the browser", () => {
    const wrapper = mount(AsOrderableList, {
      props: {
        items: ["a", "b", "c"],
        getLabel: (item: string) => item,
        getValue: (item: string) => item,
        modelValue: ["a", "b", "c"],
      } as never,
    });
    const row = wrapper.find(".as-orderable-list-item").element;
    const fire = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      row.dispatchEvent(event);
      return event;
    };
    fire("dragover");
    expect(fire("drop").defaultPrevented).toBe(true);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });
});
