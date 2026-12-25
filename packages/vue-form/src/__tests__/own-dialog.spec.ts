import { createFormDef, resetMetaCache, type ClientFactory } from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { AsForm, createDefaultTypes, focusFirstField, rememberFocus } from "../index";
import { PickersFirstForm, RefHiddenFirstForm } from "./fixtures/ref-forms.as";
import { fieldOf } from "./helpers";

enableAutoUnmount(afterEach);

const Sheet = defineComponent({
  setup(_, { slots }) {
    const sheet = ref<HTMLElement>();
    let giveBack: (() => void) | undefined;
    onMounted(() => {
      giveBack = rememberFocus();
      sheet.value!.focus();
      focusFirstField(sheet.value);
    });
    onBeforeUnmount(() => giveBack?.());
    return () => h("div", { ref: sheet, role: "dialog", tabindex: -1 }, slots.default?.());
  },
});

it("a dialog of the app has the focus in its first field, and gives it back", async () => {
  const def = createFormDef(RefHiddenFirstForm);
  const formData = reactive({ value: {} });
  const types = createDefaultTypes();
  const isOpen = ref(false);
  const wrapper = mount(
    () => [
      h("button", "Edit"),
      isOpen.value ? h(Sheet, () => h(AsForm, { def, formData, types })) : undefined,
    ],
    { attachTo: document.body },
  );
  const opener = wrapper.get("button").element;
  opener.focus();
  isOpen.value = true;
  await nextTick();
  expect(document.activeElement).toBe(wrapper.get("input[name=weight]").element);
  isOpen.value = false;
  await nextTick();
  expect(document.activeElement).toBe(opener);
});

// WHY: the focus went into the first picker of a stored record, which then shows its code alone.
describe("the focus in a dialog that loads its record", () => {
  afterEach(() => resetMetaCache());
  const text = { kind: "", designType: "string", tags: [] };
  const props = { code: { metadata: { "meta.id": true }, type: text } };
  const meta = {
    searchable: false,
    primaryKeys: ["code"],
    fields: { code: {} },
    type: { $v: 2, metadata: {}, type: { kind: "object", tags: [], propsPatterns: [], props } },
  };
  const clientFactory = (() => ({
    meta: async () => meta,
    query: async () => [{ code: "BER" }, { code: "BON" }],
  })) as unknown as ClientFactory;

  it.each<[string, Record<string, unknown>, string]>([
    ["past pickers that hold a value", { shop: "BER", country: "BON" }, "Title"],
    ["in an empty picker behind one", { shop: "BER" }, "Country"],
    ["in an empty picker that comes first", { country: "BON" }, "Shop"],
  ])("%s", async (_, value, focused) => {
    const def = createFormDef(PickersFirstForm);
    for (const path of ["shop", "country"]) {
      def.fields.find((f) => f.path === path)!.valueHelpInfo = { url: path, targetField: "code" };
    }
    const formData = reactive({ value });
    const types = createDefaultTypes();
    const isLoaded = ref(false);
    const wrapper = mount(
      () =>
        h("div", { role: "dialog", tabindex: -1 }, [
          isLoaded.value ? h(AsForm, { def, formData, types, clientFactory }) : undefined,
        ]),
      { attachTo: document.body },
    );
    const dialog = wrapper.get<HTMLElement>("[role=dialog]").element;
    dialog.focus();
    focusFirstField(dialog);
    isLoaded.value = true;
    await nextTick();
    focusFirstField(dialog);
    await flushPromises();
    await flushPromises();
    expect(document.activeElement).toBe(fieldOf(wrapper, focused).find("input").element);
    expect(document.querySelector(".as-ref-content")).toBeNull();
  });
});
