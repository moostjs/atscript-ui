import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineAsyncComponent, defineComponent, h, KeepAlive, markRaw, reactive, ref } from "vue";
import AsField from "../components/as-field.vue";
import AsForm from "../components/as-form.vue";
import { createAsFormDef } from "@atscript/ui-core/form";
import { createDefaultTypes } from "../composables/create-default-types";
import { PhonesArrayForm } from "./fixtures/array-forms.as";
import { mountForm } from "./helpers";

// The core reports a field that starts before its form. In Vue a form starts in its own setup, so
// it is always first: none of these may report.
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(error).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const items = () => [{ label: "home", number: "1" }];

it("rows added later, reset, revert and a new form", async () => {
  const { wrapper, formData } = mountForm(PhonesArrayForm, {
    initialValue: { items: items() },
    trackChanges: true,
  });
  formData.value.items.push({ label: "work", number: "2" });
  await flushPromises();
  const vm = wrapper.vm as unknown as Record<"reset" | "revert", () => Promise<void>>;
  await vm.revert();
  await vm.reset();
  await wrapper.setProps({ def: createAsFormDef(PhonesArrayForm).def } as never);
  await flushPromises();
  expect(wrapper.find("form").exists()).toBe(true);
});

it("a form inside a field of another one", async () => {
  const { def, formData } = createAsFormDef(PhonesArrayForm);
  const types = createDefaultTypes();
  const Inner = markRaw(
    defineComponent({ setup: () => () => h(AsForm as never, { def, formData, types }) }),
  );
  const { wrapper } = mountForm(PhonesArrayForm, { types: { ...types, array: Inner } });
  await flushPromises();
  expect(wrapper.findAll("form")).toHaveLength(2);
});

it("a field loaded lazily, and a form hidden and shown again", async () => {
  const { def } = createAsFormDef(PhonesArrayForm);
  const Lazy = defineAsyncComponent(async () => AsField as never);
  const shown = ref(true);
  const Page = defineComponent({
    setup() {
      const formData = reactive({ value: { items: items() } });
      const types = createDefaultTypes();
      return () =>
        h(
          AsForm as never,
          { def, formData, types, trackChanges: true },
          { "form.after": () => h(Lazy, { field: def.fields[0] }) },
        );
    },
  });
  const wrapper = mount(
    defineComponent({ setup: () => () => h(KeepAlive, null, () => shown.value && h(Page)) }),
  );
  await flushPromises();
  expect(wrapper.findAll('input[name="label"]')).toHaveLength(2);
  shown.value = false;
  await flushPromises();
  shown.value = true;
  await flushPromises();
  expect(wrapper.findAll('input[name="label"]')).toHaveLength(2);
});
