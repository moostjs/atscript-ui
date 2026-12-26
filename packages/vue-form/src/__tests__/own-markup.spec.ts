import {
  createFormDef,
  fieldOf,
  isObjectField,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setValueHelpCacheTtl,
  type FormDef,
  type FormFieldDef,
  type FormObjectFieldDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSSRApp,
  defineComponent,
  Fragment,
  h,
  isRef,
  nextTick,
  reactive,
  ref,
  shallowRef,
  type Component,
  type Ref,
  type VNode,
} from "vue";
import { renderToString } from "vue/server-renderer";
import {
  AsField,
  AsFieldScope,
  createAsFormDef,
  createDefaultTypes,
  useAsArray,
  useAsData,
  useAsField,
  useAsFieldScope,
  useAsForm,
  useAsLevel,
  useAsOptionalField,
  useAsPath,
  useAsTuple,
  useAsUnion,
  useAsValueHelp,
  useAsVisibleFields,
  type AsFieldPosition,
  type UseAsFormFieldReturn,
  type UseAsFormReturn,
} from "../index";
import { PlaceForm, SettingsForm, WholeOrder } from "./fixtures/own-markup.as";
import { recorder } from "./helpers";
import OwnForm from "./own-markup/OwnForm.vue";
import OwnText from "./own-markup/OwnText.vue";

installDynamicResolver();
afterEach(() => {
  vi.restoreAllMocks();
  resetMetaCache();
  resetDefaultClientFactory();
  setValueHelpCacheTtl(5000);
  document.body.innerHTML = "";
});
// Before the caches are reset: the last hook registered runs first.
enableAutoUnmount(afterEach);

const complaints = () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  return () => error.mock.calls.map((call) => String(call[0])).join("\n");
};

/** A form of nothing but what `render` draws. */
function mountForm(
  def: FormDef,
  formData: { value: any },
  render: () => VNode | VNode[] | undefined,
  options: Partial<Parameters<typeof useAsForm>[0]> = {},
) {
  let form!: UseAsFormReturn;
  const Root = defineComponent({
    setup() {
      form = useAsForm({ def: () => def, formData: () => formData, ...options }) as UseAsFormReturn;
      return () => h("form", render());
    },
  });
  const wrapper = mount(Root, { attachTo: document.body });
  return { wrapper, form };
}

/** Runs `setup` as a component, and draws what it returns. */
const at = (setup: () => (() => VNode | VNode[] | undefined) | void): VNode =>
  h(defineComponent({ setup: () => setup() ?? (() => undefined) }));

const textIn = (wrapper: { find: (selector: string) => any }, path: string) =>
  wrapper.find(`[data-path="${path}"] input`);
const inner = (field: FormFieldDef, path: string) =>
  (field as FormObjectFieldDef).objectDef.fields.find((one) => one.path === path)!;

/** The ids of two inputs of one field differ in the number of their component. */
const withoutNumber = (id: unknown) => String(id).replace(/v-\d+/g, "v");

