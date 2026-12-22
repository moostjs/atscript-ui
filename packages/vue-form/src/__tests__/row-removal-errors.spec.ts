import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { nextTick, reactive } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { arrayType, objectType, stringProp } from "./helpers";

enableAutoUnmount(afterEach);

const settle = async () => {
  await nextTick();
  await nextTick();
};

function mountForm(
  type: ReturnType<typeof objectType>,
  value: unknown,
  props: Record<string, unknown> = {},
) {
  const formData = reactive({ value });
  const w = mount(AsForm, {
    props: { def: createFormDef(type), formData, types: createDefaultTypes(), ...props },
    attachTo: document.body,
  });
  const errors = () =>
    w
      .findAll<HTMLInputElement>("input")
      .map((i) => [i.element.value, i.attributes("aria-invalid") === "true"]);
  return {
    w,
    formData: formData as { value: any },
    errors,
    form: () => w.vm as unknown as AsFormExposed,
  };
}

const rowsType = () =>
  objectType({
    rows: arrayType(objectType({ name: stringProp({ "expect.minLength": { length: 2 } }) })),
  });
const rowsOf = (...names: string[]) => ({ rows: names.map((name) => ({ name })) });

describe("errors when an array row is removed", () => {
  // WHY: the error stayed at `rows.1.name`, so it showed on the row that moved there.
  it("a server error does not move to another row", async () => {
    const f = mountForm(rowsType(), rowsOf("aa", "bad", "cc"), {
      errors: { "rows.1.name": "Taken" },
    });
    await settle();
    expect(f.errors()[1]).toEqual(["bad", true]);
    await f.w.findAll(".as-field-remove-btn")[0]!.trigger("click");
    await settle();
    expect(f.errors()).toEqual([
      ["bad", false],
      ["cc", false],
    ]);
    await f.w.setProps({ errors: { "rows.1.name": "Taken" } } as never);
    await settle();
    expect(f.errors()[1]).toEqual(["cc", true]);
  });

  it("a submit error stays on its row and counts once", async () => {
    const f = mountForm(rowsType(), rowsOf("aa", "bbb", "x"));
    f.form().submit();
    await settle();
    await f.w.findAll(".as-field-remove-btn")[0]!.trigger("click");
    await settle();
    expect(f.errors()).toEqual([
      ["bbb", false],
      ["x", true],
    ]);
    const section = f.w.find<HTMLDetailsElement>("details[data-object-level='1']");
    section.element.open = false;
    section.element.dispatchEvent(new Event("toggle"));
    await settle();
    expect(
      f.w.find("details[data-object-level='1'] > summary .as-collapsible-error-badge").text(),
    ).toBe("1");
  });
});

describe("errors the app set with setErrors()", () => {
  // WHY: editing a field a submit had refused wiped them.
  it("stay when a field with a submit error is edited", async () => {
    const type = objectType({
      code: stringProp({ "expect.minLength": { length: 2 } }),
      email: stringProp(),
    });
    const f = mountForm(type, { code: "x", email: "a@b.c" });
    const messages = () => f.w.findAll(".as-error-slot[role=alert]").map((e) => e.text());
    f.form().submit();
    f.form().setErrors({ email: "Taken" });
    await settle();
    const code = f.w.findAll("input")[0]!;
    await code.setValue("long enough");
    await code.trigger("blur");
    await settle();
    expect(messages()).toEqual(["Taken"]);
    await f.w.findAll("input")[1]!.setValue("d@e.f");
    await settle();
    expect(messages()).toEqual([]);
  });
});
