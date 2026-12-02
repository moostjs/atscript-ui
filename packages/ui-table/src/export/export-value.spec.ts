import { describe, it, expect } from "vitest";
import type { ColumnDef, ValueLabelArrangement } from "@atscript/ui";
import { resolveExportValue } from "./export-value";
import { mockColumn } from "../__tests__/helpers";

const col = (overrides: Partial<ColumnDef> = {}) => mockColumn("x", { label: "X", ...overrides });
const row = (x: unknown) => ({ x });
/** An app's UI texts: German Yes / No. */
const t = (code: string) => (code === "UI_YES" ? "Ja" : "Nein");
/** The cells' options with a dictionary text resolver answering every code with `text`. */
const dict = (text: string, arrangement: ValueLabelArrangement) => ({
  valueText: () => ({ text, arrangement }),
});

describe("resolveExportValue", () => {
  it("maps null/undefined to null", () => {
    expect(resolveExportValue(col(), row(null))).toBeNull();
    expect(resolveExportValue(col(), {})).toBeNull();
  });

  it("resolves a union column's option key to its label", () => {
    const c = col({ options: [{ key: "a", label: "Active" }] });
    expect(resolveExportValue(c, row("a"))).toBe("Active");
    expect(resolveExportValue(c, row("zzz"))).toBe("zzz");
  });

  it("exports a code with its text, as the cell shows it (since 0.1.190 / 0.1.207)", () => {
    // a @ui.valueLabel sibling's, from the row
    const sibling = col({ valueLabel: { path: "office.cityName", arrangement: "keyText" } });
    expect(resolveExportValue(sibling, { x: "BER", office: { cityName: "Berlin" } })).toBe(
      "BER (Berlin)",
    );
    expect(resolveExportValue(sibling, { x: 7, office: {} })).toBe("7");
    // a dictionary's
    const c = col();
    expect(resolveExportValue(c, row("BER"), dict("Berlin", "keyText"))).toBe("BER (Berlin)");
    expect(resolveExportValue(c, row(7), dict("Seven", "text"))).toBe("Seven");
    // without a text: the code, typed
    expect(resolveExportValue(c, row(7), { valueText: () => undefined })).toBe(7);
    expect(resolveExportValue(c, row("BER"))).toBe("BER");
  });

  it("labels each element of an array of a union column", () => {
    const c = col({
      options: [
        { key: "a", label: "Active" },
        { key: "b", label: "Blocked" },
      ],
    });
    expect(resolveExportValue(c, row(["a", "b", "zzz"]))).toBe("Active, Blocked, zzz");
    expect(resolveExportValue(col(), row(["a", "b"]))).toBe("a, b");
  });

  it("keeps numbers as scalars; a boolean reads as the cell shows it (since 0.1.207)", () => {
    expect(resolveExportValue(col({ type: "number" }), row(42))).toBe(42);
    expect(resolveExportValue(col(), row(false))).toBe("No");
  });

  // WHY: the export took only the dictionary texts, so a boolean was worded in the global
  // UI texts instead of the app's — the cells' options are its options.
  it("words a value with the cells' options: the app's UI texts", () => {
    expect(resolveExportValue(col(), row(true), { t })).toBe("Ja");
    expect(resolveExportValue(col(), row([true, false]), { t })).toBe("Ja, Nein");
  });

  it("renders a Date as ISO 8601", () => {
    expect(resolveExportValue(col(), row(new Date("2026-01-02T03:04:05.000Z")))).toBe(
      "2026-01-02T03:04:05.000Z",
    );
  });

  it("JSON-encodes objects", () => {
    expect(resolveExportValue(col(), row({ a: 1 }))).toBe('{"a":1}');
  });
});
