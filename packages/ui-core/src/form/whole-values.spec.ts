import {
  getUiTexts,
  type FormArrayFieldDef,
  type FormFieldDef,
  type FormObjectFieldDef,
} from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { WholeValuesForm } from "../__tests__/fixtures/whole-values.as";
import { fieldOf, root } from "../__tests__/form-helpers";
import { createArrayField } from "./array-field";
import type { FieldScope } from "./context";
import { createAsFormDef } from "./create-as-form-def";
import { createForm } from "./create-form";
import { createFieldModel } from "./field-model";
import { createUnionField } from "./union-field";

const texts = getUiTexts();

interface Values {
  roles: string[];
  tags: string[];
  address: { street: string; zip: string };
  size: [number, number];
  contact: string | { email: string };
  rows: { labels: string[] }[];
}

/** A started form, the server's `errors`, and the changes it reports. */
function setup(serverErrors: Record<string, string> = {}, value: Partial<Values> = {}) {
  const { def, formData } = createAsFormDef(WholeValuesForm);
  const data = formData as unknown as { value: Values };
  Object.assign(data.value, value);
  const errors = ref(serverErrors);
  const change = vi.fn();
  const form = createForm<{ value: Values }>(
    { def: () => def, formData: () => data, errors: () => errors.value, emits: { change } },
    { texts },
  );
  form.start();
  const fieldAt = (field: FormFieldDef, scope: FieldScope = root) => {
    const model = createFieldModel(
      form.handle,
      scope,
      { field },
      { id: field.path, level: 0, locale: () => undefined, texts },
    );
    model.start();
    return model;
  };
  return {
    data,
    form,
    fieldAt,
    field: (path: string) => fieldAt(fieldOf(def, path)),
    def,
    reported: () => change.mock.calls.map(([type, path, v]) => [type, path, v]),
  };
}

describe("a control that writes a structured value as a whole", () => {
  // WHY: the server's error stayed until the next submit, and no change was reported.
  it.each([
    ["roles", ["admin"]],
    ["tags", ["a", "b"]],
    ["address", { street: "Main", zip: "1" }],
    ["size", [1, 2]],
    ["contact", "me"],
    ["contact", { email: "me@x.y" }],
  ])("%s: the write dismisses the server's error, the blur reports it once", async (path, next) => {
    const { field, form, reported } = setup({ [path]: "Refused", other: "Stays" });
    const { fixed, error } = field(path);
    expect(error.value).toBe("Refused");
    fixed.onBlur();
    expect(error.value).toBe("Refused");
    fixed.model.value = next;
    await nextTick();
    expect(error.value).toBeUndefined();
    expect(form.errors.value).toEqual({ other: "Stays" });
    expect(reported()).toEqual([]);
    fixed.onBlur();
    fixed.onBlur();
    expect(reported()).toEqual([["update", path, next]]);
  });

  it("clears the error of a submit", async () => {
    const { field, form } = setup();
    const { fixed, error } = field("roles");
    form.onSubmit();
    expect(error.value).toBe("Pick a role");
    fixed.model.value = ["admin"];
    await nextTick();
    expect(error.value).toBeUndefined();
  });

  it("an equal value is no change, nor is one taken back before the blur", () => {
    const { field, reported } = setup({ roles: "Refused" }, { roles: ["admin"] });
    const { fixed, error } = field("roles");
    fixed.model.value = ["admin"];
    fixed.onBlur();
    expect(error.value).toBe("Refused");
    fixed.model.value = [];
    fixed.model.value = ["admin"];
    fixed.onBlur();
    expect(reported()).toEqual([]);
  });

  it("an error inside it goes when the value it was raised for did", () => {
    const { field, form } = setup(
      { "tags.0": "Taken", "tags.1": "Taken", "address.zip": "Unknown", "address.street": "Gone" },
      { tags: ["a", "b"], address: { street: "Main", zip: "1" } },
    );
    field("tags").fixed.model.value = ["a", "c"];
    field("address").fixed.model.value = { street: "Main", zip: "2" };
    expect(form.errors.value).toEqual({ "tags.0": "Taken", "address.street": "Gone" });
  });

  it("an error of the submit inside it goes with the report", () => {
    const { field, form } = setup({}, { roles: ["admin"], tags: ["a", ""] });
    const { fixed } = field("tags");
    form.onSubmit();
    expect(form.descendantErrorCounts.value.get("tags")).toBe(1);
    fixed.model.value = ["a"];
    fixed.onBlur();
    expect(form.descendantErrorCounts.value.get("tags")).toBeUndefined();
  });

  it("inside a row it reports the row's path", () => {
    const { data, def, fieldAt, reported } = setup(
      { "rows.1.labels": "Refused" },
      { rows: [{ labels: [] }, { labels: [] }] },
    );
    const rows = fieldAt(fieldOf(def, "rows"));
    const item = (fieldOf(def, "rows") as FormArrayFieldDef).itemField as FormObjectFieldDef;
    const row = fieldAt({ ...item, path: "1" }, rows.scope);
    const labels = fieldAt(fieldOf(item.objectDef, "labels"), row.scope);
    expect(labels.error.value).toBe("Refused");
    labels.fixed.model.value = ["x"];
    labels.fixed.onBlur();
    expect(labels.error.value).toBeUndefined();
    expect(data.value.rows).toEqual([{ labels: [] }, { labels: ["x"] }]);
    expect(reported()).toEqual([["update", "rows.1.labels", ["x"]]]);
  });
});

describe("a structured value changed otherwise", () => {
  it("by the app or a reset it is not reported", async () => {
    const { data, field, form, reported } = setup({ roles: "Refused" });
    const { fixed, error } = field("roles");
    data.value.roles = ["admin"];
    await nextTick();
    fixed.onBlur();
    expect(error.value).toBe("Refused");
    await form.reset();
    fixed.onBlur();
    expect(reported()).toEqual([]);
  });

  it("by a field inside it keeps the server's error", async () => {
    const { field, fieldAt, reported } = setup({ address: "Refused" });
    const address = field("address");
    const { objectDef } = address.fixed.field as FormObjectFieldDef;
    const zip = fieldAt(fieldOf(objectDef, "zip"), address.scope);
    zip.fixed.model.value = "1";
    await nextTick();
    expect(address.error.value).toBe("Refused");
    zip.fixed.onBlur();
    address.fixed.onBlur();
    expect(reported()).toEqual([["update", "address.zip", "1"]]);
  });

  it("by its rows' editor it reports the row alone", () => {
    const { form, field, reported } = setup();
    const tags = field("tags");
    const rows = createArrayField(form.handle, tags.scope, tags.fixed.field as FormArrayFieldDef);
    rows.addItem();
    tags.fixed.onBlur();
    rows.removeItem(0);
    tags.fixed.onBlur();
    expect(reported().map(([type]) => type)).toEqual(["array-add", "array-remove"]);
  });

  it("by a union's switch it reports the switch alone, then what is typed", async () => {
    const { form, field, reported } = setup({}, { contact: { email: "me@x.y" } });
    const { fixed, scope } = field("contact");
    const union = createUnionField(form.handle, scope, { field: fixed.field, model: fixed.model });
    const text = union.unionField.value!.unionVariants.findIndex((v) => v.itemField);
    union.changeVariant(text);
    fixed.onBlur();
    expect(reported().map(([type]) => type)).toEqual(["union-switch"]);
    fixed.model.value = "me";
    fixed.onBlur();
    expect(reported().slice(1)).toEqual([["update", "contact", "me"]]);
  });
});
