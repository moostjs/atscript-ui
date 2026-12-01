import { describe, it, expect } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { mountForm, numberProp, objectType, stringProp } from "./helpers";

describe("AsField", () => {
  it("resolves label from @meta.label", async () => {
    const { LabeledField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(LabeledField);
    const label = wrapper.find("label");
    expect(label.exists()).toBe(true);
    expect(label.text()).toBe("Full Name");
  });

  it("applies @ui.form.hidden (field has display:none)", async () => {
    const { HiddenField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(HiddenField);
    // The field shell uses v-show="!hidden", so it should be display: none
    const field = wrapper.find(".as-default-field");
    expect(field.exists()).toBe(true);
    expect(field.attributes("style")).toContain("display: none");
  });

  it("inlines an un-annotated nested object into the parent grid", async () => {
    const { PlainObjectField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(PlainObjectField);
    expect(wrapper.find(".as-collapsible-section").exists()).toBe(false);
    expect(wrapper.find('input[name="token"]').exists()).toBe(true);
  });

  // `@ui.form.hidden` on an OBJECT used to be read off a prop that never
  // became a field: the struct inlined into the parent grid (as the test
  // above shows it does un-annotated) and every child rendered in plain sight.
  it("applies @ui.form.hidden to a nested object, children included", async () => {
    const { HiddenObjectField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(HiddenObjectField);

    const section = wrapper.find(".as-collapsible-section");
    expect(section.attributes("style")).toContain("display: none");
    expect(section.find('input[name="token"]').exists()).toBe(true);

    // The sibling field is outside the section and untouched.
    const visible = wrapper.find('input[name="visible"]');
    expect(visible.exists()).toBe(true);
    expect(section.element.contains(visible.element)).toBe(false);
  });

  it("renders a @db.column.derived field read-only, with no required marker", () => {
    const required = { "meta.required": true };
    const type = objectType({
      name: stringProp(required),
      customerId: stringProp({ ...required, "db.column.derived": true }),
    });
    const { wrapper } = mountForm(type, { initialValue: { name: "Ada", customerId: "c1" } });
    const derived = wrapper.find('input[name="customerId"]');
    const plain = wrapper.find('input[name="name"]');
    expect(derived.attributes("readonly")).toBeDefined();
    expect(derived.attributes("aria-required")).toBeUndefined();
    expect(plain.attributes("readonly")).toBeUndefined();
    expect(plain.attributes("aria-required")).toBe("true");
  });

  describe("@db.onUpdate.now field", () => {
    // `editedAt`: a bare stamp — no default, so required on insert.
    const type = objectType({
      name: stringProp(),
      editedAt: numberProp({ "meta.required": true, "db.onUpdate.now": true }),
    });

    it("is read-only, with no required marker and no error, in an edit form", async () => {
      const { wrapper } = mountForm(type, {
        initialValue: { name: "Ada" },
        defOptions: { mode: "edit" },
      });
      const input = wrapper.find('input[name="editedAt"]');
      expect(input.attributes("readonly")).toBeDefined();
      expect(input.attributes("aria-required")).toBeUndefined();
      await wrapper.find("form").trigger("submit");
      await nextTick();
      expect(wrapper.emitted("error")).toBeUndefined();
      expect(wrapper.emitted("submit")).toHaveLength(1);
    });

    it("stays editable and required in a create form", async () => {
      const { wrapper } = mountForm(type, { initialValue: { name: "Ada" } });
      const input = wrapper.find('input[name="editedAt"]');
      expect(input.attributes("readonly")).toBeUndefined();
      expect(input.attributes("aria-required")).toBe("true");
      await wrapper.find("form").trigger("submit");
      await nextTick();
      const errors = wrapper.emitted("error")![0]![0] as { path: string }[];
      expect(errors.map((e) => e.path)).toEqual(["editedAt"]);
    });
  });

  // A `@db.view.writable` view as `/meta` serves it (since 0.1.205): its own
  // fields carry `meta.readonly` (a join column), `db.compute: true` or
  // `db.compute.host: [inputs]`. Each is required here and fails its own rules,
  // so only the derived rule lets the form submit.
  describe("served view fields (/meta readOnly, db.compute, db.compute.host)", () => {
    // As `/meta` serves them since `@atscript/db` 0.1.209: `fields[p].readOnly`, no
    // injected `@meta.readonly` on the type.
    const required = { "meta.required": true };
    const type = objectType({
      title: stringProp(required),
      ownerName: stringProp({ ...required, "expect.minLength": { length: 3 } }),
      remaining: numberProp({ ...required, "db.compute": true }),
      ownerBadge: stringProp({ ...required, "db.compute.host": ["ownerId"] }),
    });
    const metaFields = {
      title: {},
      ownerName: { readOnly: true },
      remaining: { readOnly: true },
      ownerBadge: { readOnly: true },
    };
    const served = ["ownerName", "remaining", "ownerBadge"];

    it.each([
      ["create", { title: "Fix" }],
      ["edit", { title: "Fix", ownerName: "Al", remaining: "x", ownerBadge: 1 }],
    ] as const)(
      "%s form: read-only, no required marker, never validated",
      async (mode, initialValue) => {
        const { wrapper } = mountForm(type, {
          initialValue: { ...initialValue },
          defOptions: { mode, metaFields },
        });
        for (const name of served) {
          const input = wrapper.find(`input[name="${name}"]`);
          expect(input.attributes("readonly"), name).toBeDefined();
          expect(input.attributes("aria-required"), name).toBeUndefined();
        }
        expect(wrapper.find('input[name="title"]').attributes("aria-required")).toBe("true");
        await wrapper.find("form").trigger("submit");
        await nextTick();
        expect(wrapper.emitted("error")).toBeUndefined();
        expect(wrapper.emitted("submit")).toHaveLength(1);
        // WHY: the server drops them — a create or update payload never carries them.
        expect(wrapper.emitted("submit")![0]![0]).toEqual({ title: "Fix" });
      },
    );
  });

  describe("@db.onUpdate.inc field", () => {
    const type = objectType({
      name: stringProp(),
      revision: numberProp({ "db.onUpdate.inc": true }),
    });

    it("is read-only and never validated in an edit form", async () => {
      const { wrapper } = mountForm(type, {
        initialValue: { name: "Ada", revision: 3 },
        defOptions: { mode: "edit" },
      });
      const input = wrapper.find('input[name="revision"]');
      expect(input.attributes("readonly")).toBeDefined();
      await wrapper.find("form").trigger("submit");
      await nextTick();
      expect(wrapper.emitted("error")).toBeUndefined();
      expect(wrapper.emitted("submit")).toHaveLength(1);
    });
  });

  it("applies @ui.form.disabled (input has disabled attribute)", async () => {
    const { DisabledField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(DisabledField);
    const input = wrapper.find("input");
    expect(input.exists()).toBe(true);
    expect(input.attributes("disabled")).toBeDefined();
  });

  it("renders placeholder from @ui.form.placeholder", async () => {
    const { PlaceholderField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(PlaceholderField);
    const input = wrapper.find("input");
    expect(input.attributes("placeholder")).toBe("you@example.com");
  });

  it("renders hint text from @ui.form.hint", async () => {
    const { HintField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(HintField);
    expect(wrapper.text()).toContain("At least 8 characters");
  });

  it("renders description from @meta.description", async () => {
    const { DescriptionField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(DescriptionField);
    expect(wrapper.text()).toContain("Tell us about yourself");
  });

  // A field of a namespace object (inlined `shipping.total`) has its sibling next to it,
  // not in the form's root (since 0.1.190; it used to read the root's `currency`).
  it("@db.amount.currency.ref in a namespace object reads the currency next to the amount", async () => {
    const type = objectType({
      currency: stringProp(),
      shipping: objectType({
        currency: stringProp(),
        total: numberProp({ "db.amount.currency.ref": "currency" }),
      }),
    });
    const Money = defineComponent({
      props: ["model", "prefix"] as unknown as never,
      setup(props: { prefix?: string }) {
        return () => h("span", { class: "money-prefix" }, props.prefix ?? "");
      },
    });
    const { wrapper } = mountForm(type, {
      types: { ...createDefaultTypes(), decimal: Money },
      initialValue: { currency: "USD", shipping: { currency: "EUR", total: 10 } },
    });
    await nextTick();
    expect(wrapper.find(".money-prefix").text()).toBe("€");
  });

  it("surfaces @ui.form.prefix.icon as a `prefixIcon` prop on the rendered field component", async () => {
    const { IconField } = await import("./fixtures/field-annotations.as");
    const { wrapper } = mountForm(IconField);
    // Default text input forwards the resolved prefixIcon onto its merged
    // shell via the new AsAdornmentShell wrapper. We assert the underlying
    // metadata read on the prop.
    const field = wrapper.find(".as-default-field");
    expect(field.exists()).toBe(true);
    const { getFieldMeta } = await import("@atscript/ui");
    expect(getFieldMeta(IconField.type.props.get("email")!, "ui.form.prefix.icon")).toBe("mail");
    // The icon class is painted onto the span inside the shell.
    const iconSpan = wrapper.find(".as-prefix-icon");
    expect(iconSpan.exists()).toBe(true);
    expect(iconSpan.classes()).toContain("mail");
  });
});
