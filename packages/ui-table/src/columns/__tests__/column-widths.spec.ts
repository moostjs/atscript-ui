import { describe, it, expect } from "vitest";
import {
  MAX_DEFAULT_COLUMN_WIDTH_PX,
  computeDefaultColumnWidth,
  reconcileColumnWidthDefaults,
} from "../column-widths";
import { mockColumn } from "../../__tests__/helpers";

const options = (t: string, f: string) => [
  { key: "true", label: t, value: true },
  { key: "false", label: f, value: false },
];

describe("computeDefaultColumnWidth", () => {
  it("honours @ui.table.width annotation as-is (uncapped)", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", width: "500px" }))).toBe(
      "500px",
    );
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", width: "30em" }))).toBe(
      "30em",
    );
  });

  it("returns narrow defaults for boolean/number", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "boolean" }))).toBe("64px");
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "number" }))).toBe("96px");
  });

  // WHY: `Jan 01, 2025, 10…` in the 160px of a day.
  it("fits a day with its time", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "datetime" }))).toBe("232px");
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "date" }))).toBe("160px");
  });

  // WHY: `€1,84…` in the 96px of a plain number.
  it("fits an amount of seven digits with its currency", () => {
    const fits = (column: Parameters<typeof mockColumn>[1]) =>
      computeDefaultColumnWidth(mockColumn("a", { type: "number", ...column }));
    expect(fits({ currencyCode: "EUR" })).toBe("160px");
    expect(fits({ currencyRefField: "currency" })).toBe("160px");
    expect(fits({ currencyCode: "EUR", width: "6em" })).toBe("6em");
    expect(fits({ currencyCode: "EUR", label: "Outstanding amount" })).toBe("192px");
  });

  it("uses generous defaults for ref / array / object", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "ref" }))).toBe("200px");
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "array" }))).toBe("240px");
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "object" }))).toBe("240px");
  });

  it("derives text width from @expect.maxLength when present", () => {
    // Math: 20 * 8 + 32 = 192 → "192px"
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", maxLen: 20 }))).toBe("192px");
    // Cap kicks in well before maxLen runs away.
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", maxLen: 1000 }))).toBe(
      `${MAX_DEFAULT_COLUMN_WIDTH_PX}px`,
    );
    // Tiny maxLen still meets the 96px floor.
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", maxLen: 1 }))).toBe("96px");
  });

  it("falls back to a 200px text default when no maxLen", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text" }))).toBe("200px");
  });

  it("sizes a labelled boolean from its labels (64px floor)", () => {
    expect(
      computeDefaultColumnWidth(
        mockColumn("a", { type: "boolean", options: options("Yes", "No") }),
      ),
    ).toBe("64px");
    expect(
      computeDefaultColumnWidth(
        mockColumn("a", { type: "boolean", options: options("Enabled", "Disabled") }),
      ),
    ).toBe("96px");
  });

  it("uses option-label length for enum when options are present", () => {
    const c = mockColumn("a", {
      type: "enum",
      options: [
        { key: "1", label: "short" },
        { key: "2", label: "this-is-the-longest-option-label" },
      ],
    });
    // 32 chars * 8 + 48 = 304 (under cap)
    expect(computeDefaultColumnWidth(c)).toBe("304px");
  });

  it("falls back to 160px enum default when options are missing", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "enum" }))).toBe("160px");
  });

  it("falls back to 160px for unknown types", () => {
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "weird-future-type" }))).toBe("160px");
  });

  it("widens any type's default to fit its header label", () => {
    // 6 chars * 8 + 48 = 96 — the "pinned" header no longer truncates at 64px.
    expect(computeDefaultColumnWidth(mockColumn("pinned", { type: "boolean" }))).toBe("96px");
    expect(
      computeDefaultColumnWidth(
        mockColumn("pinned", { type: "boolean", options: options("Yes", "No") }),
      ),
    ).toBe("96px");
    // 16 chars * 8 + 48 = 176
    expect(
      computeDefaultColumnWidth(mockColumn("q", { type: "number", label: "Quantity ordered" })),
    ).toBe("176px");
    // 17 chars * 8 + 48 = 184, over the option-derived 96
    expect(
      computeDefaultColumnWidth(
        mockColumn("s", {
          type: "enum",
          label: "Fulfilment status",
          options: [{ key: "1", label: "open" }],
        }),
      ),
    ).toBe("184px");
  });

  it("keeps a type default that already fits the label", () => {
    expect(
      computeDefaultColumnWidth(mockColumn("d", { type: "text", maxLen: 20, label: "Name" })),
    ).toBe("192px");
    expect(computeDefaultColumnWidth(mockColumn("id", { type: "number" }))).toBe("96px");
  });

  it("caps a label-driven default and never overrides @ui.table.width", () => {
    const label = "A very long column label that keeps going on";
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", label }))).toBe(
      `${MAX_DEFAULT_COLUMN_WIDTH_PX}px`,
    );
    expect(computeDefaultColumnWidth(mockColumn("a", { type: "text", label, width: "4em" }))).toBe(
      "4em",
    );
  });
});

describe("reconcileColumnWidthDefaults", () => {
  it("seeds `{ w: d, d }` for every column when current is empty", () => {
    const cols = [mockColumn("a", { type: "boolean" }), mockColumn("b", { type: "text" })];
    const result = reconcileColumnWidthDefaults(cols, {});
    expect(result).toEqual({
      a: { w: "64px", d: "64px" },
      b: { w: "200px", d: "200px" },
    });
  });

  it("preserves manual `w` while refreshing `d` when the default has changed", () => {
    const cols = [mockColumn("a", { type: "text", maxLen: 30 })]; // d = 272px
    const current = { a: { w: "999px", d: "200px" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toEqual({ a: { w: "999px", d: "272px" } });
  });

  it("moves an unresized `w` (equal to the old `d`) to the new default", () => {
    const cols = [mockColumn("a", { type: "text", maxLen: 30 })]; // d = 272px
    const current = { a: { w: "200px", d: "200px" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toEqual({ a: { w: "272px", d: "272px" } });
  });

  it("a column without a label gets its type default", () => {
    const col = {
      ...mockColumn("a", { type: "number" }),
      label: undefined,
    } as unknown as Parameters<typeof computeDefaultColumnWidth>[0];
    expect(computeDefaultColumnWidth(col)).toBe("96px");
  });

  it("returns the same reference when nothing needs to change", () => {
    const cols = [mockColumn("a", { type: "boolean" })];
    const current = { a: { w: "64px", d: "64px" } };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result).toBe(current);
  });

  it("keeps stale entries for paths no longer in allColumns (reappearance preserves user width)", () => {
    const cols = [mockColumn("a", { type: "boolean" })];
    const current = {
      a: { w: "64px", d: "64px" },
      removed: { w: "300px", d: "200px" },
    };
    const result = reconcileColumnWidthDefaults(cols, current);
    expect(result.removed).toEqual({ w: "300px", d: "200px" });
  });
});
