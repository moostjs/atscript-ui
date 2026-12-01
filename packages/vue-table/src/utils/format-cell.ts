import { formatDecimalForDisplay, str, getUiTexts, type UiT } from "@atscript/ui";

// Fallback formatter has no column metadata (currency/unit), so it must not
// group — grouping is reserved for measured values rendered by <AsCellNumber>.
const numberFmt = new Intl.NumberFormat(undefined, { useGrouping: false });
const dateFmt = new Intl.DateTimeFormat();

/**
 * Format a cell value based on column type. Booleans read as the UI texts
 * `UI_YES` / `UI_NO`, through `t` — the active UI locale's by default.
 */
export function formatCellValue(value: unknown, type: string, t: UiT = getUiTexts().t): string {
  if (value === null || value === undefined) return "";
  switch (type) {
    case "boolean":
      return t(value ? "UI_YES" : "UI_NO");
    case "number":
      // `decimal` and `long` values arrive as text (e.g. "19.99", "9223372036854775807"):
      // shown as given, with the locale's decimal separator — never through a JS number,
      // which would round them. Malformed text passes through verbatim.
      if (typeof value === "string") return formatDecimalForDisplay({ value, useGrouping: false });
      return typeof value === "number" && Number.isFinite(value)
        ? numberFmt.format(value)
        : str(value);
    case "date": {
      if (value instanceof Date) return dateFmt.format(value);
      if (typeof value === "string" || typeof value === "number") {
        const d = new Date(value);
        return isNaN(d.getTime()) ? str(value) : dateFmt.format(d);
      }
      return str(value);
    }
    case "array":
      return Array.isArray(value) ? `[${value.length}]` : str(value);
    case "object":
      return typeof value === "object" ? "[Object]" : str(value);
    default:
      return str(value);
  }
}
