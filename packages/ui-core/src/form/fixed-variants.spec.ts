import { getUiTexts } from "@atscript/ui";
import { describe, expect, it, vi } from "vitest";
import { DayOrWordForm } from "../__tests__/fixtures/day-or-word.as";
import { fieldOf, root } from "../__tests__/form-helpers";
import { createAsFormDef } from "./create-as-form-def";
import { createForm } from "./create-form";
import { createFieldModel } from "./field-model";
import { createUnionField } from "./union-field";

const texts = getUiTexts();

/** The union at `path` in a started form with `value`, and the changes the form reports. */
function setup(path: "delivery" | "payment", value: Record<string, unknown> = {}) {
  const { def, formData } = createAsFormDef(DayOrWordForm);
  const data = formData as unknown as { value: Record<string, unknown> };
  Object.assign(data.value, value);
  const change = vi.fn();
  const form = createForm<{ value: Record<string, unknown> }>(
    { def: () => def, formData: () => data, emits: { change } },
    { texts },
  );
  form.start();
  const field = fieldOf(def, path);
  const { fixed, scope } = createFieldModel(
    form.handle,
    root,
    { field },
    { id: path, level: 0, locale: () => undefined, texts },
  );
  const union = createUnionField(form.handle, scope, {
    field,
    model: fixed.model,
    optional: field.prop.optional,
  });
  const write = (next: unknown) => (fixed.model.value = next);
  return { union, write, change, held: () => data.value };
}

describe("a variant with one fixed value", () => {
  it.each([
    ["not_yet", 1],
    ["never", 2],
    ["2026-05-01", 0],
  ])("a stored %s shows its variant", (stored, index) => {
    expect(setup("payment", { payment: stored }).union.localUnionIndex.value).toBe(index);
  });

  it("is written when chosen, and the typed day is there again after going back", () => {
    const { union, write, held, change } = setup("delivery");
    write("2026-05-01");
    union.changeVariant(1);
    expect(held().delivery).toBe("not_yet");
    expect(change).toHaveBeenLastCalledWith("union-switch", "delivery", "not_yet", held());
    union.changeVariant(0);
    expect(held().delivery).toBe("2026-05-01");
    union.changeVariant(1);
    expect(held().delivery).toBe("not_yet");
  });

  it("keeps an optional union set, until it is unset", () => {
    const { union, write } = setup("payment");
    expect(union.optionalEnabled.value).toBe(false);
    union.changeVariant(2);
    expect([union.optionalEnabled.value, union.localUnionIndex.value]).toEqual([true, 2]);
    write(undefined);
    expect(union.optionalEnabled.value).toBe(false);
  });
});
