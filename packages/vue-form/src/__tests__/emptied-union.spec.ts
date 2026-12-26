import { fieldOf, type FormFieldDef } from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, type Component } from "vue";
import {
  AsField,
  AsFieldScope,
  AsForm,
  createAsFormDef,
  createDefaultTypes,
  useAsField,
  useAsForm,
  useAsUnion,
  type TAsComponentProps,
} from "../index";
import { EmptiedChoice } from "./fixtures/own-markup.as";
import OwnText from "./own-markup/OwnText.vue";
import OwnValue from "./own-markup/OwnValue.vue";

enableAutoUnmount(afterEach);

const inputOf = (field: FormFieldDef) => (field.type === "number" ? OwnValue : OwnText);

/** The union with markup of the app, its input by the composables. */
const Choice = defineComponent({
  props: ["field"],
  setup(props) {
    const { position } = useAsField(() => props.field);
    const union = useAsUnion(() => props.field, { position });
    const { innerField, optionalEnabled } = union;
    return () =>
      optionalEnabled.value && innerField.value
        ? h(AsFieldScope, { position }, () =>
            h(inputOf(innerField.value!), { field: innerField.value! }),
          )
        : h(
            "button",
            { class: "add", type: "button", onClick: () => union.changeVariant(1) },
            "Add",
          );
  },
});

/** The same in the `types` map, with our `<AsField>` for the input. */
const OwnUnion = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    const union = useAsUnion(attrs as unknown as TAsComponentProps);
    const { innerField, optionalEnabled } = union;
    return () =>
      optionalEnabled.value && innerField.value
        ? h(AsField, { field: innerField.value })
        : h(
            "button",
            { class: "add", type: "button", onClick: () => union.changeVariant(1) },
            "Add",
          );
  },
});

/** An input of the app in the `types` map, with nothing around it. */
const Plain = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    const props = attrs as unknown as TAsComponentProps;
    const write = (event: Event) => {
      const typed = (event.target as HTMLInputElement).value;
      const value = props.type === "number" ? Number(typed) : typed;
      props.model.value = typed ? value : props.emptiedValue;
    };
    return () =>
      h("input", { value: props.model.value ?? "", onInput: write, onBlur: props.onBlur });
  },
});

const forms: Record<string, (made: ReturnType<typeof make>) => Component> = {
  "with composables alone": ({ def, formData }) =>
    defineComponent({
      setup() {
        useAsForm({ def: () => def, formData: () => formData });
        return () => [
          h(Choice, { field: fieldOf(def, "choice") }),
          h(OwnText, { field: fieldOf(def, "note") }),
        ];
      },
    }),
  "with a union of the app and our inputs": ({ def, formData }) =>
    defineComponent({
      setup: () => () =>
        h(AsForm as Component, {
          def,
          formData,
          types: { ...createDefaultTypes(), union: OwnUnion },
        }),
    }),
  "with our union and inputs of the app without our shell": ({ def, formData }) =>
    defineComponent({
      setup: () => () =>
        h(AsForm as Component, {
          def,
          formData,
          types: { ...createDefaultTypes(), text: Plain, number: Plain },
        }),
    }),
  "with our components": ({ def, formData }) =>
    defineComponent({
      setup: () => () => h(AsForm as Component, { def, formData, types: createDefaultTypes() }),
    }),
};

function make(choice?: string | number) {
  const made = createAsFormDef(EmptiedChoice);
  made.formData.value.choice = choice;
  return made;
}

describe.each(Object.keys(forms))("an optional `string | number`, %s", (name) => {
  // WHY: emptied, the union is unset, and its input was gone while the user was typing in it.
  it.each([
    ["a text", "abc", "de", "de"],
    ["a number", 12, "3", 3],
  ])(
    "%s that is emptied keeps its input until the user leaves it",
    async (_, start, typed, stored) => {
      const made = make(start);
      const wrapper = mount(forms[name]!(made), { attachTo: document.body });
      const input = wrapper.find("input");
      input.element.focus();
      await input.setValue("");
      await flushPromises();
      expect(made.formData.value.choice).toBeUndefined();
      expect(wrapper.find("input").element).toBe(input.element);
      expect(document.activeElement).toBe(input.element);
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);

      await input.setValue(typed);
      expect(made.formData.value.choice).toBe(stored);
      await input.setValue("");
      (wrapper.findAll("input").at(-1)!.element as HTMLInputElement).focus();
      await flushPromises();
      expect(input.element.isConnected).toBe(false);
      expect(wrapper.text()).toContain("Add");
    },
  );
});

// WHY: a number starts empty, and the union was then set for good, with nothing in it.
it.each(Object.keys(forms).slice(0, 2))(
  "a number switched to and left empty is not there any more, %s",
  async (name) => {
    const made = make();
    const root = mount(forms[name]!(made), { attachTo: document.body });
    await root.find("button.add").trigger("click");
    await flushPromises();
    const input = root.find("input");
    input.element.focus();
    input.element.blur();
    await flushPromises();
    expect(input.element.isConnected).toBe(false);
    expect(root.find("button.add").exists()).toBe(true);
  },
);

// WHY: the same for a field with "Not set" in markup of the app: the input was gone with its last letter.
it('an optional field with a "Not set" of the app keeps its input while the user is in it', async () => {
  const { def, formData } = createAsFormDef(EmptiedChoice);
  formData.value.note = "abc";
  const Note = defineComponent({
    setup() {
      const { model, emptiedValue, switchedOn, onBlur } = useAsField(fieldOf(def, "note"));
      const write = (event: Event) => {
        model.value = (event.target as HTMLInputElement).value || (emptiedValue.value as string);
      };
      const clear = () => (model.value = emptiedValue.value as string);
      return () => [
        model.value != null || switchedOn.value
          ? h("input", { value: model.value ?? "", onInput: write, onBlur })
          : h("i", "Not set"),
        h("button", { type: "button", onClick: clear }, "×"),
      ];
    },
  });
  const Page = defineComponent({
    setup() {
      useAsForm({ def: () => def, formData: () => formData });
      return () => h(Note);
    },
  });
  const wrapper = mount(Page, { attachTo: document.body });
  const input = wrapper.find("input");
  input.element.focus();
  await input.setValue("");
  expect(formData.value.note).toBeUndefined();
  expect(wrapper.find("input").element).toBe(input.element);
  await input.setValue("x");
  expect(formData.value.note).toBe("x");
  await input.setValue("");
  input.element.blur();
  await flushPromises();
  expect(wrapper.text()).toContain("Not set");

  // A button that empties it has no input to keep.
  formData.value.note = "abc";
  await flushPromises();
  wrapper.find("button").element.focus();
  await wrapper.find("button").trigger("click");
  expect(wrapper.text()).toContain("Not set");
});
