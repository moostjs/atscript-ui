import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, markRaw, nextTick } from "vue";
import { WholeValuesForm } from "./fixtures/whole-values.as";
import { mountForm } from "./helpers";

enableAutoUnmount(afterEach);

/** A custom control of an object field: a button that writes the object, and leaves the field. */
const AddressControl = markRaw(
  defineComponent({
    inheritAttrs: false,
    props: ["model", "onBlur", "error"],
    setup: (props) => () =>
      h("p", { class: "address" }, [
        h("button", {
          type: "button",
          class: "fill",
          onClick: () => (props.model.value = { ...props.model.value, zip: "2" }),
          onBlur: props.onBlur,
        }),
        props.error,
      ]),
  }),
);

function setup(errors: Record<string, string> = {}, value: Record<string, unknown> = {}) {
  const { wrapper, formData } = mountForm(WholeValuesForm, {
    errors,
    components: { address: AddressControl },
    initialValue: {
      roles: ["admin", "editor"],
      tags: ["a"],
      address: { street: "Main", zip: "1" },
      contact: "me",
      ...value,
    },
    attachTo: document.body,
  });
  return {
    wrapper,
    formData,
    field: (i: number) => wrapper.findAll(".as-multi-select-field")[i]!,
    changes: () => (wrapper.emitted("change") ?? []).map((args) => (args as unknown[]).slice(0, 3)),
  };
}

// WHY: the error of an array, object or union field stayed after its control had written a new
// value, and the form reported no change.
describe("a control that writes a structured value as a whole", () => {
  it("a multiselect's chip removed: its error goes, the change is reported at once", async () => {
    const { wrapper, field, changes } = setup({ roles: "Refused" });
    expect(field(0).text()).toContain("Refused");
    await field(0).find(".as-multi-select-chip-remove").trigger("click");
    expect(field(0).text()).not.toContain("Refused");
    expect(changes()).toEqual([["update", "roles", ["editor"]]]);
    await field(0).find(".as-multi-select-clear").trigger("click");
    expect(changes()[1]).toEqual(["update", "roles", []]);
    await wrapper.find(".as-multi-select-input").trigger("blur");
    expect(changes()).toHaveLength(2);
  });

  it("tags: a typed one is reported when the input is left, also one added by leaving it", async () => {
    const { field, changes } = setup({ tags: "Refused" });
    const input = field(1).find<HTMLInputElement>("input");
    input.element.focus();
    await input.setValue("b");
    await input.trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(field(1).text()).not.toContain("Refused");
    expect(changes()).toEqual([]);
    input.element.blur();
    await flushPromises();
    expect(changes()).toEqual([["update", "tags", ["a", "b"]]]);
    input.element.focus();
    await input.setValue("c");
    input.element.blur();
    await flushPromises();
    expect(changes().slice(1)).toEqual([["update", "tags", ["a", "b", "c"]]]);
  });

  it("what the app adds to the tags is not reported", async () => {
    const { formData, field, changes } = setup({ tags: "Refused" });
    formData.value.tags.push("b");
    await flushPromises();
    formData.value.tags = ["x"];
    await flushPromises();
    await field(1).find("input").trigger("blur");
    expect(field(1).text()).toContain("Refused");
    expect(changes()).toEqual([]);
  });

  it("a custom control of an object field", async () => {
    const { wrapper, formData, changes } = setup({ address: "Refused" });
    const address = wrapper.find(".address");
    expect(address.text()).toBe("Refused");
    await address.find(".fill").trigger("click");
    expect(address.text()).toBe("");
    expect(formData.value.address).toEqual({ street: "Main", zip: "2" });
    await address.find(".fill").trigger("blur");
    expect(changes()).toEqual([["update", "address", { street: "Main", zip: "2" }]]);
  });

  it("a union: its text is reported as typed text, its switch as a switch alone", async () => {
    const { wrapper, changes } = setup({ contact: "Refused" });
    const input = wrapper.findAll<HTMLInputElement>("input").at(-1)!;
    expect(wrapper.text()).toContain("Refused");
    await input.setValue("you");
    expect(wrapper.text()).not.toContain("Refused");
    await input.trigger("blur");
    expect(changes()).toEqual([["update", "contact", "you"]]);
    await wrapper.find(".as-variant-trigger").trigger("click");
    await wrapper.find(".as-dropdown-item:not(.as-dropdown-item--active)").trigger("click");
    await nextTick();
    await wrapper.findAll("input").at(-1)!.trigger("blur");
    expect(changes().map(([type]) => type)).toEqual(["update", "union-switch"]);
  });
});
