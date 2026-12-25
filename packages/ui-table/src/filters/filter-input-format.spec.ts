import { describe, expect, it } from "vitest";
import {
  parseColumnFilterInput,
  parseFilterInput,
  formatFilterCondition,
} from "./filter-input-format";

describe("parseFilterInput", () => {
  // ── Null / not-null literals ───────────────────────────────
  it("parses <empty> as null", () => {
    expect(parseFilterInput("<empty>", "text")).toEqual({ type: "null", value: [] });
    expect(parseFilterInput("<EMPTY>", "number")).toEqual({ type: "null", value: [] });
    expect(parseFilterInput("<Empty>", "date")).toEqual({ type: "null", value: [] });
  });

  it("parses !<empty> as notNull", () => {
    expect(parseFilterInput("!<empty>", "text")).toEqual({ type: "notNull", value: [] });
    expect(parseFilterInput("!<EMPTY>", "number")).toEqual({ type: "notNull", value: [] });
  });

  // ── Regex ──────────────────────────────────────────────────
  it("parses /pattern/ as regex on text", () => {
    expect(parseFilterInput("/^[A-Z]/", "text")).toEqual({ type: "regex", value: ["^[A-Z]"] });
  });

  it("returns undefined for regex on number column", () => {
    expect(parseFilterInput("/pattern/", "number")).toBeUndefined();
  });

  it("treats // as default (not regex) since pattern is empty", () => {
    // "//" is only 2 chars, regex needs >= 3 (/x/), so falls through to default
    expect(parseFilterInput("//", "text")).toEqual({ type: "contains", value: ["//"] });
  });

  // ── Between ────────────────────────────────────────────────
  it("parses lo...hi as between on number", () => {
    expect(parseFilterInput("10...20", "number")).toEqual({ type: "bw", value: [10, 20] });
  });

  it("parses between on text", () => {
    expect(parseFilterInput("A...Z", "text")).toEqual({ type: "bw", value: ["A", "Z"] });
  });

  it("parses between on date", () => {
    expect(parseFilterInput("2024-01-01...2024-12-31", "date")).toEqual({
      type: "bw",
      value: ["2024-01-01", "2024-12-31"],
    });
  });

  it("parses between with negative numbers", () => {
    expect(parseFilterInput("-10...20", "number")).toEqual({ type: "bw", value: [-10, 20] });
  });

  it("returns undefined for between missing right side", () => {
    expect(parseFilterInput("10...", "number")).toBeUndefined();
  });

  it("returns undefined for between missing left side", () => {
    expect(parseFilterInput("...20", "number")).toBeUndefined();
  });

  // ── Prefix operators ───────────────────────────────────────
  it("parses != as ne", () => {
    expect(parseFilterInput("!=deleted", "text")).toEqual({ type: "ne", value: ["deleted"] });
  });

  it("parses != on number", () => {
    expect(parseFilterInput("!=5", "number")).toEqual({ type: "ne", value: [5] });
  });

  it("parses >= as gte", () => {
    expect(parseFilterInput(">=50", "number")).toEqual({ type: "gte", value: [50] });
  });

  it("parses <= as lte", () => {
    expect(parseFilterInput("<=500", "number")).toEqual({ type: "lte", value: [500] });
  });

  it("parses > as gt", () => {
    expect(parseFilterInput(">50", "number")).toEqual({ type: "gt", value: [50] });
  });

  it("parses < as lt", () => {
    expect(parseFilterInput("<100", "number")).toEqual({ type: "lt", value: [100] });
  });

  it("parses = as eq", () => {
    expect(parseFilterInput("=exact", "text")).toEqual({ type: "eq", value: ["exact"] });
  });

  it("parses = on number", () => {
    expect(parseFilterInput("=42", "number")).toEqual({ type: "eq", value: [42] });
  });

  it("returns undefined for gt/lt on text (not available)", () => {
    expect(parseFilterInput(">50", "text")).toBeUndefined();
    expect(parseFilterInput("<50", "text")).toBeUndefined();
    expect(parseFilterInput(">=50", "text")).toBeUndefined();
    expect(parseFilterInput("<=50", "text")).toBeUndefined();
  });

  it("returns undefined for > with non-number on number column", () => {
    expect(parseFilterInput(">abc", "number")).toBeUndefined();
  });

  // ── Wildcards ──────────────────────────────────────────────
  it("parses *text* as contains", () => {
    expect(parseFilterInput("*hello*", "text")).toEqual({ type: "contains", value: ["hello"] });
  });

  it("parses text* as starts", () => {
    expect(parseFilterInput("hello*", "text")).toEqual({ type: "starts", value: ["hello"] });
  });

  it("parses *text as ends", () => {
    expect(parseFilterInput("*hello", "text")).toEqual({ type: "ends", value: ["hello"] });
  });

  it("returns undefined for wildcards on number column", () => {
    expect(parseFilterInput("*50*", "number")).toBeUndefined();
    expect(parseFilterInput("50*", "number")).toBeUndefined();
    expect(parseFilterInput("*50", "number")).toBeUndefined();
  });

  // ── Defaults ───────────────────────────────────────────────
  it("defaults to contains for text", () => {
    expect(parseFilterInput("hello", "text")).toEqual({ type: "contains", value: ["hello"] });
  });

  it("defaults to contains for enum", () => {
    expect(parseFilterInput("active", "enum")).toEqual({ type: "contains", value: ["active"] });
  });

  it("defaults to contains for ref", () => {
    expect(parseFilterInput("john", "ref")).toEqual({ type: "contains", value: ["john"] });
  });

  it("defaults to eq for number", () => {
    expect(parseFilterInput("42", "number")).toEqual({ type: "eq", value: [42] });
  });

  it("defaults to eq for date", () => {
    expect(parseFilterInput("2024-01-15", "date")).toEqual({ type: "eq", value: ["2024-01-15"] });
  });

  it("defaults to eq for boolean and parses the true/false vocabulary", () => {
    expect(parseFilterInput("true", "boolean")).toEqual({ type: "eq", value: [true] });
    expect(parseFilterInput("false", "boolean")).toEqual({ type: "eq", value: [false] });
    expect(parseFilterInput("TRUE", "boolean")).toEqual({ type: "eq", value: [true] });
    expect(parseFilterInput(" False ", "boolean")).toEqual({ type: "eq", value: [false] });
    expect(parseFilterInput("!=true", "boolean")).toEqual({ type: "ne", value: [true] });
  });

  it("rejects non-vocabulary boolean input — the server only takes true / false", () => {
    expect(parseFilterInput("yes", "boolean")).toBeUndefined();
  });

  it("round-trips a parsed boolean through formatFilterCondition", () => {
    for (const text of ["true", "false"]) {
      const cond = parseFilterInput(text, "boolean")!;
      expect(formatFilterCondition(cond)).toBe(text);
    }
  });

  // ── Edge cases ─────────────────────────────────────────────
  it("returns undefined for empty string", () => {
    expect(parseFilterInput("", "text")).toBeUndefined();
  });

  it("returns undefined for whitespace only", () => {
    expect(parseFilterInput("   ", "text")).toBeUndefined();
  });

  it("trims whitespace around input", () => {
    expect(parseFilterInput("  >50  ", "number")).toEqual({ type: "gt", value: [50] });
  });

  it("trims whitespace after operator", () => {
    expect(parseFilterInput(">  50", "number")).toEqual({ type: "gt", value: [50] });
  });

  it("returns undefined for invalid number default", () => {
    expect(parseFilterInput("abc", "number")).toBeUndefined();
  });

  it("handles decimal numbers", () => {
    expect(parseFilterInput("3.14", "number")).toEqual({ type: "eq", value: [3.14] });
    expect(parseFilterInput(">3.14", "number")).toEqual({ type: "gt", value: [3.14] });
  });

  it("handles negative numbers", () => {
    expect(parseFilterInput("-5", "number")).toEqual({ type: "eq", value: [-5] });
    expect(parseFilterInput(">-5", "number")).toEqual({ type: "gt", value: [-5] });
  });

  it("does not confuse < prefix with <empty>", () => {
    expect(parseFilterInput("<100", "number")).toEqual({ type: "lt", value: [100] });
    expect(parseFilterInput("<empty>", "number")).toEqual({ type: "null", value: [] });
  });
});

