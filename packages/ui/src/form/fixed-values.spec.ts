import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import { FixedValuesForm } from "../__tests__/fixtures/fixed-values.as";
import { getUiTexts } from "../i18n/ui-texts";
import { buildUnionVariants, createFormDef } from "./create-form-def";
import { createFormData, detectUnionVariant } from "./path-utils";
import { isArrayField, isUnionField, type FormUnionVariant } from "./types";
import { isFieldRequired } from "./validate";
import { variantLabel } from "./variant-label";

const def = createFormDef(FixedValuesForm);
const fieldOf = (path: string) => {
  const field = def.fields.find((f) => f.path === path)!;
  return isArrayField(field) ? field.itemField : field;
};
function variantsOf(path: string): FormUnionVariant[] {
  const field = fieldOf(path);
  return isUnionField(field) ? field.unionVariants : [];
}
const names = (path: string) => variantsOf(path).map((v) => v.label);
const values = (path: string) => variantsOf(path).map((v) => v.fixedValue);

describe("a union's variant with one fixed value", () => {
  it("has the value, and any other variant has none", () => {
    expect(values("day")).toEqual([undefined, "not_yet"]);
    expect(variantsOf("day")[0]).not.toHaveProperty("fixedValue");
    expect(values("limit")).toEqual([undefined, -1, 0]);
    expect(values("empty")).toEqual([undefined, ""]);
  });

  it("is named by the label of its type, else by the value", () => {
    expect(names("day")).toEqual(["1. Date", "2. Not yet"]);
    expect(names("several")).toEqual(["1. Date", "2. Not yet", "3. never"]);
    expect(names("text")).toEqual(["1. String", "2. none"]);
    expect(names("empty")).toEqual(["1. Number", "2. String"]);
  });

  it("is named by @ui.literalLabel first: of the type, of the field, of the list around it", () => {
    expect(names("limit")).toEqual(["1. Number", "2. No limit", "3. 0"]);
    expect(names("named")).toEqual(["1. Date", "2. Still open", "3. Not at all"]);
    expect(names("days")).toEqual(["1. Date", "2. Not yet", "3. Not at all"]);
  });

  it("shows an amount in the main unit", () => {
    expect(names("fee")[1]).toBe("2. 5.00");
  });

  it("names true and false as everywhere else", () => {
    // `.as` has no literal for them, a type may come from elsewhere.
    const type = defineAnnotatedType("union")
      .item(defineAnnotatedType().designType("string").$type)
      .item(defineAnnotatedType().designType("boolean").value(true).$type).$type;
    const [, yes] = buildUnionVariants(type);
    expect(yes).toMatchObject({ label: "2. Yes", fixedValue: true });
    expect(variantLabel(yes!, (code) => (code === "UI_YES" ? "Ja" : code))).toBe("2. Ja");
  });

  it("has its name translated", () => {
    const { t } = getUiTexts();
    const text = (key: string) => ({ "Not yet": "Noch offen", "Not at all": "Nie" })[key];
    expect(variantsOf("days").map((v) => variantLabel(v, t, text))).toEqual([
      "1. Date",
      "2. Noch offen",
      "3. Nie",
    ]);
  });

  it("is found by its value, also where the value fits another variant", () => {
    const at = (path: string, value: unknown) => detectUnionVariant(value, variantsOf(path));
    expect(at("several", "not_yet")).toBe(1);
    expect(at("several", "never")).toBe(2);
    expect(at("several", "2026-05-01")).toBe(0);
    expect(at("text", "none")).toBe(1);
    expect(at("text", "non")).toBe(0);
    expect(at("limit", 0)).toBe(2);
    expect(at("limit", undefined)).toBe(0);
  });

  it("is what a new form starts with when it is the first", () => {
    expect((createFormData(FixedValuesForm).value as { wordFirst: unknown }).wordFirst).toBe(
      "none",
    );
  });

  it("cannot be left empty: no required mark", () => {
    const required = (i: number) =>
      isFieldRequired(fieldOf("day"), { variant: variantsOf("day")[i]!.itemField });
    expect([required(0), required(1)]).toEqual([true, false]);
  });
});
