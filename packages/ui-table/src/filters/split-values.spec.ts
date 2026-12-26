import type { ColumnDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { splitFilterValues } from "./split-values";

const column = (over: Partial<ColumnDef> = {}): ColumnDef => ({
  path: "x",
  label: "X",
  type: "text",
  sortable: true,
  filterable: true,
  nullable: false,
  order: 0,
  valueKind: "string",
  ...over,
});
const text = column();
const id = column({ type: "number", valueKind: "integer" });
const number = column({ type: "number", valueKind: "number" });
const long = column({ type: "number", valueKind: "long" });
const decimal = column({ type: "number", valueKind: "decimal" });
const cents = column({ type: "number", valueKind: "integer", minor: true, minorDigits: 2 });
const date = column({ type: "date", valueKind: "date" });
const active = column({ type: "boolean", valueKind: "boolean" });
const status = column({
  type: "enum",
  options: [
    { key: "open", label: "Open" },
    { key: "paid", label: "Paid" },
    { key: "full", label: "Paid in full" },
  ],
});
const city = column({ type: "ref" });
const customer = column({ type: "ref", valueKind: "integer" });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid = column({
  format: { read: (raw) => (UUID.test(raw.trim()) ? raw.trim() : undefined) },
});
const [A, B] = ["1", "2"].map((n) => `5a1ad000-0000-4000-8000-00000000000${n}`);

const split = (raw: string, of: ColumnDef, locale = "en") => splitFilterValues(raw, of, locale);
const values = (raw: string, of: ColumnDef, locale = "en") => split(raw, of, locale)?.values;

describe("cells of a spreadsheet", () => {
  it.each([
    ["a column", "A1\r\nB2\r\nC3\r\n"],
    ["a row, with the line break at its end", "A1\tB2\tC3\n"],
    ["a row", "A1\tB2\tC3"],
    ["a block", "A1\tB2\nC3\t\n\n"],
  ])("%s: each cell is a value of a text column", (_, raw) => {
    expect(split(raw, text)).toEqual({ values: ["A1", "B2", "C3"], rest: [], duplicates: 0 });
  });

  it("each cell is a value of a number column, also grouped", () => {
    expect(values("101\t102\t103\n", id)).toEqual([101, 102, 103]);
    expect(values("101\t1\n102\t2\n103\t3\n", id)).toEqual([101, 1, 102, 2, 103, 3]);
    expect(values("1,234\n5,678\n", id)).toEqual([1234, 5678]);
  });

  it("one cell is one value", () => {
    for (const raw of ["A1\n", "New York\r\n", "A, B\n", "A1\t\n"]) {
      expect(split(raw, text)).toBeUndefined();
    }
    expect(split("101\n", id)).toBeUndefined();
    expect(values("1,234\n", id)).toEqual([1234]);
    expect(values("1.234\n", id, "de")).toEqual([1234]);
    expect(values("101, 102\n", id)).toEqual([101, 102]);
  });

  it("commas, semicolons and spaces belong to the cell of a text", () => {
    expect(values("Smith, John\nDoe; Jane", text)).toEqual(["Smith, John", "Doe; Jane"]);
  });

  it("a cell in quotes keeps its line breaks, tabs and quotes", () => {
    expect(values('"a ""b""\nc"\t"d\te"\nf', text)).toEqual(['a "b"\nc', "d\te", "f"]);
    expect(values('"Best" Inc\n"open', text)).toEqual(['"Best" Inc', '"open']);
    expect(split('"a\nb"\n', text)).toBeUndefined();
  });

  it("a header, or a column of names beside numbers, is left over", () => {
    expect(split("Id\tName\n101\tAnn\n102\tBen\n", id)).toEqual({
      values: [101, 102],
      rest: ["Id", "Name", "Ann", "Ben"],
      duplicates: 0,
    });
    expect(split("Ann\nBen", id)).toEqual({ values: [], rest: ["Ann", "Ben"], duplicates: 0 });
  });

  it("counts what is there twice", () => {
    expect(split("7\n8\n7\n7", id)).toEqual({ values: [7, 8], rest: [], duplicates: 2 });
  });
});

describe("a text without cells", () => {
  it("a text column splits at semicolons only", () => {
    expect(values("A1; B2; C3", text)).toEqual(["A1", "B2", "C3"]);
    expect(values('"a;b";c;', text)).toEqual(["a;b", "c"]);
    for (const raw of ["A1 B2 C3", "A1, B2", "New York", "Smith, John", "A1;", " ", ""]) {
      expect(split(raw, text)).toBeUndefined();
    }
  });

  it.each(["101; 102; 103", "101, 102, 103", "101,102,103", "101 102  103"])(
    "a number column splits %s",
    (raw) => {
      expect(values(raw, id)).toEqual([101, 102, 103]);
      expect(values(raw, number)).toEqual([101, 102, 103]);
      expect(values(raw, long)).toEqual(["101", "102", "103"]);
    },
  );

  it("the strongest separator splits alone", () => {
    expect(split("1, 2; 3", id)).toEqual({ values: [3], rest: ["1, 2"], duplicates: 0 });
  });

  it("UUIDs, dates, yes and no, references", () => {
    expect(values(`${A} ${B}`, uuid)).toEqual([A, B]);
    expect(values("2026-10-05, 2026-10-06", date)).toEqual(["2026-10-05", "2026-10-06"]);
    expect(split("2026-10-05 05/10/2026", date)?.rest).toEqual(["05/10/2026"]);
    expect(values("true false", active)).toEqual([true, false]);
    expect(values("BER HAM", city)).toEqual(["BER", "HAM"]);
    expect(values("7 8", customer)).toEqual([7, 8]);
  });

  it("options by label or key", () => {
    expect(values("Paid, Open", status)).toEqual(["paid", "open"]);
    expect(values("paid open", status)).toEqual(["paid", "open"]);
    expect(split("Paid in full", status)).toBeUndefined();
    expect(split("Open, Paied", status)).toEqual({
      values: ["open"],
      rest: ["Paied"],
      duplicates: 0,
    });
  });

  it("is one value when nothing fits, or it is a condition", () => {
    for (const raw of ["abc", "abc def", "101", ">=100", "10...100", "<empty>"]) {
      expect(split(raw, id)).toBeUndefined();
    }
    for (const raw of ["*a; b*", "/a;b/", "!=a;b"]) expect(split(raw, text)).toBeUndefined();
    expect(split("in part", status)).toBeUndefined();
    expect(split("1; 2", column({ filterable: false, filterOps: ["$exists"] }))).toBeUndefined();
  });
});

describe("numbers in the language of the user", () => {
  it("a number with separators is one", () => {
    expect(values("1,234.56", decimal)).toEqual(["1234.56"]);
    expect(values("1,234.56", number)).toEqual([1234.56]);
    expect(values("1.234,56", decimal, "de")).toEqual(["1234.56"]);
    expect(values("19,99", cents, "nl")).toEqual([1999]);
    expect(values("1,234", cents)).toEqual([123400]);
    expect(values("1 234,56", decimal, "fr")).toEqual(["1234.56"]);
    expect(split("12.50", decimal, "de")).toBeUndefined();
  });

  it("thousands alone are a list of whole numbers", () => {
    expect(values("101,102", id)).toEqual([101, 102]);
    expect(values("101 102", id, "fr")).toEqual([101, 102]);
    expect(values("101 102 103", decimal)).toEqual(["101", "102", "103"]);
    expect(values("5 600.5", decimal)).toEqual(["5", "600.5"]);
  });

  it("a list of numbers with commas in them", () => {
    expect(values("19,99 20,00", cents, "nl")).toEqual([1999, 2000]);
    expect(values("1,234.56, 2,000.00", cents)).toEqual([123456, 200000]);
    expect(values("19.99, 20.00", cents)).toEqual([1999, 2000]);
    expect(values("1.234; 12.50; 3,5", decimal, "de")).toEqual(["1234", "12.50", "3.5"]);
    expect(split("12 5; 7", id)).toEqual({ values: [7], rest: ["12 5"], duplicates: 0 });
    expect(split("19.999; 5", cents)).toEqual({ values: [500], rest: ["19.999"], duplicates: 0 });
  });
});
