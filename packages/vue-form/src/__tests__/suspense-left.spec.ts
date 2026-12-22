import {
  createFormDef,
  getMetaEntry,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setMetaCacheMaxEntries,
  setUiLocale,
  type FormFieldDef,
} from "@atscript/ui";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { defineComponent, h, reactive, ref, Suspense } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsField } from "../composables/use-as-field";
import { SingularLabelArray } from "./fixtures/array-forms.as";
import { RefFillForm, SelectFillForm } from "./fixtures/ref-fill-forms.as";
import { mountForm } from "./helpers";

// WHY: a <Suspense> given other content before it resolved drops the unmount hooks of what it was
// mounting; only the effect scopes are stopped.
afterEach(() => {
  setUiLocale(undefined);
  setMetaCacheMaxEntries();
  resetMetaCache();
  resetDefaultClientFactory();
  vi.restoreAllMocks();
});

const Never = defineComponent({
  async setup() {
    await new Promise(() => {});
    return () => null;
  },
});

/** Shows `page` in a <Suspense> that never resolves, until `leave()`. */
function pending(page: () => ReturnType<typeof h>) {
  const left = ref(false);
  const Page = defineComponent({ setup: () => () => h("div", [page(), h(Never)]) });
  const Other = defineComponent({ setup: () => () => h("b", "other") });
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(Suspense, null, { default: () => h(left.value ? Other : Page), fallback: () => h("i") }),
    }),
  );
  return {
    wrapper,
    leave: async () => {
      left.value = true;
      await flushPromises();
      expect(wrapper.html()).toContain("other");
    },
  };
}

it.each([
  ["reference picker", RefFillForm],
  ["dropdown", SelectFillForm],
])("a %s left while pending lets go of its dictionary", async (_name, type) => {
  const meta = vi.fn((_url: string) => new Promise(() => {}));
  const asked = () => meta.mock.calls.filter(([url]) => url === "/cities").length;
  setMetaCacheMaxEntries(1);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  setDefaultClientFactory(
    (url) => ({ meta: () => meta(url), query: async () => [], invalidateMeta() {} }) as never,
  );
  const def = createFormDef(type);
  const city = def.fields.find((f) => f.path === "city") as FormFieldDef;
  city.valueHelpInfo = { url: "/cities", targetField: "code" };
  const formData = reactive({ value: {} });
  const types = createDefaultTypes();

  const { leave, wrapper } = pending(() => h(AsForm as never, { def, formData, types }));
  await flushPromises();
  expect(asked()).toBe(1);
  const entry = getMetaEntry("/cities");
  await leave();
  getMetaEntry("/a");
  getMetaEntry("/b");
  expect(getMetaEntry("/cities")).not.toBe(entry);
  const before = asked();
  setUiLocale("de");
  await flushPromises();
  expect(asked()).toBe(before);
  wrapper.unmount();
});

it("a field left while pending is no field of the form around it", async () => {
  const Refused = defineComponent({
    setup() {
      useAsField({ path: () => "x", getValue: () => "", setValue: () => {}, rules: [() => "no"] });
      return () => null;
    },
  });
  const left = ref(false);
  const { wrapper } = mountForm(SingularLabelArray, {
    initialValue: { items: [] },
    slot: () =>
      h(Suspense, null, {
        default: () => (left.value ? h("b") : h("div", [h(Refused), h(Never)])),
        fallback: () => h("i"),
      }),
  });
  await flushPromises();
  await wrapper.find("form").trigger("submit");
  expect(wrapper.emitted("submit")).toBeUndefined();
  left.value = true;
  await flushPromises();
  await wrapper.find("form").trigger("submit");
  expect(wrapper.emitted("submit")).toHaveLength(1);
});
