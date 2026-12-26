import { describe, it, expect } from "vitest";
import type { ColumnDef, ValueLabelArrangement } from "@atscript/ui";
import { momentText, resolveExportValue } from "./export-value";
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

  // WHY: a CSV file had 1791203400000, which nobody can read and no spreadsheet takes for a date.
  it("a moment is a date and a time on the clock of the zone, the seconds only when there are some", () => {
    const written = (value: unknown, type: ColumnDef["type"] = "datetime", timeZone = "UTC") =>
      resolveExportValue(col({ type }), row(value), { timeZone });
    const at = Date.UTC(2026, 9, 5, 12, 30);
    expect(written(at)).toBe("2026-10-05 12:30");
    expect(written(at + 7_999)).toBe("2026-10-05 12:30:07");
    expect(written(at + 999)).toBe("2026-10-05 12:30");
    expect(written(at, "datetime", "Asia/Kolkata")).toBe("2026-10-05 18:00");
    // It says "3 days ago" in the table.
    expect(written(at, "relative")).toBe("2026-10-05 12:30");
    expect(written(new Date(at).toISOString())).toBe("2026-10-05 12:30");
    expect(written(new Date(at), "text")).toBe("2026-10-05 12:30");
    // Not set, as the table shows it.
    expect(written(0)).toBeNull();
    expect(written(new Date(Number.NaN))).toBeNull();
    expect(written("soon")).toBe("soon");
  });

  it("a day is the same in every zone, and a moment in a column of days is its day there", () => {
    const written = (value: unknown, timeZone: string) =>
      resolveExportValue(col({ type: "date" }), row(value), { timeZone });
    for (const zone of ["America/New_York", "Asia/Tokyo"]) {
      expect(written("2026-10-05", zone)).toBe("2026-10-05");
      expect(written("10/05/2026", zone)).toBe("2026-10-05");
    }
    const evening = Date.UTC(2026, 9, 5, 22, 30);
    expect(written(evening, "America/New_York")).toBe("2026-10-05");
    expect(written(evening, "Asia/Tokyo")).toBe("2026-10-06");
  });

  it("the texts of moments sort in the order of time", () => {
    const start = Date.UTC(2026, 11, 31, 22, 59);
    const texts = Array.from({ length: 200 }, (_, i) =>
      momentText(new Date(start + i * 37_000), "Europe/Berlin"),
    );
    expect(texts.every((text, i) => i === 0 || texts[i - 1]! < text!)).toBe(true);
    expect(texts[0]).toBe("2026-12-31 23:59");
    expect(texts[2]).toBe("2027-01-01 00:00:14");
  });

  it("JSON-encodes objects", () => {
    expect(resolveExportValue(col(), row({ a: 1 }))).toBe('{"a":1}');
  });
});
