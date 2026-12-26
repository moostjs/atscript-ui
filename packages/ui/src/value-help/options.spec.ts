import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import {
  VALUE_HELP_OPTIONS_CAP,
  listsDictionary,
  valueHelpDropdown,
  valueHelpOptions,
  valueHelpRowText,
  valuePickerMode,
} from "./options";
import { valueHelpKey } from "./extract-ref";
import type { ResolvedValueHelp } from "./resolve";
import type { ColumnDef } from "../table/types";

const resolved = (over: Partial<ResolvedValueHelp> = {}): ResolvedValueHelp => ({
  url: "/cities",
  primaryKeys: ["id"],
  labelField: "name",
  descrField: undefined,
  attrFields: [],
  filterableFields: [],
  sortableFields: [],
  searchable: false,
  targetType: undefined as never,
  ...over,
});

describe("valueHelpOptions", () => {
  it("the committed value, the label (else the key) and the description", () => {
    const rows = [
      { id: 1, code: "BER", name: "Berlin", note: "capital" },
      { id: 2, code: "BON", name: "" },
    ];
    expect(
      valueHelpOptions(rows, resolved({ descrField: "note" }), { targetField: "code" }),
    ).toEqual([
      { key: "BER", label: "Berlin — capital", value: "BER" },
      { key: "BON", label: "BON", value: "BON" },
    ]);
    expect(valueHelpOptions(rows, resolved(), { targetField: "id" })[0]).toEqual({
      key: "1",
      label: "Berlin",
      value: 1,
    });
  });
});

describe("valueHelpRowText (since 0.1.207)", () => {
  it("reads a row's text and description", () => {
    const r = resolved({ descrField: "descr" });
    expect(valueHelpRowText(r, { code: "BER", name: "Berlin", descr: "" })).toEqual({
      label: "Berlin",
      descr: undefined,
    });
    expect(valueHelpRowText(r, { code: 1, name: 7, descr: "Capital" })).toEqual({
      label: "7",
      descr: "Capital",
    });
  });
});

describe("valueHelpDropdown (since 0.1.207)", () => {
  it("lists a read that fits the cap as options", () => {
    const rows = [
      { code: "BER", name: "Berlin" },
      { code: "LYO", name: "" },
    ];
    expect(valueHelpDropdown(rows, resolved(), { targetField: "code" })).toEqual([
      { key: "BER", label: "Berlin", value: "BER" },
      { key: "LYO", label: "LYO", value: "LYO" },
    ]);
  });

  it("a read over the cap is no dropdown: the field keeps its picker", () => {
    const rows = Array.from({ length: VALUE_HELP_OPTIONS_CAP + 1 }, (_, i) => ({ code: i }));
    expect(valueHelpDropdown(rows, resolved(), { targetField: "code" })).toBeUndefined();
    expect(valueHelpDropdown(rows.slice(1), resolved(), { targetField: "code" })).toHaveLength(
      VALUE_HELP_OPTIONS_CAP,
    );
  });
});

describe("listsDictionary (since 0.1.207)", () => {
  const info = { url: "/cities", targetField: "code" };
  const plain = defineAnnotatedType().designType("string").$type;
  const withOptions = defineAnnotatedType()
    .designType("string")
    .annotate("ui.form.options" as never, [{ label: "A" }] as never).$type;

  it("a bound select or radio field with no options of its own", () => {
    expect(listsDictionary({ valueHelpInfo: info, type: "select", prop: plain })).toBe(true);
    expect(listsDictionary({ valueHelpInfo: info, type: "radio", prop: plain })).toBe(true);
    expect(listsDictionary({ valueHelpInfo: info, type: "select", prop: withOptions })).toBe(false);
    expect(listsDictionary({ valueHelpInfo: info, type: "ref", prop: plain })).toBe(false);
    expect(listsDictionary({ type: "select", prop: plain })).toBe(false);
  });

  it("a bound select column with no options", () => {
    expect(listsDictionary({ valueHelpInfo: info, type: "select" })).toBe(true);
    expect(
      listsDictionary({ valueHelpInfo: info, type: "select", options: [{ key: "a", label: "A" }] }),
    ).toBe(false);
  });
});

const col = (over: Record<string, unknown> = {}) => ({ filterable: true, ...over });

describe("valuePickerMode (since 0.1.208)", () => {
  const options = [{ key: "bug", label: "Bug" }];
  const info = { url: "/countries", targetField: "code" };

  it("a dictionary, else options, else distinct values; none without a source", () => {
    expect(valuePickerMode(col({ valueHelpInfo: info, options }))).toBe("dictionary");
    expect(valuePickerMode(col({ options, distinct: { url: "/t", field: "f" } }))).toBe("options");
    expect(valuePickerMode(col({ distinct: { url: "/t", field: "f" } }))).toBe("distinct");
    expect(valuePickerMode(col())).toBeUndefined();
    expect(valuePickerMode(col({ options: [] }))).toBeUndefined();
  });

  it("a declined dictionary gives way to the next source, or to typed conditions", () => {
    const declined = new Set([valueHelpKey(info)]);
    expect(valuePickerMode(col({ valueHelpInfo: info }), declined)).toBeUndefined();
    expect(valuePickerMode(col({ valueHelpInfo: info, options }), declined)).toBe("options");
    expect(valuePickerMode(col({ valueHelpInfo: { ...info, targetField: "id" } }), declined)).toBe(
      "dictionary",
    );
  });

  // WHY: a day picked on a column of moments goes out as `$gte` and `$lt`, and the service refuses it.
  it("a column of moments needs ranges as well, a column of days does not", () => {
    const distinct = { url: "/t", field: "f" };
    const mode = (over: Partial<ColumnDef>, ...filterOps: string[]) =>
      valuePickerMode(col({ distinct, filterOps, ...over }));
    const moments: Partial<ColumnDef>[] = [
      { type: "text", valueKind: "isoDate" },
      { type: "datetime", valueKind: "timestamp" },
      { type: "date", valueKind: "string" },
      { type: "date", valueKind: "number" },
    ];
    for (const column of moments) {
      expect(mode(column, "$eq", "$in")).toBeUndefined();
      expect(mode(column, "$eq", "$gte", "$lt")).toBe("distinct");
      expect(valuePickerMode(col({ distinct, ...column }))).toBe("distinct");
    }
    expect(mode({ type: "date", valueKind: "date" }, "$eq")).toBe("distinct");
    // Shown as a plain number, it is one.
    expect(mode({ type: "number", valueKind: "timestamp" }, "$eq")).toBe("distinct");
  });

  it("only on a column the server filters by value with $eq (what a pick sends)", () => {
    expect(valuePickerMode(col({ options, filterOps: ["$eq", "$in"] }))).toBe("options");
    // existence-only (JSON storage): eq is a 400
    expect(valuePickerMode(col({ options, filterable: false, filterOps: ["$exists"] }))).toBe(
      undefined,
    );
    expect(valuePickerMode(col({ options, filterOps: ["$in", "$gt", "$lt"] }))).toBeUndefined();
  });
});