describe("formatFilterCondition", () => {
  it("formats eq as bare value", () => {
    expect(formatFilterCondition({ type: "eq", value: [42] })).toBe("42");
    expect(formatFilterCondition({ type: "eq", value: ["hello"] })).toBe("hello");
  });

  it("formats ne with != prefix", () => {
    expect(formatFilterCondition({ type: "ne", value: ["deleted"] })).toBe("!=deleted");
  });

  it("formats gt with > prefix", () => {
    expect(formatFilterCondition({ type: "gt", value: [50] })).toBe(">50");
  });

  it("formats gte with >= prefix", () => {
    expect(formatFilterCondition({ type: "gte", value: [50] })).toBe(">=50");
  });

  it("formats lt with < prefix", () => {
    expect(formatFilterCondition({ type: "lt", value: [100] })).toBe("<100");
  });

  it("formats lte with <= prefix", () => {
    expect(formatFilterCondition({ type: "lte", value: [500] })).toBe("<=500");
  });

  it("formats contains with * wrapping", () => {
    expect(formatFilterCondition({ type: "contains", value: ["hello"] })).toBe("*hello*");
  });

  it("formats starts with trailing *", () => {
    expect(formatFilterCondition({ type: "starts", value: ["hello"] })).toBe("hello*");
  });

  it("formats ends with leading *", () => {
    expect(formatFilterCondition({ type: "ends", value: ["hello"] })).toBe("*hello");
  });

  it("formats bw with ... separator", () => {
    expect(formatFilterCondition({ type: "bw", value: [10, 20] })).toBe("10...20");
  });

  it("formats null as <empty>", () => {
    expect(formatFilterCondition({ type: "null", value: [] })).toBe("<empty>");
  });

  it("formats notNull as !<empty>", () => {
    expect(formatFilterCondition({ type: "notNull", value: [] })).toBe("!<empty>");
  });

  it("formats regex with / wrapping", () => {
    expect(formatFilterCondition({ type: "regex", value: ["^[A-Z]"] })).toBe("/^[A-Z]/");
  });
});