describe("useAsField of a field", () => {
  it("has what `<AsField>` gives a component, each value as a ref", async () => {
    const { def, formData } = createAsFormDef(WholeOrder);
    const given: Record<string, Record<string, unknown>> = {};
    const record = recorder(given);
    const types = Object.fromEntries(Object.keys(createDefaultTypes()).map((t) => [t, record]));
    const own: Record<string, UseAsFormFieldReturn> = {};
    mountForm(
      def,
      formData,
      () =>
        def.fields.flatMap((field) => [
          h(AsField, { field }),
          at(() => {
            own[field.name] = useAsField(field);
          }),
        ]),
      { types: () => types, trackChanges: () => true },
    );
    formData.value.pieces = 12;
    formData.value.gift = true;
    await nextTick();

    const apart = new Set(["model", "onBlur", "displayText", "onAction", "is-dirty"]);
    for (const rowProp of ["onRemove", "canRemove", "removeLabel", "arrayIndex"]) {
      apart.add(rowProp);
    }
    for (const field of def.fields) {
      const { attrs, position, ...mine } = own[field.name]!;
      const props = given[field.name]!;
      expect(Object.values(mine).filter((one) => !isRef(one))).toHaveLength(3);
      for (const [name, value] of Object.entries(props)) {
        if (apart.has(name)) continue;
        const ours = (mine as Record<string, unknown>)[name];
        const now = isRef(ours) ? ours.value : attrs.value[name];
        if (/Id$|^ariaDescribedBy$/.test(name)) {
          expect([name, withoutNumber(now)]).toEqual([name, withoutNumber(value)]);
        } else if (name === "style") {
          expect(now ?? {}).toEqual(value);
        } else if (name === "onToggleOptional") {
          expect(typeof now).toBe(typeof value);
        } else {
          expect([field.name, name, now]).toEqual([field.name, name, value]);
        }
      }
      expect(mine.isDirty.value).toBe(props["is-dirty"]);
      expect(position).toBeDefined();
      expect((mine.model as Ref).value).toEqual((props.model as Ref).value);
    }
    expect(own.product!.attrs.value).toEqual({ inputmode: "search" });
    expect(own.pieces!.hint.value).toBe("That is a lot");
    expect(own.shipTo!.level.value).toBe(0);
  });

  it("writes with `model`, and follows its texts and its rules", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const { wrapper } = mountForm(def, formData, () => [
      h(OwnText, { field: fieldOf(def, "first") }),
    ]);
    const input = textIn(wrapper, "first");
    await input.setValue("A");
    expect(formData.value.first).toBe("A");
    expect(wrapper.text()).not.toContain("missing");
    await input.setValue("");
    await input.trigger("blur");
    expect(wrapper.find('[role="alert"]').text()).toBe("First is missing");
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(document.getElementById(input.attributes("aria-describedby")!)!.textContent).toBe(
      "First is missing",
    );
    await input.setValue("B");
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    formData.value.first = "from the app";
    await nextTick();
    expect(input.element.value).toBe("from the app");
  });

  it("shows an error of the server until the edit, above the app's own", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    formData.value.first = "a";
    const errors = shallowRef<Record<string, string>>({});
    const own = ref<string>();
    let error!: Ref<string | undefined>;
    let model!: Ref<string>;
    mountForm(
      def,
      formData,
      () => [
        at(() => {
          ({ error, model } = useAsField(fieldOf(def, "first"), { error: own }));
        }),
      ],
      { errors: () => errors.value },
    );
    own.value = "Mine";
    expect(error.value).toBe("Mine");
    errors.value = { first: "Taken" };
    await nextTick();
    expect(error.value).toBe("Taken");
    model.value = "b";
    await nextTick();
    expect(error.value).toBe("Mine");
  });

  it("renders alone", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const rendered: string[] = [];
    const Field = defineComponent({
      props: ["field"],
      setup(props) {
        const { model, label, error } = useAsField(() => props.field);
        return () => {
          rendered.push(label.value);
          return h("input", { value: model.value, title: error.value });
        };
      },
    });
    mountForm(def, formData, () => def.fields.slice(0, 2).map((field) => h(Field, { field })));
    rendered.length = 0;
    formData.value.first = "a";
    await nextTick();
    expect(rendered).toEqual(["First"]);
  });

  it("can stand in `reactive()`, position and all", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const Other = defineComponent({
      setup() {
        const other = reactive(useAsField(fieldOf(def, "other")));
        const text = inner(fieldOf(def, "other"), "text");
        return () => [
          h("b", other.title),
          h(AsFieldScope, { position: other.position }, () => h(OwnText, { field: text })),
        ];
      },
    });
    const { wrapper } = mountForm(def, formData, () => [h(Other)]);
    expect(wrapper.find("b").text()).toBe("Other");
    await textIn(wrapper, "other.text").setValue("x");
    expect(formData.value.other).toEqual({ text: "x" });
  });

  it("runs an action of the form", () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const action = vi.fn();
    const Help = defineComponent({
      setup() {
        const { formAction, onAction } = useAsField(def.fields.find((f) => f.name === "help")!);
        const run = () => onAction(formAction.value!.id);
        return () => h("button", { onClick: run }, formAction.value!.label);
      },
    });
    const { wrapper } = mountForm(def, formData, () => [h(Help)], { emits: { action } });
    expect(wrapper.find("button").text()).toBe("Ask us");
    void wrapper.find("button").trigger("click");
    expect(action).toHaveBeenCalledWith("help", expect.anything());
  });

  it("says so when there is no field, and outside of a form", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { def, formData } = createAsFormDef(SettingsForm);
    const third = def.fields.find((field) => field.name === "third")!;
    const run = () => mountForm(def, formData, () => [at(() => void useAsField(third))]);
    expect(run).toThrow('useAsField got no field. `fieldOf(def, "name")` finds one');
    const alone = defineComponent({ setup: () => (useAsField(def.fields[0]!), () => null) });
    expect(() => mount(alone)).toThrow("useAsField must be used inside an AsForm component");
  });
});

