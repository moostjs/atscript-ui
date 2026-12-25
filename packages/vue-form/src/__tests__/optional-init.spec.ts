import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { flushPromises } from "@vue/test-utils";
import { describe, it, expect } from "vitest";
import { nextTick } from "vue";
import type { AsFormExposed } from "../components/types";
import {
  arrayType,
  mountForm as mountAnyForm,
  numberProp,
  objectType,
  stringProp,
  unionType,
} from "./helpers";

const optional = (type: TAtscriptAnnotatedType) => Object.assign(type, { optional: true });

// These tests pin the technical (tri-state) optional machinery — "Not set", the
// unset ×, the held editor — which stays supported (since 0.1.205 the default is
// business).
const mountForm: typeof mountAnyForm = (type, opts) =>
  mountAnyForm(type, { optionalMode: "technical", ...opts });

// WHY: a number switched on held a 0 nobody typed, so a click by mistake sent it; without a value
// the placeholder stayed, and the input never showed.
describe("optional-init: clicking the empty-state placeholder", () => {
  it.each([
    ["OptionalNumberField", "count", "input", "7", 7],
    ["OptionalDecimalField", "amount", ".as-decimal input", "7", "7.00"],
  ] as const)("%s: the empty input, until it is left without a value", async (...row) => {
    const [name, key, selector, typed, value] = row;
    const { [name]: type } = await import("./fixtures/optional-init.as");
    const { wrapper, formData } = mountForm(type, { trackChanges: true, attachTo: document.body });
    const vm = wrapper.vm as unknown as AsFormExposed;
    const open = async () => {
      await wrapper.find(".as-no-data").trigger("click");
      await nextTick();
    };
    await open();
    expect(wrapper.find(".as-no-data").exists()).toBe(false);
    const input = wrapper.find<HTMLInputElement>(selector);
    expect(input.element.value).toBe("");
    expect(document.activeElement).toBe(input.element);
    expect([formData.value, vm.isDirty]).toEqual([{}, false]);

    input.element.blur();
    await nextTick();
    expect(wrapper.find(".as-no-data").exists()).toBe(true);
    expect(vm.submit()).toEqual({ ok: true, data: {} });

    await open();
    await wrapper.find(selector).setValue(typed);
    (document.activeElement as HTMLElement).blur();
    await nextTick();
    expect(formData.value[key]).toBe(value);
    expect(wrapper.find(".as-no-data").exists()).toBe(false);
    wrapper.unmount();
  });

  // The union's own "Add" picks a variant whose value cannot show it yet.
  it("a number added to an optional union: its empty input, focused", async () => {
    const type = objectType({ note: optional(unionType([stringProp(), numberProp()])) });
    const { wrapper, formData } = mountForm(type, { attachTo: document.body });
    await wrapper.find(".as-object-empty-add").trigger("click");
    await wrapper.findAll(".as-dropdown-item")[1]!.trigger("click");
    await flushPromises();
    const input = wrapper.find<HTMLInputElement>("input[type=number]");
    expect([input.element.value, formData.value.note]).toEqual(["", undefined]);
    expect(document.activeElement).toBe(input.element);
    input.element.blur();
    await nextTick();
    expect(wrapper.find(".as-object-empty-add").exists()).toBe(true);
    wrapper.unmount();
  });

  it("a number added to an array of several types: the empty input of that type", async () => {
    const type = objectType({ list: arrayType(unionType([stringProp(), numberProp()])) });
    const { wrapper, formData } = mountForm(type);
    await wrapper.find(".as-array-add-btn, .as-dropdown button").trigger("click");
    await wrapper.findAll(".as-dropdown-item")[1]!.trigger("click");
    await flushPromises();
    expect(formData.value.list).toEqual([undefined]);
    await wrapper.find("input[type=number]").setValue("3");
    expect(formData.value.list).toEqual([3]);
  });

  it("string: model goes from undefined → '' (input chrome appears)", async () => {
    const { OptionalStringField } = await import("./fixtures/optional-init.as");
    const { wrapper, formData } = mountForm(OptionalStringField);
    expect(formData.value.note).toBeUndefined();
    expect(wrapper.find(".as-no-data").exists()).toBe(true);

    await wrapper.find(".as-no-data").trigger("click");
    await nextTick();

    expect(formData.value.note).toBe("");
    expect(wrapper.find(".as-no-data").exists()).toBe(false);
  });

  it("decimal with adornments: placeholder click reveals the AsDecimal merged shell", async () => {
    const { OptionalDecimalWithAdornments } = await import("./fixtures/optional-init.as");
    const { wrapper, formData } = mountForm(OptionalDecimalWithAdornments);
    expect(formData.value.price).toBeUndefined();
    expect(wrapper.find(".as-no-data").exists()).toBe(true);

    await wrapper.find(".as-no-data").trigger("click");
    await nextTick();

    expect(formData.value.price).toBeUndefined();
    // The adornment-driven `.as-decimal` shell paints; prefix + suffix render.
    expect(wrapper.find(".as-decimal").exists()).toBe(true);
    expect(wrapper.find(".as-prefix").text()).toBe("$");
    expect(wrapper.find(".as-suffix").text()).toBe("USD");
  });
});
