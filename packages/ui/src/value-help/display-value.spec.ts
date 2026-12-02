import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it, vi } from "vitest";
import { codeOf } from "../shared/value-label";
import { displayValue } from "./display-value";
import type { ResolvedValueHelp } from "./resolve";
import { valueHelpColumns } from "./source";

const t = (code: string) => (code === "UI_YES" ? "Ja" : "Nein");
const dict = () => ({ text: "Berlin", arrangement: "textKey" as const });

describe("codeOf", () => {
  it("is a non-empty string or a finite number, written out", () => {
    expect(codeOf("BER")).toBe("BER");
    expect(codeOf(7)).toBe("7");
    expect(codeOf("")).toBeUndefined();
    expect(codeOf(Number.NaN)).toBeUndefined();
    expect(codeOf(true)).toBeUndefined();
    expect(codeOf({})).toBeUndefined();
    expect(codeOf(null)).toBeUndefined();
  });
});

describe("displayValue: one rule, one order (since 0.1.207)", () => {
  it("an option's label first — no sibling or dictionary read", () => {
    const valueText = vi.fn(dict);
    const holder = { options: [{ key: "BER", label: "Capital" }] };
    expect(
      displayValue(holder, "BER", {
        siblingText: { text: "Local", arrangement: "text" },
        valueText,
      }),
    ).toBe("Capital");
    expect(valueText).not.toHaveBeenCalled();
  });

  it("Yes / No for a boolean without an option", () => {
    expect(displayValue({}, true, { t })).toBe("Ja");
    expect(displayValue({}, false, { t })).toBe("Nein");
    expect(displayValue({ options: [{ key: "true", label: "On" }] }, true, { t })).toBe("On");
  });

  it("a code with its sibling's text, which wins over the dictionary even when empty", () => {
    const valueText = vi.fn(dict);
    expect(
      displayValue({}, "BER", {
        siblingText: { text: "Local", arrangement: "keyText" },
        valueText,
      }),
    ).toBe("BER (Local)");
    expect(
      displayValue({}, "BER", { siblingText: { text: "", arrangement: "textKey" }, valueText }),
    ).toBe("BER");
    expect(valueText).not.toHaveBeenCalled();
  });

  it("else its dictionary's text, around the code as the caller writes it", () => {
    expect(displayValue({}, "BER", { valueText: dict })).toBe("Berlin (BER)");
    expect(displayValue({}, 1234, { valueText: dict, keyText: "1,234" })).toBe("Berlin (1,234)");
  });

  it("undefined when nothing applies: the value shows as itself", () => {
    expect(displayValue({}, "BER")).toBeUndefined();
    expect(displayValue({}, "BER", { valueText: () => undefined })).toBeUndefined();
    expect(displayValue({}, null, { valueText: dict })).toBeUndefined();
    expect(displayValue({}, "", { valueText: dict })).toBeUndefined();
    expect(displayValue({}, { a: 1 }, { valueText: dict })).toBeUndefined();
  });
});

const resolved = {
  url: "/cities",
  primaryKeys: ["code"],
  labelField: "name",
  descrField: "descr",
  attrFields: ["country"],
  filterableFields: [],
  sortableFields: [],
  searchable: false,
  targetType: defineAnnotatedType("object").$type,
} as ResolvedValueHelp;
const cols = (...paths: string[]) => paths.map((path) => ({ path }));

describe("valueHelpColumns: one rule for every picker table (since 0.1.207)", () => {
  const available = cols("code", "name", "descr", "country", "population");

  it("the binding's columns, in its order", () => {
    expect(
      valueHelpColumns(resolved, { columns: ["country", "code", "gone"] }, available).map(
        (c) => c.path,
      ),
    ).toEqual(["country", "code"]);
  });

  it("else the dictionary view without the pinned fields, in the table's order", () => {
    expect(
      valueHelpColumns(resolved, { pinned: ["country"] }, available).map((c) => c.path),
    ).toEqual(["code", "name", "descr"]);
  });
});