describe("a component that gets another field", () => {
  it("starts anew for it: its texts, its rules, and no error of the one before", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    formData.value.second = "b";
    const name = ref<"first" | "second">("first");
    const { wrapper, form } = mountForm(def, formData, () => [
      h(OwnText, { field: fieldOf(def, name.value) }),
    ]);
    const input = wrapper.find("input");
    await input.setValue("a");
    await input.setValue("");
    await input.trigger("blur");
    expect(wrapper.find("em").text()).toBe("First is missing");
    name.value = "second";
    await nextTick();
    expect(wrapper.find("label").text()).toContain("Second");
    expect(wrapper.find("small").text()).toBe("The second one");
    expect(input.element.value).toBe("b");
    expect(wrapper.find("em").exists()).toBe(false);
    formData.value.second = "";
    form.onSubmit();
    await nextTick();
    expect(wrapper.find("em").text()).toBe("Second is missing");
    // The first one is no field of the page any more: the form says its error.
    expect(form.hiddenErrors.value.map((error) => error.path)).toEqual(["first"]);
  });

  it("keeps the state of a field that was read again as another input", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const first = fieldOf(def, "first");
    const again = { ...first, valueHelpInfo: { url: "/new", targetField: "id" } };
    const field = shallowRef<FormFieldDef>(first);
    const { wrapper } = mountForm(def, formData, () => [h(OwnText, { field: field.value })]);
    await wrapper.find("input").setValue("a");
    await wrapper.find("input").setValue("");
    expect(wrapper.find("em").text()).toBe("First is missing");
    field.value = again;
    await nextTick();
    expect(wrapper.find("em").text()).toBe("First is missing");
  });

  it("says so for one that holds others: what is inside stays where it was", async () => {
    const said = complaints();
    const { def, formData } = createAsFormDef(SettingsForm);
    const field = shallowRef<FormFieldDef>(fieldOf(def, "extra"));
    const Holder = defineComponent({
      props: ["field"],
      setup: (props) => (useAsField(() => props.field), () => undefined),
    });
    mountForm(def, formData, () => [h(Holder, { field: field.value })]);
    field.value = fieldOf(def, "other");
    await nextTick();
    expect(said()).toContain('got the field "other" in place of "extra"');
    expect(said()).toContain("Give the component a `:key`");
  });
});