describe("round-trip: format(parse(x)) ≈ x", () => {
  const cases: [string, string, "text" | "number"][] = [
    ["*hello*", "*hello*", "text"],
    ["hello*", "hello*", "text"],
    ["*hello", "*hello", "text"],
    ["!=deleted", "!=deleted", "text"],
    [">50", ">50", "number"],
    [">=50", ">=50", "number"],
    ["<100", "<100", "number"],
    ["<=500", "<=500", "number"],
    ["10...20", "10...20", "number"],
    ["<empty>", "<empty>", "text"],
    ["!<empty>", "!<empty>", "text"],
    ["/^test/", "/^test/", "text"],
    ["=exact", "exact", "text"], // eq formats without = prefix
    ["42", "42", "number"],
  ];

  for (const [input, expected, colType] of cases) {
    it(`${colType}: "${input}" → "${expected}"`, () => {
      const parsed = parseFilterInput(input, colType);
      expect(parsed).toBeDefined();
      expect(formatFilterCondition(parsed!)).toBe(expected);
    });
  }
});

describe("parseColumnFilterInput — storage-aware values (0.1.148)", () => {
  const ts = {
    type: "datetime",
    valueKind: "timestamp",
    nullable: true,
    filterable: true,
  } as never;

  it("a timestamp column takes the temporal grammar, default operator eq", () => {
    expect(parseColumnFilterInput("2026-10-05", ts)).toEqual({ type: "eq", value: ["2026-10-05"] });
    expect(parseColumnFilterInput(">=2026-01-01", ts)).toEqual({
      type: "gte",
      value: ["2026-01-01"],
    });
    expect(parseColumnFilterInput("today-6...today", ts)).toEqual({
      type: "bw",
      value: ["today-6", "today"],
    });
    expect(parseColumnFilterInput(">2026-10-05T14:30", ts)).toEqual({
      type: "gt",
      value: ["2026-10-05T14:30"],
    });
    expect(parseColumnFilterInput("month-1", ts)).toEqual({ type: "eq", value: ["month-1"] });
    expect(parseColumnFilterInput("1759622400000", ts)).toEqual({
      type: "eq",
      value: [1759622400000],
    });
  });

  it("a non-temporal value sends nothing", () => {
    expect(parseColumnFilterInput("abc", ts)).toBeUndefined();
    expect(parseColumnFilterInput("2026-13-40", ts)).toBeUndefined();
    expect(parseColumnFilterInput("*oct*", ts)).toBeUndefined();
    expect(parseColumnFilterInput("2026-10-05...nope", ts)).toBeUndefined();
  });

  it("existence conditions still parse on a nullable temporal column", () => {
    expect(parseColumnFilterInput("<empty>", ts)).toEqual({ type: "null", value: [] });
  });

  it("a boolean column rejects anything but true / false", () => {
    const c = { type: "boolean", valueKind: "boolean", nullable: true, filterable: true } as never;
    expect(parseColumnFilterInput("TRUE", c)).toEqual({ type: "eq", value: [true] });
    expect(parseColumnFilterInput("yes", c)).toBeUndefined();
  });

  it("an integer column rejects fractions; a decimal always stays a string", () => {
    const int = { type: "number", valueKind: "integer", nullable: true, filterable: true } as never;
    expect(parseColumnFilterInput("5", int)).toEqual({ type: "eq", value: [5] });
    expect(parseColumnFilterInput("5.5", int)).toBeUndefined();
    const dec = { type: "number", valueKind: "decimal", nullable: true, filterable: true } as never;
    expect(parseColumnFilterInput(">12.50", dec)).toEqual({ type: "gt", value: ["12.50"] });
    expect(parseColumnFilterInput("100", dec)).toEqual({ type: "eq", value: ["100"] });
    expect(parseColumnFilterInput(">1234567890.1234567", dec)).toEqual({
      type: "gt",
      value: ["1234567890.1234567"],
    });
    expect(parseColumnFilterInput("12.5x", dec)).toBeUndefined();
  });

  // WHY: Enter before the list of a reference had answered sent the typed name as its key: a 400.
  it("a reference to a numeric key takes its numbers only, one to a text key any text", () => {
    const ref = { type: "ref", nullable: true, filterable: true };
    const int = { ...ref, valueKind: "integer" } as never;
    expect(parseColumnFilterInput("Customer 008", int)).toBeUndefined();
    expect(parseColumnFilterInput("!=8x", int)).toBeUndefined();
    expect(parseColumnFilterInput("8", int)).toEqual({ type: "eq", value: [8] });
    const text = { ...ref, valueKind: "string" } as never;
    expect(parseColumnFilterInput("=8", text)).toEqual({ type: "eq", value: ["8"] });
  });
});

