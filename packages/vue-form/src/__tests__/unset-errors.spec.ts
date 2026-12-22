import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { enableAutoUnmount, type DOMWrapper, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, markRaw, nextTick, type Component } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import AsCollapsible from "../components/as-collapsible.vue";
import AsFieldShell from "../components/defaults/as-field-shell.vue";
import type { AsFormExposed, TAsComponentProps } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsField } from "../composables/use-as-field";
import { fieldOf, mountForm } from "./helpers";
import { LockedUnsetForm, UnsetErrorsForm, UnsetSectionForm } from "./fixtures/unset-errors.as";

enableAutoUnmount(afterEach);

/** The fields the shell renders ("Not set"), and the sections ("Add …"). */
const FIELDS = ["note", "memo", "status", "roles", "owner"];
const SECTIONS = ["phones", "address", "origin", "contact"];
const ALL = [...FIELDS, ...SECTIONS];

const labelOf = (name: string) => name[0]!.toUpperCase() + name.slice(1);

const settle = async () => {
  await nextTick();
  await nextTick();
};

type Exposed = AsFormExposed & { dismissError: (path: string) => void };

async function mountUnset(
  opts: Parameters<typeof mountForm>[1] = {},
  type: TAtscriptAnnotatedType = UnsetErrorsForm,
) {
  let slotProps!: Exposed;
  const { wrapper, formData } = mountForm(type, {
    optionalMode: "technical",
    initialValue: {},
    slot: (props) => {
      slotProps = props;
      return [];
    },
    attachTo: document.body,
    ...opts,
  });
  await settle();
  return { wrapper, formData, form: () => slotProps };
}

/** The unset field's own root: the shell's, or the box around the "Add …" button. */
function unsetOf(wrapper: VueWrapper, name: string): DOMWrapper<Element> {
  if (FIELDS.includes(name)) return fieldOf(wrapper, labelOf(name));
  const box = wrapper
    .findAll(".as-object-empty")
    .find((b) => b.find(".as-object-empty-add").text() === `Add ${labelOf(name)}`);
  if (!box) throw new Error(`no unset section ${name}`);
  return box;
}

const PLACEHOLDER = ".as-no-data, .as-no-data-textarea, .as-object-empty-add";
const alertsOf = (root: Pick<VueWrapper, "findAll">) =>
  root.findAll("[role=alert]").map((e) => e.text());

/** Every id an `aria-describedby` of the form names, with the text of its node. */
function described(wrapper: VueWrapper) {
  return wrapper.findAll("[aria-describedby]").flatMap((el) =>
    el
      .attributes("aria-describedby")!
      .split(" ")
      .map((id) => [id, document.querySelectorAll(`[id="${id}"]`).length]),
  );
}

function expectErrorAtPlaceholder(wrapper: VueWrapper, name: string, message: string) {
  const root = unsetOf(wrapper, name);
  expect(alertsOf(root)).toEqual([message]);
  const placeholder = root.find(PLACEHOLDER);
  const ids = placeholder.attributes("aria-describedby")!.split(" ");
  expect(ids).toContain(root.find("[role=alert]").attributes("id"));
  for (const [, nodes] of described(wrapper)) expect(nodes).toBe(1);
}

// WHY: only the placeholder rendered, so a refused submit showed nothing and looked dead.
/** The default controls, each with a rule of its own: the field is needed. */
function neededTypes() {
  const needed = (control: Component) =>
    markRaw(
      defineComponent({
        inheritAttrs: false,
        setup(_, { attrs }) {
          const props = attrs as unknown as TAsComponentProps;
          useAsField({
            getValue: () => props.model.value,
            setValue: () => {},
            rules: [(v) => !!v || `${props.path} is needed`],
            path: () => props.path,
          });
          return () => h(control, props as never);
        },
      }),
    );
  return Object.fromEntries(
    Object.entries(createDefaultTypes()).map(([type, control]) => [type, needed(control)]),
  );
}

describe("an unset optional field shows its error with its placeholder", () => {
  it.each(ALL)("%s: a rule that fails on submit", async (name) => {
    const { wrapper, form } = await mountUnset({ types: neededTypes() });
    expect(alertsOf(wrapper)).toEqual([]);
    expect(form().submit().ok).toBe(false);
    await settle();
    expectErrorAtPlaceholder(wrapper, name, `${name} is needed`);
    expect(alertsOf(wrapper)).toHaveLength(ALL.length);
  });

  it.each(ALL)("%s: an error of the server, gone once dismissed", async (name) => {
    const { wrapper, form } = await mountUnset({
      initialValue: {},
      errors: { [name]: "From the server" },
    });
    expectErrorAtPlaceholder(wrapper, name, "From the server");
    expect(alertsOf(wrapper)).toHaveLength(1);
    form().dismissError(name);
    await settle();
    expect(alertsOf(wrapper)).toEqual([]);
    expect(unsetOf(wrapper, name).find(PLACEHOLDER).attributes("aria-describedby")).toBeUndefined();
  });

  it("locked fields: the inert placeholder names the error too", async () => {
    const names = ["note", "memo", "phones", "address", "contact"];
    const { wrapper } = await mountUnset(
      {
        initialValue: {},
        errors: Object.fromEntries(names.map((name) => [name, `${name} is wrong`])),
      },
      LockedUnsetForm,
    );
    for (const name of names) expectErrorAtPlaceholder(wrapper, name, `${name} is wrong`);
    expect(wrapper.findAll("[data-disabled], button:disabled")).toHaveLength(names.length);
  });
});