describe("the place of the fields inside", () => {
  const wrong: Record<string, (def: FormDef) => unknown> = {
    serials: (def) => useAsArray(def.fields.find((f) => f.path === "serials")!),
    size: (def) => useAsTuple(def.fields.find((f) => f.path === "size")!),
  };
  it.each(Object.keys(wrong))("is said to be wrong when %s is asked without it", (name) => {
    const said = complaints();
    const { def, formData } = createAsFormDef(WholeOrder);
    mountForm(def, formData, () => [at(() => void wrong[name]!(def))]);
    expect(said()).toContain(`needs the position of the field "${name}", and is at ""`);
  });

  it("is said to be wrong in a nested object too, and not where it fits", () => {
    const said = complaints();
    const { def, formData } = createAsFormDef(WholeOrder);
    formData.value.contacts = [{ name: "a", phones: ["1"] }] as never;
    const contacts = fieldOf(def, "contacts");
    let paths: string[] = [];
    const phonesIn = (position?: AsFieldPosition) =>
      at(() => {
        const row = (contacts as unknown as { itemField: FormFieldDef }).itemField;
        const phones = inner(row, "phones");
        const own = useAsField(phones);
        const list = useAsArray(phones, { position: position ?? own.position });
        paths = [own.path.value, String(list.arrayValue.value)];
      });
    const Rows = (hand: boolean) =>
      at(() => {
        const { position } = useAsField(contacts);
        const list = useAsArray(contacts, { position });
        const Row = at(() => {
          const row = useAsField(list.getItemField(0));
          return () =>
            h(AsFieldScope, { position: row.position }, () =>
              phonesIn(hand ? undefined : row.position),
            );
        });
        return () => h(AsFieldScope, { position }, () => Row);
      });
    mountForm(def, formData, () => [Rows(true)]);
    expect(paths).toEqual(["contacts.0.phones", "1"]);
    expect(said()).toBe("");
    mountForm(def, formData, () => [Rows(false)]);
    expect(said()).toContain('needs the position of the field "phones", and is at "contacts.0"');
  });

  it("is needed for a union, and each function takes its own kind of field", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { def, formData } = createAsFormDef(WholeOrder);
    const run = (use: () => void) => () => mountForm(def, formData, () => [at(use)]);
    const payment = fieldOf(def, "payment");
    expect(run(() => void useAsUnion(payment, {} as never))).toThrow("needs the `position`");
    expect(run(() => void useAsArray(payment))).toThrow(
      'useAsArray does not take the field "payment" of the type "union"',
    );
  });

  it("is where the functions for fields inside read and write", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const seen: Record<string, unknown> = {};
    const extra = fieldOf(def, "extra");
    const probe = at(() => {
      const { position } = useAsField(extra);
      const data = useAsData({ position });
      const text = inner(extra, "text");
      data.setSibling("text", "t");
      seen.sibling = data.siblingValue("text").value;
      seen.path = useAsFieldScope({ position }).absolutePath(text);
      const optional = useAsOptionalField(text, { position });
      seen.on = optional.enabled.value;
      optional.toggle(false);
      seen.off = optional.enabled.value;
      const fields = isObjectField(extra) ? extra.objectDef.fields : [];
      seen.visible = useAsVisibleFields(fields, { position }).value.map((field) => field.path);
    });
    mountForm(def, formData, () => [probe]);
    expect(seen).toEqual({
      sibling: "t",
      path: "extra.text",
      on: true,
      off: false,
      visible: ["text", "copy"],
    });
  });
});

describe("<AsFieldScope>", () => {
  const Where = defineComponent({
    setup() {
      const { path } = useAsPath();
      const level = useAsLevel();
      return () => `${path.value}@${level.value} `;
    },
  });

  it("draws nothing, and follows another position", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const name = ref<"extra" | "other">("extra");
    const Page = defineComponent({
      setup() {
        const own = {
          extra: useAsField(fieldOf(def, "extra")),
          other: useAsField(fieldOf(def, "other")),
        };
        return () =>
          h(AsFieldScope, { position: own[name.value].position }, () => [h(Where), h("i")]);
      },
    });
    const { wrapper } = mountForm(def, formData, () => [h(Page)]);
    expect(wrapper.html().replace(/\s+/g, " ")).toBe("<form>extra@0 <i></i></form>");
    name.value = "other";
    await nextTick();
    expect(wrapper.text()).toBe("other@0");
  });

  it("takes a path and levels of its own", () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const { wrapper } = mountForm(def, formData, () => [
      h(AsFieldScope, { pathPrefix: "extra", levels: 1 }, () => [
        h(Where),
        h(AsFieldScope, { pathPrefix: "deep" }, () => h(Where)),
      ]),
    ]);
    expect(wrapper.text()).toBe("extra@0 extra.deep@0");
  });

  it("hands on that the object around is read-only, disabled or hidden", async () => {
    const { def, formData } = createAsFormDef(WholeOrder);
    const fixed = fieldOf(def, "fixed");
    let code!: UseAsFormFieldReturn;
    let canAdd!: Ref<boolean>;
    const Page = defineComponent({
      setup() {
        const { position } = useAsField(fixed);
        const parts = inner(fixed, "parts");
        const Inside = at(() => {
          code = useAsField(inner(fixed, "code"));
          ({ canAdd } = useAsArray(parts, { position: useAsField(parts).position }));
        });
        return () => h(AsFieldScope, { position }, () => Inside);
      },
    });
    mountForm(def, formData, () => [h(Page)]);
    expect([code.readonly.value, code.disabled.value, canAdd.value]).toEqual([true, false, false]);
  });

  // WHY: an app may keep the fields of a group on the page while it is off (`v-show`).
  it("keeps what a field computes out of a group that is switched off", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const extra = fieldOf(def, "extra");
    let toggle!: (on: boolean) => void;
    const Page = defineComponent({
      setup() {
        const { position, onToggleOptional } = useAsField(extra);
        toggle = (on) => onToggleOptional.value!(on);
        return () =>
          h(AsFieldScope, { position }, () => h(OwnText, { field: inner(extra, "copy") }));
      },
    });
    mountForm(def, formData, () => [h(Page)]);
    formData.value.first = "a";
    await nextTick();
    expect(formData.value.extra).toBeUndefined();
    toggle(true);
    await nextTick();
    expect(formData.value.extra).toEqual({ copy: "copy of a" });
    toggle(false);
    formData.value.first = "b";
    await nextTick();
    expect(formData.value.extra).toBeUndefined();
  });

  it("goes with our fields: one inside of it, and it inside of a component of the maps", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    const other = fieldOf(def, "other");
    const Mine = defineComponent({
      inheritAttrs: false,
      setup: () => () => h(OwnText, { field: inner(other, "text") }),
    });
    const Page = defineComponent({
      setup() {
        const { position } = useAsField(other);
        return () => [
          h(AsFieldScope, { position }, () => h(AsField, { field: inner(other, "text") })),
          h(AsField, { field: other }),
        ];
      },
    });
    const types = { ...createDefaultTypes(), object: Mine };
    const { wrapper } = mountForm(def, formData, () => [h(Page)], { types: () => types as never });
    await wrapper.find('input[name="text"]').setValue("x");
    expect(formData.value.other).toEqual({ text: "x" });
    expect((textIn(wrapper, "other.text").element as HTMLInputElement).value).toBe("x");
  });
});

