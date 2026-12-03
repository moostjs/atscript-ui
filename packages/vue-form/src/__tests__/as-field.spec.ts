import { describe, it, expect } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { arrayType, mountForm, numberProp, objectType, stringProp } from "./helpers";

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

  // The rule a table cell writes the number by too (`resolveMeasurement`): the currency's
  // digits, never more than the declared storage scale; a switched currency re-resolves it.
  it("scale: the sibling currency's digits, capped at @db.column.precision's scale", async () => {
    const type = objectType({
      currency: stringProp(),
      amount: numberProp({
        "db.amount.currency.ref": "currency",
        "db.column.precision": { precision: 10, scale: 1 },
      }),
    });
    const Money = defineComponent({
      props: ["model", "scale", "currencyCode", "precisionScale"] as unknown as never,
      setup(props: { scale?: number; currencyCode?: string; precisionScale?: number }) {
        return () =>
          h(
            "span",
            { class: "money" },
            `${props.currencyCode}|${props.scale}|${props.precisionScale}`,
          );
      },
    });
    const { wrapper, formData } = mountForm(type, {
      types: { ...createDefaultTypes(), decimal: Money },
      initialValue: { currency: "USD", amount: 10 },
    });
    await nextTick();
    expect(wrapper.find(".money").text()).toBe("USD|1|1");
    formData.value.currency = "JPY";
    await nextTick();
    expect(wrapper.find(".money").text()).toBe("JPY|0|1");
  });

  // WHY: only an adorned field (currency, unit, prefix, suffix) got a resolved `scale` — a field
  // with just `@db.column.precision` handed its component `scale: undefined`, not its storage scale.
  it("scale: a precision-only field's is its storage scale", async () => {
    const type = objectType({
      rate: numberProp({ "db.column.precision": { precision: 5, scale: 3 } }),
    });
    const Probe = defineComponent({
      props: ["model", "scale"] as unknown as never,
      inheritAttrs: false,
      setup(props: { scale?: number }) {
        return () => h("span", { class: "probe" }, String(props.scale));
      },
    });
    const { wrapper } = mountForm(type, {
      types: { ...createDefaultTypes(), number: Probe },
      initialValue: { rate: 0.125 },
    });
    await nextTick();
    expect(wrapper.find(".probe").text()).toBe("3");
  });

  // Each array item reads the currency next to its own amount (`lines.1.currency`).
  it("@db.amount.currency.ref in an array item reads the item's own currency", async () => {
    const type = objectType({
      currency: stringProp(),
      lines: arrayType(
        objectType({
          currency: stringProp(),
          amount: numberProp({ "db.amount.currency.ref": "currency" }),
        }),
      ),
    });
    const Money = defineComponent({
      props: ["model", "currencyCode", "prefix"] as unknown as never,
      setup(props: { currencyCode?: string; prefix?: string }) {
        return () => h("span", { class: "money" }, `${props.currencyCode}|${props.prefix}`);
      },
    });
    const { wrapper, formData } = mountForm(type, {
      types: { ...createDefaultTypes(), decimal: Money },
      initialValue: {
        currency: "JPY",
        lines: [
          { currency: "USD", amount: 1 },
          { currency: "EUR", amount: 2 },
        ],
      },
    });
    await nextTick();
    const shown = () => wrapper.findAll(".money").map((m) => m.text());
    expect(shown()).toEqual(["USD|$", "EUR|€"]);
    formData.value.lines[1].currency = "GBP";
    await nextTick();
    expect(shown()).toEqual(["USD|$", "GBP|£"]);
  });

  // WHY: an edit form that loads its row after mount changes the amount and its currency together;
  // the currency-switch re-round cut the loaded amount (`0.1234` → `0.1200`) and marked it dirty.
  it.each([
    ["USD", "0.1234", 4],
    ["JPY", "10.99", 3],
  ])(
    "a %s amount loaded after mount keeps its digits and stays clean",
    async (currency, amount, scale) => {
      const type = objectType({
        currency: stringProp(),
        amount: numberProp({
          "db.amount.currency.ref": "currency",
          "db.column.precision": { precision: 10, scale },
        }),
      });
      const { wrapper, formData } = mountForm(type, {
        initialValue: { currency: "", amount: null },
        trackChanges: true,
      });
      await nextTick();
      formData.value = { currency, amount };
      await flushPromises();
      expect(formData.value).toEqual({ currency, amount });
      expect(wrapper.find("[data-dirty]").exists()).toBe(false);
      const decimal = wrapper.find<HTMLInputElement>("input.as-decimal-decimal");
      expect(decimal.element.value).toBe(amount.split(".")[1]);
    },
  );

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