describe("the error goes once the field has a value that passes", () => {
  it("a field: the click keeps the one message, typing removes it", async () => {
    const { wrapper, form, formData } = await mountUnset({ initialValue: { note: null } });
    form().submit();
    await settle();
    const field = fieldOf(wrapper, "Note");
    const row = field.find(".as-field-footer-row").element;
    await field.find(".as-no-data").trigger("click");
    await settle();
    // `""` does not pass either: the same message, in the same place
    expect(formData.value.note).toBe("");
    expect(field.find(".as-no-data").exists()).toBe(false);
    expect(alertsOf(field)).toEqual(["note is needed"]);
    expect(field.find(".as-field-footer-row").element).toBe(row);
    const input = field.find("input");
    expect(document.activeElement).toBe(input.element);
    expect(input.attributes("aria-describedby")).toBe(field.find("[role=alert]").attributes("id"));

    await input.setValue("done");
    await settle();
    expect(alertsOf(field)).toEqual([]);
  });

  it.each(["phones", "address", "origin"])("%s: added, it shows no error", async (name) => {
    const { wrapper, form } = await mountUnset({ types: neededTypes() });
    form().submit();
    await settle();
    await unsetOf(wrapper, name).find(PLACEHOLDER).trigger("click");
    await settle();
    expect(alertsOf(wrapper)).not.toContain(`${name} is needed`);
    expect(alertsOf(wrapper)).toHaveLength(ALL.length - 1);
  });

  it("a union: its variants list keeps the error, a picked one removes it", async () => {
    const { wrapper } = await mountUnset({
      initialValue: {},
      errors: { contact: "From the server" },
    });
    const box = unsetOf(wrapper, "contact");
    await box.find(PLACEHOLDER).trigger("click");
    expect(alertsOf(wrapper)).toEqual(["From the server"]);
    await box.find(".as-dropdown-item").trigger("click");
    await settle();
    expect(alertsOf(wrapper)).toEqual([]);
  });
});

describe("what else the placeholder shows", () => {
  it("no error: only the placeholder, as before", async () => {
    const { wrapper } = await mountUnset();
    const html = wrapper.html().replace(/<!--[\s\S]*?-->/g, "");
    expect(html.replace(/^\s*\n/gm, "")).toMatchSnapshot();
  });

  it("a field just unset is announced as modified, like any dirty field", async () => {
    const { wrapper } = await mountUnset({
      initialValue: { note: "n" },
      trackChanges: true,
    });
    const field = fieldOf(wrapper, "Note");
    await field.find(".as-field-remove-btn").trigger("click");
    await settle();
    const status = field.find(".as-field-status");
    expect(status.text()).toBe("Modified");
    expect(field.find(".as-no-data").attributes("aria-describedby")).toBe(status.attributes("id"));
    // the hint is the input's, which is not there
    expect(field.text()).not.toContain("Keep it short");
    for (const [, nodes] of described(wrapper)) expect(nodes).toBe(1);
  });

  it("a custom `status` slot gets the error", async () => {
    const Custom = defineComponent({
      inheritAttrs: false,
      setup: (_, { attrs }) => {
        const props = attrs as unknown as TAsComponentProps;
        return () =>
          h(AsFieldShell, props as never, {
            default: () => h("input"),
            status: ({ error }: { error?: string }) =>
              error && h("b", { id: props.errorId, class: "mine" }, error),
          });
      },
    });
    const { wrapper } = await mountUnset({
      initialValue: {},
      errors: { note: "From the server" },
      types: { ...createDefaultTypes(), text: Custom },
    });
    const field = fieldOf(wrapper, "Note");
    expect(field.find(".as-no-data").exists()).toBe(true);
    expect(field.find("input").exists()).toBe(false);
    expect(field.find("b.mine").text()).toBe("From the server");
    expect(field.findAll(".as-error-slot")).toHaveLength(0);
    expect(described(wrapper)).toEqual([[field.find("b.mine").attributes("id"), 1]]);
  });

  it("a section with its own `empty` slot shows the error below it", async () => {
    const Sessions = defineComponent({
      inheritAttrs: false,
      setup: (_, { attrs }) => {
        const props = attrs as unknown as TAsComponentProps;
        return () =>
          h(
            AsCollapsible,
            {
              level: 1,
              path: props.path,
              error: props.error,
              optional: true,
              optionalEnabled: props.model.value != null,
            },
            { empty: () => h("button", { class: "mine" }, "Start"), body: () => "body" },
          );
      },
    });
    const { wrapper } = await mountUnset(
      { initialValue: {}, components: { sessions: Sessions } },
      UnsetSectionForm,
    );
    expect(wrapper.find("button.mine").exists()).toBe(true);
    expect(wrapper.find(".as-object-empty").exists()).toBe(false);
    expect(alertsOf(wrapper)).toEqual([]);
    const button = wrapper.find("button.mine").element;
    await wrapper.setProps({ errors: { sessions: "From the server" } } as never);
    await settle();
    expect(alertsOf(wrapper)).toEqual(["From the server"]);
    expect(wrapper.find("button.mine").element).toBe(button);
  });
});
