import { createFormDef, fieldOf as defField } from "@atscript/ui";
import { createAsFormDef } from "@atscript/ui-core/form";
import { installDynamicResolver } from "@atscript/ui-fns";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent, h, nextTick, reactive, ref, shallowRef } from "vue";
import { renderToString } from "vue/server-renderer";
import AsField from "../components/as-field.vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsForm, type UseAsFormReturn } from "../composables/use-as-form";
import { FormLevelForm } from "./fixtures/errors-without-field.as";
import { pickVariant } from "./helpers";

beforeEach(() => installDynamicResolver());

const RECORD = () => ({
  title: "A",
  secret: "",
  box: { city: "Berlin" },
  contact: { email: "a@b.c" },
  rows: [{ name: "x" }, { name: "y" }],
});

/** `<AsForm>` with `errors` from the app, or none. */
async function mountErrors(first?: Record<string, string>) {
  const { def, formData } = createAsFormDef(FormLevelForm);
  formData.value = RECORD() as unknown as typeof formData.value;
  const data = reactive(formData) as { value: Record<string, any> };
  const errors = shallowRef(first);
  const form = shallowRef<AsFormExposed>()!;
  const types = createDefaultTypes();
  const wrapper = mount(() =>
    h(AsForm, {
      ref: (instance: unknown) => (form.value = instance as AsFormExposed),
      def,
      formData: data,
      types,
      errors: errors.value,
    }),
  );
  await flushPromises();
  /** Every message on the page: in the banner, and at fields. */
  const shown = () => ({
    banner: wrapper.findAll(".as-form-error-list li").map((line) => line.text()),
    form: wrapper.find(".as-form-error-message").exists()
      ? wrapper.find(".as-form-error-message").element.firstChild!.textContent!.trim()
      : undefined,
    fields: wrapper
      .findAll(".as-error-slot, .as-collapsible-error")
      .filter((slot) => !slot.element.closest("[style*='display: none']"))
      .map((slot) => slot.text())
      .filter(Boolean),
  });
  return { wrapper, data, errors, form: () => form.value!, shown };
}

const EVERYWHERE = {
  __form: "Not saved",
  title: "Taken",
  secret: "Hidden one",
  "box.city": "In a closed section",
  "contact.phone": "Of another variant",
  "rows.1.name": "In a row",
  "rows.7.name": "Of no row",
  tilte: "Misspelled",
};
const SHOWN = {
  form: "Not saved",
  banner: [
    "Secret: Hidden one",
    "Contact: Of another variant",
    "Name: Of no row",
    "tilte: Misspelled",
  ],
  fields: ["Taken", "In a closed section", "In a row"],
};

describe("an error at a path", () => {
  // WHY: `setErrors({ __form })` and a path without a field showed nothing at all.
  it("shows once, at its field or in the banner, set by `setErrors`", async () => {
    const { form, shown } = await mountErrors();
    form().setErrors(EVERYWHERE);
    await flushPromises();
    const { banner, ...others } = shown();
    expect(banner.toSorted()).toEqual(SHOWN.banner.toSorted());
    expect(others).toEqual({ form: SHOWN.form, fields: SHOWN.fields });
  });

  it("and given as `errors`", async () => {
    const { shown } = await mountErrors(EVERYWHERE);
    const { banner, ...others } = shown();
    expect(banner.toSorted()).toEqual(SHOWN.banner.toSorted());
    expect(others).toEqual({ form: SHOWN.form, fields: SHOWN.fields });
  });

  it("of the form's own data (`\"\"`) is the form's own", async () => {
    const { form, shown, errors } = await mountErrors({ "": "Given" });
    expect(shown().form).toBe("Given");
    errors.value = undefined;
    form().setErrors({ "": "Set" });
    await flushPromises();
    expect(shown().form).toBe("Set");
  });
});

