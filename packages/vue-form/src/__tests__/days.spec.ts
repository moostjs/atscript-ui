import type { UiTranslate } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, type Component } from "vue";
import AsForm from "../components/as-form.vue";
import { createAsFormDef } from "../index";
import { createDefaultTypes } from "../composables/create-default-types";
import { provideAsLocale } from "../composables/use-as-locale";
import { DaysForm } from "./fixtures/days.as";
import { fieldOf } from "./helpers";

enableAutoUnmount(afterEach);

function newForm(value: Record<string, unknown> = {}, translate?: UiTranslate) {
  const { def, formData } = createAsFormDef(DaysForm);
  Object.assign(formData.value, value);
  const onSubmit = vi.fn();
  const wrapper = mount(
    defineComponent({
      setup() {
        if (translate) provideAsLocale(() => "de", translate);
        const types = createDefaultTypes();
        return () => h(AsForm as Component, { def, formData, types, onSubmit });
      },
    }),
  );
  const input = (label: string) => fieldOf(wrapper, label).find<HTMLInputElement>("input");
  const submit = async () => {
    await wrapper.find("form").trigger("submit");
    await nextTick();
    return wrapper.findAll("[role=alert]").map((one) => one.text());
  };
  return { wrapper, formData, onSubmit, input, submit };
}

describe.each(["Pacific/Auckland", "America/Los_Angeles", "UTC"])("a string.day, TZ=%s", (zone) => {
  it.each(["2026-09-27", "2026-03-08", "2026-12-31"])(
    "%s: picked, sent, shown again",
    async (day) => {
      vi.stubEnv("TZ", zone);
      const { input, submit, onSubmit } = newForm();
      expect(input("Due").attributes("type")).toBe("date");
      await input("Due").setValue(day);
      expect(await submit()).toEqual([]);
      expect(onSubmit).toHaveBeenCalledWith({ due: day });
      expect(newForm({ due: day }).input("Due").element.value).toBe(day);
      vi.unstubAllEnvs();
    },
  );
});

it.each(["2026-02-30", "26-12-31", "12/31/2026", "2027-02-29"])(
  "a typed %s is refused, in the language of the app",
  async (typed) => {
    const value = { due: "2026-12-31", typed };
    const { submit, onSubmit } = newForm(value);
    expect(await submit()).toEqual(["Expected a real day such as 2026-12-31."]);
    const de: UiTranslate = (id) => (id === "DAY" ? "Kein Tag, wie 2026-12-31" : undefined);
    expect(await newForm(value, de).submit()).toEqual(["Kein Tag, wie 2026-12-31"]);
    expect(onSubmit).not.toHaveBeenCalled();
  },
);

it("a day or a word: the day has its own name and input", async () => {
  const { wrapper, submit, onSubmit } = newForm({ due: "2026-12-31", delivery: "2026-09-27" });
  const delivery = fieldOf(wrapper, "Delivery");
  const input = delivery.find<HTMLInputElement>("input[type=date]");
  expect(input.element.value).toBe("2026-09-27");
  expect(delivery.find(".as-variant-trigger").text()).toBe("Date");
  expect(await submit()).toEqual([]);
  expect(onSubmit).toHaveBeenCalledWith({ due: "2026-12-31", delivery: "2026-09-27" });
});
