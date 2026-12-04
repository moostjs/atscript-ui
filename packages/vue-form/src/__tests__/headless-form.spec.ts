// What a form built without the stock components gets from the headless layer (since 0.1.208):
// the required marker's one rule, the slot's `action`, the array item props, the one fn-entry
// builder, the def's component name and the form's optional mode; a hidden field's rules never
// running (since 0.1.210).
import { defineAnnotatedType } from "@atscript/typescript/utils";
import { beforeAll, describe, expect, it } from "vitest";
import { defineComponent, h, markRaw, nextTick } from "vue";
import {
  UI_FORM_FN_HINT,
  UI_FORM_HINT,
  createFormDef,
  isFieldRequired,
  resolveComponent,
  resolveOptionalMode,
  type FormFieldDef,
  type FormUnionFieldDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsData } from "../composables/use-as-data";
import { useAsField } from "../composables/use-as-field";
import { useAsFieldScope } from "../composables/use-as-field-scope";
import { useAsTypeMap } from "../composables/use-as-type-map";
import { fieldOf, mountForm, numberProp, objectType, recorder, stringProp } from "./helpers";

beforeAll(() => installDynamicResolver());

describe("the required marker follows the validator (R1)", () => {
  // WHY: the marker showed `@meta.required` alone — a required number, which refuses its
  // emptied `null`, had no `*` and no `aria-required`.
  it("AsField marks a required number and @meta.required text, not plain required text", () => {
    const type = objectType({
      title: stringProp(),
      name: stringProp({ "meta.required": true }),
      pages: numberProp(),
    });
    const { wrapper } = mountForm(type, { initialValue: { title: "", name: "", pages: 1 } });
    const marked = (label: string) => fieldOf(wrapper, label).classes().includes("required");
    expect([marked("Title"), marked("Name"), marked("Pages")]).toEqual([false, true, true]);
    expect(wrapper.find('input[name="pages"]').attributes("aria-required")).toBe("true");
    expect(wrapper.find('input[name="title"]').attributes("aria-required")).toBeUndefined();
  });

  // WHY: a custom control reads the marker from its `required` prop — the same rule, and never
  // on a read-only field (its own `@meta.readonly` or an enclosing field's lock).
  it("a custom control gets `required` from the one rule, off while read-only", () => {
    const seen: Record<string, Record<string, unknown>> = {};
    const control = recorder(seen);
    const type = objectType({
      title: stringProp(),
      pages: numberProp(),
      shown: numberProp({ "meta.readonly": true }),
      box: objectType({ inner: numberProp() }, { "meta.label": "Box", "meta.readonly": true }),
    });
    mountForm(type, {
      types: { ...createDefaultTypes(), text: control, number: control },
      initialValue: { title: "", pages: 1, shown: 2, box: { inner: 3 } },
    });
    expect(seen.title!.required).toBe(false);
    expect(seen.pages!.required).toBe(true);
    expect(seen.shown!.required).toBe(false);
    expect(seen.inner!.required).toBe(false);
  });

  // WHY: an optional `@meta.required` field was never marked; emptied on a business edit form it
  // holds `null`, which the validator refuses — marked there, unset (so unmarked) elsewhere.
  it("an optional @meta.required field is marked on a business edit form only", () => {
    const country = defineAnnotatedType().designType("string").optional();
    country.annotate("meta.required", true as never);
    const type = objectType({ country: country.$type });
    const create = mountForm(type, { initialValue: {} });
    expect(create.wrapper.find('input[name="country"]').attributes("aria-required")).toBe(
      undefined,
    );
    const edit = mountForm(type, { initialValue: {}, defOptions: { mode: "edit" } });
    expect(edit.wrapper.find('input[name="country"]').attributes("aria-required")).toBe("true");
    const technical = mountForm(type, {
      initialValue: {},
      defOptions: { mode: "edit" },
      optionalMode: "technical",
    });
    expect(technical.wrapper.find(".as-default-field").classes()).not.toContain("required");
  });
});

describe("AsForm slot `action` (F8)", () => {
  // WHY: a custom button in a form slot had `submit` but no way to fire a declared action —
  // only the stock action link or a template ref could.
  it("fires a declared action with the data a submit sends", async () => {
    const { PlainActionForm } = await import("./fixtures/push-down-actions.as");
    const { wrapper } = mountForm(PlainActionForm, {
      initialValue: { email: "a@b.c" },
      slot: ({ action }) =>
        h("button", { type: "button", class: "mine", onClick: () => action("help") }),
    });
    await wrapper.find("button.mine").trigger("click");
    expect(wrapper.emitted("action")).toEqual([["help", { email: "a@b.c" }]]);
  });
});

