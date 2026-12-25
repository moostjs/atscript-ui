// The one component-resolution order of fields, union variants and table cells
// (`resolveComponent` in `@atscript/ui`, since 0.1.208): `@ui.form.component`,
// else `@ui.form.type` on a structured field, else the field's type.
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mountForm, objectType, stringProp, unionType } from "./helpers";

const card = (cls: string) =>
  defineComponent({
    props: { field: { type: Object, default: undefined } },
    setup: () => () => h("div", { class: cls }),
  });

describe("component resolution", () => {
  // WHY: a union variant was looked up by its type alone (`types[type]`): a variant type that
  // names its component with `@ui.form.component` rendered the stock object editor.
  it("a union variant renders the component its type names", () => {
    const email = objectType(
      { email: stringProp() },
      { "meta.label": "Email", "ui.form.component": "email-card" },
    );
    const phone = objectType({ phone: stringProp() }, { "meta.label": "Phone" });
    const form = objectType({ contact: unionType([email, phone], { "meta.label": "Contact" }) });
    const { wrapper } = mountForm(form, {
      components: { "email-card": card("email-card") },
      initialValue: { contact: { email: "a@b.c" } },
    });
    expect(wrapper.find(".email-card").exists()).toBe(true);
  });

  // WHY: a form field whose named component the form lacks rendered a "not supplied"
  // placeholder, while a table cell fell through to its type's — one order now; a
  // development build says so once per name (a typo no longer passes unnoticed).
  it("a named component the form lacks falls through to the field type's, warning once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const form = objectType({
        name: stringProp({ "ui.form.component": "missing" }),
        nick: stringProp({ "ui.form.component": "missing" }),
      });
      const { wrapper } = mountForm(form, { initialValue: { name: "Ann", nick: "A" } });
      expect(wrapper.find(".as-field-missing").exists()).toBe(false);
      expect(wrapper.findAll("input")).toHaveLength(2);
      expect(warn.mock.calls.filter(([m]) => String(m).includes('"missing"'))).toEqual([
        [
          `[atscript-ui] component "missing" is not in the components map — rendering the type's component`,
        ],
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("the named component wins over the type's", () => {
    const form = objectType({ name: stringProp({ "ui.form.component": "stars" }) });
    const { wrapper } = mountForm(form, {
      components: { stars: card("stars") },
      initialValue: { name: "Ann" },
    });
    expect(wrapper.find(".stars").exists()).toBe(true);
    expect(wrapper.find("input").exists()).toBe(false);
  });
});