describe("parseColumnFilterInput — an option's label stands for its value (0.1.165)", () => {
  const flag = {
    path: "active",
    type: "boolean",
    valueKind: "boolean" as const,
    filterable: true,
    nullable: true,
    options: [
      { key: "true", label: "Active", value: true },
      { key: "false", label: "Inactive", value: false },
    ],
  };
  const status = {
    path: "status",
    type: "enum",
    valueKind: "string" as const,
    filterable: true,
    nullable: false,
    options: [
      { key: "open", label: "Open", value: "open" },
      { key: "in_progress", label: "In progress", value: "in_progress" },
    ],
  };

  it("a boolean column takes its labels (case-insensitive) and still true / false", () => {
    expect(parseColumnFilterInput("Active", flag)).toEqual({ type: "eq", value: [true] });
    expect(parseColumnFilterInput(" inactive ", flag)).toEqual({ type: "eq", value: [false] });
    expect(parseColumnFilterInput("!=Active", flag)).toEqual({ type: "ne", value: [true] });
    expect(parseColumnFilterInput("true", flag)).toEqual({ type: "eq", value: [true] });
    expect(parseColumnFilterInput("<empty>", flag)).toEqual({ type: "null", value: [] });
    expect(parseColumnFilterInput("maybe", flag)).toBeUndefined();
  });

  it("a literal-union column: a label or key is an exact match; other text keeps the pattern default", () => {
    expect(parseColumnFilterInput("In progress", status)).toEqual({
      type: "eq",
      value: ["in_progress"],
    });
    expect(parseColumnFilterInput("open", status)).toEqual({ type: "eq", value: ["open"] });
    expect(parseColumnFilterInput("!=in progress", status)).toEqual({
      type: "ne",
      value: ["in_progress"],
    });
    expect(parseColumnFilterInput("prog", status)).toEqual({ type: "contains", value: ["prog"] });
  });

  it("an exact match wins over a case-insensitive one ('A' | 'a')", () => {
    const cased = {
      ...status,
      options: [
        { key: "A", label: "A", value: "A" },
        { key: "a", label: "a", value: "a" },
      ],
    };
    expect(parseColumnFilterInput("a", cased)).toEqual({ type: "eq", value: ["a"] });
    expect(parseColumnFilterInput("A", cased)).toEqual({ type: "eq", value: ["A"] });
  });
});