describe("array item traits on the def (F9)", () => {
  // WHY: a custom free-entry control had to read `@expect.array.uniqueItems` and the item type
  // off the field's prop itself, as the stock AsMultiSelect did.
  it("a custom tags control reads `uniqueItems` and `numericItems` from its field def", async () => {
    const { TagsForm } = await import("./fixtures/multiselect-forms.as");
    const seen: Record<string, Record<string, unknown>> = {};
    mountForm(TagsForm, {
      types: { ...createDefaultTypes(), tags: recorder(seen) },
      initialValue: { synonyms: [], sizes: [] },
    });
    const traits = (name: string) => {
      const field = seen[name]!.field as { uniqueItems?: boolean; numericItems?: boolean };
      return [field.uniqueItems, field.numericItems];
    };
    expect(traits("synonyms")).toEqual([true, false]);
    expect(traits("sizes")).toEqual([false, true]);
  });
});

describe("one fn-entry builder (F11)", () => {
  // WHY: AsField and `useAsFieldScope` built the `entry` of a `@ui.form.fn.*` fn with different
  // fields — a container renderer's fns saw no `optional` / `disabled` / `hidden` flags and a
  // server-owned field that was not read-only.
  it("a container renderer's fn sees the entry AsField's fn sees", async () => {
    const seen: Record<string, Record<string, unknown>> = {};
    const hint = "(v, data, context, entry) => JSON.stringify(entry)";
    const type = objectType({
      name: stringProp({ "ui.form.component": "probe", [UI_FORM_FN_HINT]: hint }),
      code: stringProp({
        "ui.form.component": "probe",
        "db.column.derived": true,
        "ui.form.disabled": true,
        [UI_FORM_FN_HINT]: hint,
      }),
    });
    const fromScope: Record<string, unknown> = {};
    const Container = defineComponent({
      setup() {
        const { resolveProp } = useAsFieldScope();
        return () => {
          for (const f of createFormDef(type).fields) {
            fromScope[f.path] = JSON.parse(
              resolveProp<string>(f, UI_FORM_FN_HINT, UI_FORM_HINT, { withEntry: true })!,
            );
          }
          return h("i");
        };
      },
    });
    mountForm(type, {
      components: { probe: recorder(seen) },
      initialValue: { name: "", code: "x" },
      slot: () => h(Container),
    });
    await nextTick();
    const fromField = (name: string) => JSON.parse(seen[name]!.hint as string);
    const base = { type: "text", component: "probe", optional: false, hidden: false };
    expect(fromField("name")).toEqual({
      ...base,
      field: "name",
      name: "name",
      disabled: false,
      readonly: false,
    });
    expect(fromField("code")).toEqual({
      ...base,
      field: "code",
      name: "code",
      disabled: true,
      readonly: true,
    });
    expect(fromScope).toEqual({ name: fromField("name"), code: fromField("code") });
  });
});

describe("the component a field names, from its def (#9)", () => {
  // WHY: `@ui.form.component` was read off the prop by AsField and AsUnion each; a renderer of
  // its own now resolves a field with `resolveComponent(field, maps)` and gets the same one.
  it("a custom renderer resolves a field's named component from the def", () => {
    const Stars = markRaw(defineComponent({ setup: () => () => h("i", { class: "stars" }) }));
    const type = objectType({ rating: numberProp({ "ui.form.component": "stars" }) });
    let resolved: unknown;
    const Renderer = defineComponent({
      setup() {
        const { types } = useAsTypeMap();
        return () => {
          const field = createFormDef(type).fields[0] as FormFieldDef;
          resolved = resolveComponent(field, { components: { stars: Stars }, types: types.value });
          return h("i");
        };
      },
    });
    mountForm(type, { initialValue: { rating: 1 }, slot: () => h(Renderer) });
    expect(resolved).toBe(Stars);
  });
});

describe("a union's input is marked by its shown variant (C1)", () => {
  // WHY: a required union passed its own `required: false` to the variant's input, unmarked.
  it("marks the variant whose emptied value the union refuses, never optional or read-only", async () => {
    const { UnionMarkers } = await import("./fixtures/headless-forms.as");
    const { wrapper } = mountForm(UnionMarkers, {
      initialValue: { note: "a", either: 5, maybe: 5, locked: 5 },
    });
    const ariaOf = (name: string) =>
      wrapper.find(`input[name="${name}"]`).attributes("aria-required");
    expect(ariaOf("note")).toBe("true");
    expect(fieldOf(wrapper, "Note").classes()).toContain("required");
    expect(ariaOf("either")).toBe("true");
    expect(ariaOf("maybe")).toBeUndefined();
    expect(fieldOf(wrapper, "Locked").classes()).not.toContain("required");
    // `string | number` holding text: "" is a string, so the text variant is not marked
    const text = mountForm(UnionMarkers, { initialValue: { note: "a", either: "x", locked: 5 } });
    expect(text.wrapper.find('input[name="either"]').attributes("aria-required")).toBeUndefined();
  });
});

describe("free-entry props of a union's array variant (C2)", () => {
  // WHY: `uniqueItems` / `numericItems` were computed for an array field only — a tags variant lost both.
  it("a tags variant converts typed numbers and refuses a duplicate", async () => {
    const { TagsVariant } = await import("./fixtures/headless-forms.as");
    const { wrapper, formData, def } = mountForm(TagsVariant, { initialValue: { x: [] } });
    // a renderer of your own reads them from the variant's def
    const variant = (def.fields[0] as FormUnionFieldDef).unionVariants[0]!.itemField;
    expect(variant).toMatchObject({ customType: "tags", uniqueItems: true, numericItems: true });
    const input = wrapper.find(".as-multi-select-input");
    for (const text of ["12", "12"]) {
      await input.setValue(text);
      await input.trigger("keydown", { key: "Enter" });
      await nextTick();
    }
    expect(formData.value.x).toEqual([12]);
  });
});