describe("the errors of `setErrors` in the banner", () => {
  it("go with the banner's button and come back with the next ones; a submit and `clearErrors` drop them", async () => {
    const { wrapper, form, shown } = await mountErrors();
    const set = async () => {
      form().setErrors({ __form: "Not saved", tilte: "Misspelled" });
      await flushPromises();
    };
    const nothing = { form: undefined, banner: [], fields: [] };
    await set();
    await wrapper.find(".as-form-error-dismiss").trigger("click");
    expect(shown()).toEqual(nothing);
    await set();
    expect(shown().banner).toHaveLength(1);
    form().clearErrors();
    await flushPromises();
    expect(shown()).toEqual(nothing);
    await set();
    form().submit();
    await flushPromises();
    expect(shown().form).toBeUndefined();
    expect(shown().banner).not.toContain("tilte: Misspelled");
    await set();
    await form().reset();
    await flushPromises();
    expect(shown().form).toBeUndefined();
  });

  it("move to their field when that comes, and go with an edit around them", async () => {
    const { wrapper, data, form, shown } = await mountErrors();
    form().setErrors({ "contact.phone": "Wrong number", "rows.2.name": "Too short" });
    await flushPromises();
    expect(shown().banner).toHaveLength(2);
    data.value.rows.push({ name: "z" });
    await flushPromises();
    expect(shown()).toMatchObject({ banner: ["Contact: Wrong number"], fields: ["Too short"] });
    await pickVariant(wrapper, "Phone");
    await flushPromises();
    expect(shown().banner).toEqual([]);
  });

  it("do not come back for a row that was removed", async () => {
    const { wrapper, form, shown } = await mountErrors();
    form().setErrors({ "rows.0.name": "First", "rows.1.name": "Second" });
    await flushPromises();
    const remove = () =>
      wrapper.find(
        "details details .as-array-remove-btn, details details button[aria-label^=Remove]",
      );
    expect(remove().exists()).toBe(true);
    await remove().trigger("click");
    await flushPromises();
    expect(shown()).toEqual({ form: undefined, banner: [], fields: ["Second"] });
    await remove().trigger("click");
    await flushPromises();
    expect(shown()).toEqual({ form: undefined, banner: [], fields: [] });
  });
});

/** A form root of the app's own that shows one field at a time, as tabs do. */
async function mountTabs() {
  const def = createFormDef(FormLevelForm);
  const formData = reactive({ value: RECORD() as Record<string, any> });
  const tab = ref<"title" | "box" | undefined>("title");
  let form!: UseAsFormReturn;
  const wrapper = mount(
    defineComponent({
      setup() {
        form = useAsForm({
          def: () => def,
          formData: () => formData,
          types: () => createDefaultTypes() as never,
        });
        return () => [
          h("p", form.formError.value),
          ...form.hiddenErrors.value.map((e) =>
            h("li", { key: e.path }, `${e.label}: ${e.message}`),
          ),
          tab.value && h(AsField, { key: tab.value, field: defField(def, tab.value) }),
        ];
      },
    }),
  );
  await flushPromises();
  const listed = () => wrapper.findAll("li").map((line) => line.text());
  const at = () => wrapper.findAll(".as-error-slot, .as-collapsible-error").map((e) => e.text());
  return { form, formData, tab, wrapper, listed, at };
}

describe("a field that leaves the page", () => {
  it("leaves its error to the banner, and takes it back", async () => {
    const { form, tab, listed, at } = await mountTabs();
    form.setErrors({ title: "Taken" });
    await flushPromises();
    expect([listed(), at()]).toEqual([[], ["Taken"]]);
    tab.value = "box";
    await flushPromises();
    expect(listed()).toEqual(["Title: Taken"]);
    tab.value = "title";
    await flushPromises();
    expect([listed(), at()]).toEqual([[], ["Taken"]]);
  });

  it("but not one of a value that has changed", async () => {
    const { form, formData, tab, listed } = await mountTabs();
    form.setErrors({ title: "Taken" });
    await flushPromises();
    formData.value.title = "B";
    tab.value = undefined;
    await flushPromises();
    expect(listed()).toEqual([]);
  });

  // WHY: the submit was refused, and the page said nothing.
  it("is judged by a submit all the same, and so is the form's own rule without its field", async () => {
    const { form, formData, listed, wrapper } = await mountTabs();
    formData.value.box.city = "";
    formData.value.title = "forbidden";
    form.onSubmit();
    await flushPromises();
    expect(listed()).toContain("City: City is missing");
    expect(wrapper.find("p").text()).toBe("This title is not allowed");
  });
});

it("a server render does not call every field missing", async () => {
  const def = createFormDef(FormLevelForm);
  const props = {
    def,
    formData: { value: RECORD() },
    types: createDefaultTypes(),
    errors: { title: "Taken" },
  };
  vi.stubGlobal("window", undefined);
  try {
    const html = await renderToString(createSSRApp({ render: () => h(AsForm, props) }));
    await nextTick();
    expect(html).toContain("Taken");
    expect(html).not.toContain("as-form-error-list");
  } finally {
    vi.unstubAllGlobals();
  }
});
