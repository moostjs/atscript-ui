import {
  displayValue,
  formatDecimalForDisplay,
  getByPath,
  str,
  type ColumnDef,
  type UiT,
  type ValueText,
} from "@atscript/ui";
import { getDateTimeFormat, getRelativeTimeFormat } from "../utils/intl-cache";

/** How {@link formatCellText} writes a cell. */
export interface CellTextOptions {
  /** BCP 47 locale numbers and dates are written in. Default: the runtime's. */
  locale?: string;
  /** IANA time zone dates are shown in. Default: the runtime's. */
  timeZone?: string;
  /** Words booleans (`UI_YES` / `UI_NO`). Default: the active UI texts. */
  t?: UiT;
  /**
   * The dictionary text of a code in `column` (a table's `state.valueText`):
   * the cell shows the code with it, in its arrangement — unless the column's
   * `@ui.valueLabel` sibling holds its text in the row.
   */
  valueText?: (column: Pick<ColumnDef, "valueHelpInfo">, value: unknown) => ValueText | undefined;
}

/** The value at a dotted `path` of `row` (`undefined` past a missing or scalar step, or for no path). */
export function getCellValue(row: Record<string, unknown>, path: string): unknown {
  return path ? getByPath({ value: row }, path) : undefined;
}

/**
 * The text of a table cell (since 0.1.207) — the one rule behind the stock
 * cells, `state.cellText` of a custom table and the text an export writes:
 * the value's words (`displayValue`, with its `@ui.valueLabel` sibling's text
 * from the row, else `opts.valueText`), the code written as below; else
 *
 * - an array → its items' texts ({@link formatCellItems}), comma-joined;
 * - a `number` column → in `locale`, with its currency (`@db.amount.currency`,
 *   or the row's `currencyRefField`), else its scale and unit (`@db.unit`);
 * - a `date` / `datetime` column → the date (and time) in `locale` and
 *   `timeZone`; `relative` → how long ago (`3 days ago`);
 * - anything else as text.
 */
export function formatCellText(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts: CellTextOptions = {},
): string {
  const value = getCellValue(row, column.path);
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((item) => itemText(column, item, opts)).join(", ");
  const key = plainText(column, value, row, opts);
  return valueWords(column, value, opts, row, key) ?? key;
}

/**
 * The texts of an array cell's items (since 0.1.207), as `formatCellText`
 * joins them — the chips of the stock array and union cells: each item's
 * words (`displayValue`), else the item as text. `undefined` unless the value
 * is a non-empty array of strings, numbers and booleans.
 */
export function formatCellItems(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts: CellTextOptions = {},
): string[] | undefined {
  const value = getCellValue(row, column.path);
  if (!Array.isArray(value) || value.length === 0) return undefined;
  for (const item of value) {
    const type = typeof item;
    if (type !== "string" && type !== "number" && type !== "boolean") return undefined;
  }
  return value.map((item) => itemText(column, item, opts));
}

/** A table's cell texts: {@link formatCellText} and {@link formatCellItems}. Since 0.1.207. */
export interface CellTexts {
  cellText: (row: Record<string, unknown>, column: ColumnDef) => string;
  cellItems: (row: Record<string, unknown>, column: ColumnDef) => string[] | undefined;
}

/**
 * The cell texts of a table whose options (`locale`, `timeZone`, `t`,
 * `valueText`) are read at each call — the one place a table's state, and a
 * cell outside a table, build them.
 *
 * @internal Shared with `@atscript/vue-table`.
 */
export function createCellTexts(options: () => CellTextOptions): CellTexts {
  return {
    cellText: (row, column) => formatCellText(column, row, options()),
    cellItems: (row, column) => formatCellItems(column, row, options()),
  };
}

/**
 * The values of `column` in `rows` whose dictionary text its cells read
 * (`opts.valueText`): each value, or each item of an array — none where the
 * column's `@ui.valueLabel` sibling holds the text.
 *
 * @internal Shared with `@atscript/vue-table` (`state.loadValueTexts`).
 */
export function cellCodes(column: ColumnDef, rows: readonly Record<string, unknown>[]): unknown[] {
  return rows.flatMap((row) => {
    const value = getCellValue(row, column.path);
    return Array.isArray(value) ? value : column.valueLabel ? [] : [value];
  });
}

function itemText(column: ColumnDef, item: unknown, opts: CellTextOptions): string {
  return valueWords(column, item, opts) ?? scalarText(item);
}

