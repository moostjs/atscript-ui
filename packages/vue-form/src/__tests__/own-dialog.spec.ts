import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { afterEach, expect, it } from "vitest";
import { AsForm, createDefaultTypes, focusFirstField, rememberFocus } from "../index";
import { RefHiddenFirstForm } from "./fixtures/ref-forms.as";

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
