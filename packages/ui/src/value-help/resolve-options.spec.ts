import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import { OptionsForm } from "../__tests__/fixtures/choices.as";
import { UI_FORM_OPTIONS } from "../shared/annotation-keys";
import { optionValue } from "../table/value-kind";
import {
  groupOptions,
  optDescription,
  optKey,
  optLabel,
  optionLabel,
  parseStaticOptions,
  resolveOptions,
} from "./resolve-options";

// ── Helpers ──────────────────────────────────────────────────

function literal(value: string) {
  return defineAnnotatedType().designType("string").value(value).$type;
}

// ── Tests ────────────────────────────────────────────────────

describe("optKey", () => {
  it("returns string as-is", () => {
    expect(optKey("foo")).toBe("foo");
  });

  it("returns .key from object", () => {
    expect(optKey({ key: "k", label: "L" })).toBe("k");
  });
});

describe("optLabel", () => {
  it("returns string as-is", () => {
    expect(optLabel("foo")).toBe("foo");
  });

  it("returns .label from object", () => {
    expect(optLabel({ key: "k", label: "L" })).toBe("L");
  });
});

describe("optDescription", () => {
  it("returns .description from object, undefined without one", () => {
    expect(optDescription({ key: "k", label: "L", description: "D" })).toBe("D");
    expect(optDescription({ key: "k", label: "L", description: "" })).toBeUndefined();
    expect(optDescription({ key: "k", label: "L" })).toBeUndefined();
    expect(optDescription("foo")).toBeUndefined();
  });
});

describe("groupOptions", () => {
  const option = (key: string, group?: string) => ({ key, label: key, ...(group && { group }) });

  it("is one part without a group, none for an empty list", () => {
    const options = ["a", option("b"), { key: "c", label: "c", group: "" }];
    expect(groupOptions(options)).toEqual([{ options }]);
    expect(groupOptions([])).toEqual([]);
    expect(groupOptions(undefined)).toEqual([]);
  });

  it("brings a group together where its first option stands, the others stay in place", () => {
    const options = [
      "first",
      option("1", "B"),
      option("2", "A"),
      "between",
      option("3", "B"),
      option("last"),
      option("4", "A"),
    ];
    expect(groupOptions(options)).toEqual([
      { options: ["first"] },
      { group: "B", options: [options[1], options[4]] },
      { group: "A", options: [options[2], options[6]] },
      { options: ["between", options[5]] },
    ]);
    // The options themselves, not copies.
    expect(groupOptions(options)[1]!.options[0]).toBe(options[1]);
  });
});

describe("parseStaticOptions", () => {
  it("wraps single string into array", () => {
    expect(parseStaticOptions("foo")).toEqual(["foo"]);
  });

  it("passes array of strings through", () => {
    expect(parseStaticOptions(["a", "b"])).toEqual(["a", "b"]);
  });

  it("converts {label, value} objects to {key, label}", () => {
    const raw = [
      { label: "United States", value: "us" },
      { label: "Canada", value: "ca" },
    ];
    expect(parseStaticOptions(raw)).toEqual([
      { key: "us", label: "United States" },
      { key: "ca", label: "Canada" },
    ]);
  });

  it("returns label as string when no value is provided", () => {
    expect(parseStaticOptions([{ label: "Option A" }])).toEqual(["Option A"]);
  });

  // WHY: a field without the annotation got one option, "undefined".
  it("gives no options for no value", () => {
    expect([parseStaticOptions(undefined), parseStaticOptions(null)]).toEqual([[], []]);
  });

  it("converts non-string primitives to strings", () => {
    expect(parseStaticOptions([42, true])).toEqual(["42", "true"]);
  });
});

