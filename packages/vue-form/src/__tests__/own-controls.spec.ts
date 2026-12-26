// Controls with markup of the app over `useAsField`: an amount in cents, a dropdown that lists a
// dictionary, and the short examples of the docs.
import {
  createFormDef,
  fieldOf,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setValueHelpCacheTtl,
  type FormFieldDef,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h, reactive, type Component } from "vue";
import {
  provideAsLocale,
  useAsDecimalInput,
  useAsField,
  useAsForm,
  type UseAsFormReturn,
} from "../index";
import { ControlsForm } from "./fixtures/own-markup.as";
import DocsFirstError from "./own-markup/DocsFirstError.vue";
import DocsNumber from "./own-markup/DocsNumber.vue";
import DocsRecord from "./own-markup/DocsRecord.vue";
import OwnValue from "./own-markup/OwnValue.vue";

const str = { kind: "", designType: "string", tags: [] };
const META = {
  searchable: false,
  primaryKeys: ["code"],
  fields: { code: {}, name: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        code: { metadata: { "meta.id": true }, type: str },
        name: { metadata: { "ui.dict.label": true }, type: str },
      },
    },
  },
};
const CITIES = [
  { code: "BER", name: "Berlin" },
  { code: "LYO", name: "Lyon" },
];

beforeEach(() => {
  setValueHelpCacheTtl(-1);
  const query = async () => CITIES;
  const client = { meta: async () => META, query, invalidateMeta: () => {} };
  setDefaultClientFactory(() => client as never);
});
afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  setValueHelpCacheTtl(5000);
  document.body.innerHTML = "";
});
// Before the caches are reset: the last hook registered runs first.
enableAutoUnmount(afterEach);

async function mountControl(
  name: "total" | "weight" | "city",
  control: Component,
  value: Partial<ControlsForm>,
) {
  const def = createFormDef(ControlsForm);
  const valueHelpInfo = {
    url: "/cities",
    targetField: "code",
    fill: [{ local: "cityName", target: "name" }],
  };
  const own = fieldOf(def, name);
  const field = (name === "city" ? { ...own, valueHelpInfo } : own) as FormFieldDef;
  const formData = reactive({ value }) as { value: Partial<ControlsForm> };
  let form!: UseAsFormReturn;
  const Page = defineComponent({
    setup() {
      provideAsLocale(() => "de-DE");
      form = useAsForm({ def: () => def, formData: () => formData }) as UseAsFormReturn;
      return () => h(control, { field });
    },
  });
  const wrapper = mount(Page, { attachTo: document.body });
  await flushPromises();
  return { wrapper, formData, form };
}

describe("an amount stored in cents", () => {
  const Amount = defineComponent({
    props: ["field"],
    setup(props) {
      const own = useAsField<string | null | undefined>(() => props.field);
      const { model, emptiedValue, error, hint, readonly, onBlur, scale, precisionScale } = own;
      const { inputProps } = useAsDecimalInput({
        modelValue: () => model.value,
        onCommit: (value) => (model.value = (value ?? emptiedValue.value) as string | undefined),
        scale: () => scale.value,
        storageScale: () => precisionScale.value,
        onBlur,
      });
      return () => [
        h("input", { ...inputProps.value, readonly: readonly.value }),
        h("em", error.value),
        h("small", hint.value),
        h("b", own.prefix.value),
      ];
    },
  });

  it("is typed and shown in euros, with the comma of the user", async () => {
    const { wrapper, formData } = await mountControl("total", Amount, {
      currency: "EUR",
      total: 1999,
    });
    const input = wrapper.find("input");
    expect(input.element.value).toBe("19,99");
    expect(wrapper.find("b").text()).toBe("€");
    await input.trigger("focus");
    await input.setValue("1234,5");
    expect(formData.value.total).toBe(123450);
    expect(input.element.value).toBe("1234,5");
    await input.trigger("blur");
    expect(input.element.value).toBe("1.234,50");
    await input.trigger("focus");
    await input.setValue("");
    await input.trigger("blur");
    expect(formData.value.total).toBeUndefined();
  });

  it("says its limit in euros, and takes no number while the currency is missing", async () => {
    const { wrapper, formData, form } = await mountControl("total", Amount, {
      currency: "EUR",
      total: 50,
    });
    form.onSubmit();
    await flushPromises();
    expect(wrapper.find("em").text()).toMatch(/1,00/);
    expect(wrapper.find("em").text()).not.toContain("100");
    formData.value.total = 1999;
    await flushPromises();
    // The yen has no cents: the amount stays, its decimals go.
    formData.value.currency = "JPY";
    await flushPromises();
    expect(wrapper.find("input").element.value).toBe("19");
    expect(formData.value.total).toBe(19);
    formData.value.currency = undefined;
    await flushPromises();
    expect(wrapper.find("input").element.readOnly).toBe(true);
    expect(wrapper.find("small").text()).toBe("Choose a currency first");
  });
});

describe("a dropdown that lists a dictionary", () => {
  it("has its rows as options, and a pick fills the field next to it", async () => {
    const { wrapper, formData } = await mountControl("city", OwnValue, {});
    const select = wrapper.find("select");
    expect(select.findAll("option").map((option) => option.text())).toEqual(["", "Berlin", "Lyon"]);
    await select.setValue("LYO");
    expect(formData.value).toMatchObject({ city: "LYO", cityName: "Lyon" });
    await flushPromises();
    expect(select.element.value).toBe("LYO");
    await select.setValue("");
    expect(formData.value.city).toBeUndefined();
    expect(formData.value.cityName).toBeUndefined();
  });

  it("keeps a stored value that is not in the dictionary any more", async () => {
    const { wrapper } = await mountControl("city", OwnValue, { city: "XXX" });
    const select = wrapper.find("select");
    expect(select.element.value).toBe("XXX");
    expect(select.findAll("option")).toHaveLength(4);
  });
});

describe("the examples of the docs", () => {
  it("a number", async () => {
    const { wrapper, formData } = await mountControl("weight", DocsNumber, {});
    const input = wrapper.find("input");
    input.element.value = "1,5";
    await input.trigger("change");
    expect(formData.value.weight).toBe(1.5);
    expect(input.element.value).toBe("1,5");
    input.element.value = "";
    await input.trigger("change");
    expect(formData.value.weight).toBeNull();
  });

  it("a record from the server", async () => {
    const { wrapper, formData } = await mountControl("city", DocsRecord, {});
    const [berlin] = wrapper.findAll("button");
    expect(berlin!.text()).toBe("Berlin");
    await berlin!.trigger("click");
    expect(formData.value).toMatchObject({ city: "BER", cityName: "Berlin" });
  });

  it("the focus on the first error", async () => {
    const wrapper = mount(DocsFirstError, { attachTo: document.body });
    const [first, second] = wrapper.findAll("input");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(document.activeElement).toBe(first!.element);
    await first!.setValue("a");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(document.activeElement).toBe(second!.element);
    await second!.setValue("b");
    await wrapper.find("form").trigger("submit");
    expect(wrapper.emitted("save")).toHaveLength(1);
  });
});
