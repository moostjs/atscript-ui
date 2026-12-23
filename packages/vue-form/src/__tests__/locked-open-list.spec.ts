import { afterEach, describe, expect, it } from "vitest";
import {
  createFormDef,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { h, markRaw, reactive, ref } from "vue";
import AsForm from "../components/as-form.vue";
import AsMultiSelect from "../components/defaults/as-multi-select.vue";
import AsRef from "../components/defaults/as-ref.vue";
import { createDefaultTypes } from "../composables/create-default-types";

const str = { kind: "", designType: "string", tags: [] };
const META = {
  searchable: false,
  primaryKeys: ["id"],
  fields: { id: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: { id: { metadata: { "meta.id": true }, type: str } },
    },
  },
};

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

/** The control, locked by a flag of the page. */
function lockable(control: unknown, prop: string) {
  const locked = ref(false);
  const Control = markRaw((props: object) =>
    h(control as never, { ...props, [prop]: locked.value }),
  );
  return { locked, Control };
}

describe("a field locked while its list is open", () => {
  it.each(["disabled", "readonly"])(
    "a multiselect closes it, and stays closed: %s",
    async (prop) => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { locked, Control } = lockable(AsMultiSelect, prop);
      const wrapper = mount(AsForm as any, {
        props: {
          def: createFormDef(LiteralUnionMultiselect),
          formData: reactive({ value: { tags: [] } }),
          types: { ...createDefaultTypes(), multiselect: Control },
        },
        attachTo: document.body,
      });
      const list = () => document.querySelector(".as-multi-select-viewport");
      wrapper.find<HTMLInputElement>(".as-multi-select-input").element.focus();
      await flushPromises();
      expect(list()).not.toBeNull();
      locked.value = true;
      await flushPromises();
      expect(list()).toBeNull();
      locked.value = false;
      await flushPromises();
      expect(list()).toBeNull();
    },
  );

  it.each(["disabled", "readonly"])(
    "a reference picker closes it, and stays closed: %s",
    async (prop) => {
      setDefaultClientFactory(
        () =>
          ({
            meta: async () => META,
            query: async () => [{ id: "u1" }],
            invalidateMeta() {},
          }) as never,
      );
      const { RefClearForm } = await import("./fixtures/ref-forms.as");
      const def = createFormDef(RefClearForm);
      for (const field of def.fields) field.valueHelpInfo = { url: "/users", targetField: "id" };
      const { locked, Control } = lockable(AsRef, prop);
      const wrapper = mount(AsForm as any, {
        props: {
          def,
          formData: reactive({ value: {} }),
          types: { ...createDefaultTypes(), ref: Control },
        },
        attachTo: document.body,
      });
      await flushPromises();
      const list = () => document.querySelector(".as-ref-viewport");
      wrapper.find<HTMLInputElement>(".as-ref-input").element.focus();
      await flushPromises();
      expect(list()).not.toBeNull();
      locked.value = true;
      await flushPromises();
      expect(list()).toBeNull();
      locked.value = false;
      await flushPromises();
      expect(list()).toBeNull();
    },
  );
});