describe("resolveOptions", () => {
  it("returns parsed @ui.form.options when annotation exists", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    prop.metadata.set(
      UI_FORM_OPTIONS as keyof AtscriptMetadata,
      [
        { label: "Yes", value: "y" },
        { label: "No", value: "n" },
      ] as never,
    );

    const result = resolveOptions(prop, {});
    expect(result).toEqual([
      { key: "y", label: "Yes" },
      { key: "n", label: "No" },
    ]);
  });

  it("falls back to literal union extraction when no annotation", () => {
    const union = defineAnnotatedType("union").item(literal("a")).item(literal("b")).$type;

    const result = resolveOptions(union, {});
    expect(result).toEqual([
      { key: "a", label: "a", value: "a" },
      { key: "b", label: "b", value: "b" },
    ]);
  });

  it("@ui.form.options wins over literal union extraction", () => {
    const union = defineAnnotatedType("union").item(literal("a")).item(literal("b")).$type;
    union.metadata.set(
      UI_FORM_OPTIONS as keyof AtscriptMetadata,
      [{ label: "Alpha", value: "a" }] as never,
    );

    const result = resolveOptions(union, {});
    expect(result).toEqual([{ key: "a", label: "Alpha" }]);
  });

  it("returns undefined for non-union with no annotation", () => {
    const prop = defineAnnotatedType().designType("string").$type;
    expect(resolveOptions(prop, {})).toBeUndefined();
  });
});

describe("optionLabel", () => {
  const column = {
    options: [
      { key: "open", label: "Open" },
      { key: "1", label: "One" },
      { key: "true", label: "Yes" },
    ],
  };

  it("finds the label by the string form of a string, number or boolean", () => {
    expect(optionLabel(column, "open")).toBe("Open");
    expect(optionLabel(column, 1)).toBe("One");
    expect(optionLabel(column, true)).toBe("Yes");
  });

  it("is undefined for an unknown value, a non-scalar, or a column without options", () => {
    expect(optionLabel(column, "nope")).toBeUndefined();
    expect(optionLabel(column, { a: 1 })).toBeUndefined();
    expect(optionLabel(column, null)).toBeUndefined();
    expect(optionLabel({}, "open")).toBeUndefined();
    expect(optionLabel({ options: [] }, "open")).toBeUndefined();
  });
});

describe("resolveOptions — @ui.literalLabel on an array of a literal union", () => {
  const propsOf = async () => {
    const { Ticket } = await import("../__tests__/fixtures/value-help-binding.as");
    return (Ticket.type as unknown as { props: Map<string, never> }).props;
  };

  it("the array prop's own label wins over the element type's", async () => {
    const props = await propsOf();
    expect(
      resolveOptions(props.get("statuses")!, {})?.map((o) => [optKey(o), optLabel(o)]),
    ).toEqual([
      ["open", "Open"],
      ["in_progress", "In progress"],
      ["closed", "Finished"],
    ]);
  });

  it("without a prop label the element type's labels apply", async () => {
    const props = await propsOf();
    expect(
      resolveOptions(props.get("plainStatuses")!, {})?.map((o) => [optKey(o), optLabel(o)]),
    ).toEqual([
      ["open", "Open"],
      ["in_progress", "In progress"],
      ["closed", "closed"],
    ]);
  });
});

describe("resolveOptions — a boolean field", () => {
  it("is the two values with their labels (Yes / No unless @ui.literalLabel says otherwise)", () => {
    const flag = defineAnnotatedType().designType("boolean").$type;
    expect(resolveOptions(flag, {})).toEqual([
      { key: "true", label: "Yes", value: true },
      { key: "false", label: "No", value: false },
    ]);
    flag.metadata.set("ui.literalLabel", [{ value: "true", label: "Active" }] as never);
    expect(resolveOptions(flag, {})?.map(optLabel)).toEqual(["Active", "No"]);
  });
});

// WHY: the options of a number stored texts, and the submit refused them.
describe("the values of options, in the type of the field", () => {
  const { props } = OptionsForm.type;

  it.each([
    ["rating", [1, 0.5]],
    ["rounds", [1]],
    ["sizes", [7]],
    ["level", [1, "x"]],
    ["active", [true]],
    ["price", ["1"]],
    ["code", ["1"]],
    ["either", ["1"]],
    ["wrong", ["many"]],
  ] as const)("%s", (name, values) => {
    expect(resolveOptions(props.get(name)!, {})!.map(optionValue)).toEqual(values);
  });

  it("keeps the labels, and a value an option has", () => {
    const rating = props.get("rating")!;
    expect(resolveOptions(rating, {})![0]).toEqual({ key: "1", label: "One", value: 1 });
    expect(resolveOptions(props.get("sizes")!, {})![0]).toEqual({ key: "7", label: "7", value: 7 });
  });
});