/**
 * The words of `value` in `column` (`displayValue`, the dictionary text from
 * `opts.valueText`); given its `row`, the column's `@ui.valueLabel` sibling's
 * text instead, the code written as `key`. `undefined` when none applies.
 *
 * @internal Shared with the filter chips and the export.
 */
export function valueWords(
  column: Pick<ColumnDef, "options" | "valueHelpInfo" | "valueLabel">,
  value: unknown,
  opts: Pick<CellTextOptions, "t" | "valueText">,
  row?: Record<string, unknown>,
  key?: string,
): string | undefined {
  const sibling = row && column.valueLabel;
  const { valueText } = opts;
  return displayValue(column, value, {
    keyText: key,
    siblingText: sibling
      ? { text: getCellValue(row, sibling.path), arrangement: sibling.arrangement }
      : undefined,
    valueText: valueText && (() => valueText(column, value)),
    t: opts.t,
  });
}

function plainText(
  column: ColumnDef,
  value: unknown,
  row: Record<string, unknown>,
  opts: CellTextOptions,
): string {
  switch (column.type) {
    case "number":
      return numberText(column, value, row, opts.locale);
    case "date":
    case "datetime":
    case "relative":
      return dateText(column.type, value, opts);
    default:
      return scalarText(value);
  }
}

/** An empty string for what has no text (a function, a cycle) rather than `[object Object]`. */
function scalarText(value: unknown): string {
  if (value === null || value === undefined || typeof value === "function") return "";
  try {
    return str(value);
  } catch {
    return "";
  }
}

// ── Numbers ──────────────────────────────────────────────────

/**
 * A money column takes its currency's fraction digits (CLDR), over a static
 * `precisionScale`; any other number its scale and unit. A value that is no
 * number stays visible as it is.
 */
function numberText(
  column: ColumnDef,
  value: unknown,
  row: Record<string, unknown>,
  locale: string | undefined,
): string {
  if (value === "") return "";
  const v = value as string | number;
  const currency = refCode(column.currencyCode, column.currencyRefField, row);
  const out = currency
    ? formatDecimalForDisplay({ value: v, locale, currency })
    : formatDecimalForDisplay({
        value: v,
        scale: column.precisionScale,
        locale,
        unit: refCode(column.unitCode, column.unitRefField, row),
      });
  return out === "" ? String(value) : out;
}

/** A static code, else a non-empty string read from the row's ref field. */
function refCode(
  code: string | undefined,
  refField: string | undefined,
  row: Record<string, unknown>,
): string | undefined {
  if (code) return code;
  const v = refField ? row[refField] : undefined;
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

// ── Dates ────────────────────────────────────────────────────

const DATE_OPTS: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "2-digit" };
const DATETIME_OPTS: Intl.DateTimeFormatOptions = {
  ...DATE_OPTS,
  hour: "2-digit",
  minute: "2-digit",
};

/** A cell's value as a `Date`; `undefined` when it is empty, invalid or the epoch. */
export function cellDate(value: unknown): Date | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const d =
    value instanceof Date
      ? value
      : typeof value === "number" || typeof value === "string"
        ? new Date(value)
        : undefined;
  const time = d?.getTime();
  return time !== undefined && Number.isFinite(time) && time !== 0 ? d : undefined;
}

function dateText(type: string, value: unknown, opts: CellTextOptions): string {
  const d = cellDate(value);
  if (!d) return "";
  if (type === "relative") return timeAgo(d, opts.locale);
  const base = type === "datetime" ? DATETIME_OPTS : DATE_OPTS;
  return getDateTimeFormat(
    opts.locale,
    opts.timeZone ? { ...base, timeZone: opts.timeZone } : base,
  ).format(d);
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536e6],
  ["month", 2_592e6],
  ["week", 6_048e5],
  ["day", 864e5],
  ["hour", 36e5],
  ["minute", 6e4],
  ["second", 1e3],
];

/** `3 days ago`, `in 2 hours`, `now`: the largest unit the distance reaches, in `locale`. */
function timeAgo(d: Date, locale: string | undefined): string {
  const rtf = getRelativeTimeFormat(locale);
  const diff = d.getTime() - Date.now();
  const unit = UNITS.find(([, ms]) => Math.abs(diff) >= ms);
  const parts = unit
    ? rtf.formatToParts(Math.round(diff / unit[1]), unit[0])
    : rtf.formatToParts(0, "second");
  return parts.map((part) => part.value.trim()).join(" ");
}