describe("the rows of a list", () => {
  it("keep their input, their id and their error when one before them goes", async () => {
    const { def, formData } = createAsFormDef(WholeOrder);
    formData.value.serials = ["a", "b", "c"];
    const wrapper = mount(OwnForm, { props: { def, formData }, attachTo: document.body });
    const third = textIn(wrapper, "serials.2").element as HTMLInputElement;
    await textIn(wrapper, "serials.2").setValue("");
    await textIn(wrapper, "serials.2").trigger("blur");
    const { id } = third;
    await wrapper.findAll('[data-path="serials"] .remove')[0]!.trigger("click");
    await flushPromises();
    const moved = textIn(wrapper, "serials.1");
    expect(moved.element).toBe(third);
    expect(moved.attributes("id")).toBe(id);
    expect(wrapper.find('[data-path="serials.1"] em').text()).toBe("Which number?");
    await moved.setValue("z");
    expect(formData.value.serials).toEqual(["b", "z"]);
    // The app moves them itself.
    formData.value.serials.unshift("0");
    await flushPromises();
    const shown = wrapper.findAll('[data-path^="serials."] input');
    expect(shown.map((input) => (input.element as HTMLInputElement).value)).toEqual([
      "0",
      "b",
      "z",
    ]);
  });
});

describe("a field on the page and off it", () => {
  it("is part of the form while it is there", async () => {
    const { def, formData } = createAsFormDef(SettingsForm);
    formData.value.first = "a";
    const isThere = ref(true);
    const { wrapper, form } = mountForm(def, formData, () => [
      h(OwnText, { field: fieldOf(def, "first") }),
      isThere.value ? h(OwnText, { field: fieldOf(def, "second") }) : h("i"),
    ]);
    expect(form.onSubmit()).toMatchObject({ ok: false });
    await nextTick();
    expect(wrapper.find("em").text()).toBe("Second is missing");
    expect(form.hiddenErrors.value).toEqual([]);
    isThere.value = false;
    await nextTick();
    form.onSubmit();
    await nextTick();
    expect(form.hiddenErrors.value.map((error) => error.message)).toEqual(["Second is missing"]);
    isThere.value = true;
    await nextTick();
    // To the form it is a new field, as one of `<AsField>` is.
    expect(wrapper.find("em").exists()).toBe(false);
    form.onSubmit();
    await nextTick();
    expect(wrapper.find("em").text()).toBe("Second is missing");
    expect(form.hiddenErrors.value).toEqual([]);
  });

  it("the first one with an error gets the focus, when the app looks for `aria-invalid`", async () => {
    const { def, formData } = createAsFormDef(WholeOrder);
    formData.value.product = "Mug";
    const wrapper = mount(OwnForm, { props: { def, formData }, attachTo: document.body });
    await flushPromises();
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.emitted("error")).toHaveLength(1);
    expect(document.activeElement).toBe(textIn(wrapper, "shipTo.city").element);
  });
});