describe("a rule's entry is the same live and at submit (C4)", () => {
  // WHY: live, a `@ui.form.validate` rule got `field: ""` and `type: "text"` for a number field.
  it("a number field's rule sees its path and type `number` both ways", async () => {
    const { EntryProbe } = await import("./fixtures/headless-forms.as");
    const seen: Record<string, unknown>[] = [];
    const { wrapper } = mountForm(EntryProbe, {
      initialValue: { rows: [{ qty: 1 }] },
      formContext: { seen },
    });
    await wrapper.find('input[name="qty"]').setValue(2);
    await nextTick();
    const live = seen.at(-1);
    seen.length = 0;
    (wrapper.vm as unknown as { submit: () => unknown }).submit();
    expect(seen[0]).toEqual(live);
    expect(live).toMatchObject({ field: "rows.0.qty", name: "qty", type: "number" });
  });
});

describe("the form's optional mode for a renderer of your own (C7)", () => {
  // WHY: the form's optional mode was internal, so a renderer without AsField could not resolve it.
  it("useAsData gives `optionalMode` and `edit`: the marker AsField shows", () => {
    const country = defineAnnotatedType().designType("string").optional();
    country.annotate("meta.required", true as never);
    const type = objectType({ country: country.$type });
    for (const optionalMode of ["business", "technical"] as const) {
      let ours: boolean | undefined;
      const Renderer = defineComponent({
        setup() {
          const { optionalMode: mode, edit } = useAsData();
          return () => {
            const field = createFormDef(type, { mode: "edit" }).fields[0]!;
            const opts = { mode: resolveOptionalMode(field, mode.value), edit: edit.value };
            ours = isFieldRequired(field, opts);
            return h("i");
          };
        },
      });
      const { wrapper } = mountForm(type, {
        initialValue: {},
        defOptions: { mode: "edit" },
        optionalMode,
        slot: () => h(Renderer),
      });
      const shown = wrapper.find(".as-default-field").classes().includes("required");
      expect([optionalMode, ours]).toEqual([optionalMode, shown]);
      expect([optionalMode, ours]).toEqual([optionalMode, optionalMode === "business"]);
    }
  });
});

const submitOf = (wrapper: { vm: unknown }) => (wrapper.vm as AsFormExposed).submit();

describe("a hidden field's rules never run (0.1.210)", () => {
  // A control with a rule of its own: it shows the error `useAsField` gives it.
  const Picky = markRaw(
    defineComponent({
      inheritAttrs: false,
      props: { model: { type: Object, required: true }, path: { type: String, required: true } },
      setup(props) {
        const model = props.model as { value: string };
        const { error } = useAsField<string>({
          getValue: () => model.value,
          setValue: (v) => {
            model.value = v;
          },
          rules: [(v) => !!v || "Pick one"],
          path: () => props.path,
        });
        return () => h("i", { class: "picky" }, error.value);
      },
    }),
  );
  const picky = (meta?: Record<string, unknown>) =>
    stringProp({ "ui.form.component": "picky", ...meta });
  const hiddenUntilShown = { "ui.form.fn.hidden": "(v, data) => !data.show" };
  const show = () => defineAnnotatedType().designType("boolean").$type;

  // WHY: a control's rule under a field hidden by `@ui.form.fn.hidden` refused the submit, unseen.
  it("a control's rule under a hidden field does not run; shown, it blocks the submit", async () => {
    const type = objectType({ show: show(), choice: picky(hiddenUntilShown) });
    const { wrapper, formData } = mountForm(type, {
      components: { picky: Picky },
      initialValue: { show: false, choice: "" },
    });
    expect(submitOf(wrapper)).toMatchObject({ ok: true });
    await nextTick(); // live validation is on since the submit
    expect(wrapper.find(".picky").text()).toBe("");
    formData.value.show = true;
    await nextTick();
    expect(wrapper.find(".picky").text()).toBe("Pick one");
    expect(submitOf(wrapper)).toEqual({
      ok: false,
      errors: [{ path: "choice", message: "Pick one" }],
    });
  });

  // WHY: a hidden object did not hide the rule of a control inside it.
  it("a hidden object hides the rule of a control inside it", async () => {
    const type = objectType({
      show: show(),
      box: objectType({ choice: picky() }, { "meta.label": "Box", ...hiddenUntilShown }),
    });
    const { wrapper, formData } = mountForm(type, {
      components: { picky: Picky },
      initialValue: { show: false, box: { choice: "" } },
    });
    expect(submitOf(wrapper)).toMatchObject({ ok: true });
    formData.value.show = true;
    await nextTick();
    expect(submitOf(wrapper)).toEqual({
      ok: false,
      errors: [{ path: "box.choice", message: "Pick one" }],
    });
  });
});