// WHY: the kind's default (`contains`) is not offered on a column that takes only exact values, so
// plain text and Enter did nothing — only `=NL` worked.
describe("parseColumnFilterInput — a column that takes only exact values", () => {
  const exact = {
    type: "text",
    valueKind: "string" as const,
    nullable: true,
    filterable: true,
    filterOps: ["$eq", "$in"],
  };

  it("plain text is an exact value, as with `=`", () => {
    expect(parseColumnFilterInput("NL", exact)).toEqual({ type: "eq", value: ["NL"] });
    expect(parseColumnFilterInput(" NL ", exact)).toEqual(parseColumnFilterInput("=NL", exact));
  });

  it("an operator it does not offer stays no filter", () => {
    for (const text of ["NL*", "*NL*", ">5", "!=NL", "/NL/", "a...b", "<empty>"]) {
      expect(parseColumnFilterInput(text, exact), text).toBeUndefined();
    }
  });

  it("with options: a label or key only", () => {
    const status = { ...exact, options: [{ key: "open", label: "Open", value: "open" }] };
    expect(parseColumnFilterInput("Open", status)).toEqual({ type: "eq", value: ["open"] });
    expect(parseColumnFilterInput("foo", status)).toBeUndefined();
  });

  it("an existence-only column takes no text", () => {
    const json = { ...exact, filterable: false, filterOps: ["$exists"] };
    expect(parseColumnFilterInput("NL", json)).toBeUndefined();
  });

  it("a column that offers the pattern keeps it", () => {
    const { filterOps: _, ...text } = exact;
    expect(parseColumnFilterInput("NL", text)).toEqual({ type: "contains", value: ["NL"] });
  });
});

describe("parseColumnFilterInput — a column with a format", () => {
  const four = { read: (text: string) => (/^\d{4}$/.test(text) ? text : undefined) };
  const c = { type: "text", valueKind: "string", filterable: true, format: four } as const;

  it("compares with whole values alone, and finds by a piece of the text", () => {
    expect(parseColumnFilterInput("=1234", c)).toEqual({ type: "eq", value: ["1234"] });
    expect(parseColumnFilterInput("1000...2000", c)).toEqual({
      type: "bw",
      value: ["1000", "2000"],
    });
    for (const text of ["=12", "!=Ann", ">=12", "1000...20"]) {
      expect(parseColumnFilterInput(text, c)).toBeUndefined();
    }
    expect(parseColumnFilterInput("12", c)).toEqual({ type: "contains", value: ["12"] });
    expect(parseColumnFilterInput("12*", c)).toEqual({ type: "starts", value: ["12"] });
  });

  it("a text is an exact value where the server, or the format, takes no pattern", () => {
    for (const over of [{ filterOps: ["$eq", "$ne"] }, { format: { ...four, noPatterns: true } }]) {
      const exact = { ...c, ...over };
      expect(parseColumnFilterInput("1234", exact)).toEqual({ type: "eq", value: ["1234"] });
      expect(parseColumnFilterInput("12", exact)).toBeUndefined();
      expect(parseColumnFilterInput("12*", exact)).toBeUndefined();
    }
  });
});