it("a server renders the same ids as the browser, and nothing is made again", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const said = complaints();
  const page = () => {
    const { def, formData } = createAsFormDef(WholeOrder);
    formData.value.serials = ["a"];
    return createSSRApp({ render: () => h(OwnForm as Component, { def, formData }) });
  };
  const html = await renderToString(page());
  expect(html).toContain('value="a"');
  const root = document.body.appendChild(document.createElement("div"));
  root.innerHTML = html;
  const before = [...root.querySelectorAll("input")];
  const ids = before.map((input) => input.id);
  expect(new Set(ids.filter(Boolean)).size).toBe(ids.filter(Boolean).length);
  const app = page();
  app.mount(root);
  await flushPromises();
  expect([...root.querySelectorAll("input")]).toEqual(before);
  expect(before.map((input) => input.id)).toEqual(ids);
  expect(warn).not.toHaveBeenCalled();
  expect(said()).toBe("");
  app.unmount();
});

describe("a picker of a record", () => {
  const str = { kind: "", designType: "string", tags: [] };
  const META = {
    searchable: false,
    primaryKeys: ["code"],
    fields: { code: {}, name: {}, country: {} },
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
          country: { metadata: {}, type: str },
        },
      },
    },
  };
  const ROWS = [
    { code: "BER", name: "Berlin", country: "DE" },
    { code: "LYO", name: "Lyon", country: "FR" },
  ];
  const Picker = defineComponent({
    props: ["field"],
    setup(props) {
      const { model, valueHelp, onBlur, displayText, position } = useAsField(() => props.field);
      const help = useAsValueHelp({ info: valueHelp.value!, model, onBlur, position });
      return () =>
        h(Fragment, [
          h("output", displayText()),
          ...help.results.value.map((row) =>
            h("button", { type: "button", onClick: () => help.selectItem(row) }, String(row.name)),
          ),
        ]);
    },
  });

  async function mountPicker(hidden = false) {
    setValueHelpCacheTtl(-1);
    const query = vi.fn(async ({ filter }: { filter?: { country?: string } }) =>
      ROWS.filter((row) => !filter?.country || row.country === filter.country),
    );
    const client = { meta: () => Promise.resolve(META), query, invalidateMeta: () => {} };
    setDefaultClientFactory(() => client as never);
    const def = createFormDef(PlaceForm);
    const trip = fieldOf(def, "trip");
    const city = {
      ...inner(trip, "city"),
      valueHelpInfo: {
        url: "/cities",
        targetField: "code",
        hostFilter: [{ target: "country", local: "country" }],
        fill: [{ local: "cityName", target: "name" }],
      },
    };
    if (hidden) city.prop = { ...city.prop, metadata: new Map(city.prop.metadata) };
    if (hidden) city.prop.metadata.set("ui.form.hidden" as never, true as never);
    const formData = reactive({ value: { trip: { country: "FR", city: "" } as any } });
    const Trip = defineComponent({
      setup() {
        const { position } = useAsField(trip);
        return () => h(AsFieldScope, { position }, () => h(Picker, { field: city }));
      },
    });
    const { wrapper } = mountForm(def, formData, () => [h(Trip)]);
    await flushPromises();
    return { wrapper, formData, query };
  }

  it("reads and fills the fields next to it, inside an object", async () => {
    const { wrapper, formData } = await mountPicker();
    expect(wrapper.findAll("button").map((button) => button.text())).toEqual(["Lyon"]);
    await wrapper.find("button").trigger("click");
    expect(formData.value).toEqual({ trip: { country: "FR", city: "LYO", cityName: "Lyon" } });
    await flushPromises();
    expect(wrapper.find("output").text()).toContain("Lyon");
  });

  it("asks nothing while its own field is hidden", async () => {
    const { query } = await mountPicker(true);
    expect(query).not.toHaveBeenCalled();
  });
});
