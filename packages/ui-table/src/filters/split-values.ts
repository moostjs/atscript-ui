import { getThousandsSeparator, NUMERIC_VALUE_KINDS, parseDecimalInput } from "@atscript/ui";
import { coerceNumericText } from "./value-coerce";
import { columnFilter, optionMatcher, type FilterColumnInput } from "./column-filter";

type FilterValue = string | number | boolean;

/** What {@link splitFilterValues} makes of a pasted text. */
export interface SplitFilterValues {
  /** The values of the column, each once, in the order of the text. */
  values: FilterValue[];
  /** The parts that are no value of the column, as they were written. */
  rest: string[];
  /** How many parts said a value again. */
  duplicates: number;
}

/**
 * Splits a pasted text into the values of a column: cells copied from a spreadsheet, or values
 * between semicolons, commas or spaces. `undefined` for a text that is one value, or none of the
 * column: `New York`, `1,234.56` in an amount, `>=100`.
 *
 * - **Cells** (the text has line breaks or tabs): every cell is a value, empty ones are left out. A
 *   line break at the end is none. A cell in quotes may hold line breaks and tabs itself.
 * - **Else semicolons**, in every column.
 * - **Else commas, else spaces**, but in no text column: numbers, UUIDs, dates, options (named by
 *   label or key) and references. A reference's values are not looked up.
 *
 * Numbers are read in `locale` (default: the runtime's), and with a point.
 */
export function splitFilterValues(
  text: string,
  column: FilterColumnInput,
  locale?: string,
): SplitFilterValues | undefined {
  const spec = columnFilter(column);
  if (!spec.conditions.includes("eq")) return undefined;
  const lines = text.replaceAll(/\r\n?/g, "\n").replace(/\n+$/, "");
  const fromCells = lines !== text;
  const read = (part: string) => readFilterValue(part, column, locale);
  const cells = split(lines, "\n\t").filter((cell) => cell.trim() !== "");
  if (cells.length > 1) return sort(cells, read);

  const whole = cells[0]?.trim() ?? "";
  if (whole === "" || isTypedForm(whole)) return undefined;
  const isText = isTextColumn(column);
  if (!isText) {
    const isNumeric = isNumericColumn(column);
    const isPlain = isNumeric ? coerceNumericText(whole) !== undefined : !isOpenReference(column);
    const isOne = isPlain || (isNumeric && isOneNumber(whole, column, locale, fromCells));
    const value = isOne ? read(whole) : undefined;
    if (value !== undefined) {
      const asTyped = (isPlain && !fromCells) || value === spec.coerce(whole, "eq");
      return asTyped ? undefined : { values: [value], rest: [], duplicates: 0 };
    }
  }
  const found = sort(partsOf(whole, column, locale, isText), read);
  return found.values.length > 0 && found.values.length + found.rest.length + found.duplicates > 1
    ? found
    : undefined;
}

function partsOf(
  text: string,
  column: FilterColumnInput,
  locale: string | undefined,
  isText: boolean,
): string[] {
  if (text.includes(";")) return split(text, ";");
  if (isText) return [text];
  const bySpaces = split(text, " ");
  if (!text.includes(",")) return bySpaces;
  if (isNumericColumn(column)) {
    // A comma may belong to the numbers: `19,99 20,00`, `1,234.56, 2,000.00`.
    const fits = (part: string) => readFilterValue(part, column, locale) !== undefined;
    if (bySpaces.length > 1 && bySpaces.every(fits)) return bySpaces;
    const spaced = text.split(/,\s+/);
    const isWhole = (part: string) =>
      (!part.includes(",") || isOneNumber(part, column, locale)) && fits(part);
    if (spaced.length > 1 && spaced.every(isWhole)) return spaced;
  }
  return split(text, ",");
}

function sort(
  parts: readonly string[],
  read: (part: string) => FilterValue | undefined,
): SplitFilterValues {
  const values = new Set<FilterValue>();
  const rest = new Set<string>();
  let duplicates = 0;
  for (const raw of parts) {
    const part = raw.trim();
    if (part === "") continue;
    const value = read(part);
    if (value === undefined) rest.add(part);
    else if (values.has(value)) duplicates++;
    else values.add(value);
  }
  return { values: [...values], rest: [...rest], duplicates };
}

/**
 * One part of a pasted text as a value of `column`; `undefined` when it is none.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function readFilterValue(
  part: string,
  column: FilterColumnInput,
  locale?: string,
): FilterValue | undefined {
  const spec = columnFilter(column);
  const option = optionMatcher(column.options)?.(part);
  if (option !== undefined) return option;
  // What the column lists is all there is.
  if (column.options?.length && spec.kind !== "boolean") return undefined;
  const text = part.trim();
  if (text === "") return undefined;
  if (!isNumericColumn(column)) return spec.coerce(text, "eq");
  const number =
    isGroupedBySpaces(text) || !/\s/.test(text)
      ? parseDecimalInput(text, locale, currencyOf(column))
      : null;
  return (number === null ? undefined : spec.coerce(number, "eq")) ?? spec.coerce(text, "eq");
}

/** Whether `column` takes any text, in which a comma or a space is a part of the value. */
function isTextColumn(column: FilterColumnInput): boolean {
  if (column.format || column.options?.length || column.valueHelpInfo) return false;
  const { kind } = columnFilter(column);
  return kind === "text" || kind === "enum";
}

function isNumericColumn(column: FilterColumnInput): boolean {
  const { kind } = columnFilter(column);
  if (kind === "date" || kind === "datetime") return false;
  return kind === "number" || (!!column.valueKind && NUMERIC_VALUE_KINDS.has(column.valueKind));
}

/** A reference with keys of any text: whether a text is one key cannot be seen. */
const isOpenReference = (column: FilterColumnInput) =>
  (columnFilter(column).kind === "ref" || !!column.valueHelpInfo) &&
  !column.format &&
  !column.options?.length;

/** Whose separators the cells of an amount have. One in a field of the row is not known here. */
const currencyOf = ({ currencyCode, currencyRefField }: FilterColumnInput): string | undefined =>
  currencyCode ?? (currencyRefField ? "EUR" : undefined);

const isGroupedBySpaces = (text: string) => /^[-+]?\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(text);

/**
 * Whether a text with separators in it is one number, no list. With thousands alone (`101,102`)
 * it is one only for an amount, or as the one cell of a spreadsheet (`isCell`).
 */
function isOneNumber(
  text: string,
  column: FilterColumnInput,
  locale: string | undefined,
  isCell = false,
): boolean {
  if (
    /\s/.test(text) &&
    !(isGroupedBySpaces(text) && /\s/.test(getThousandsSeparator(locale, currencyOf(column))))
  )
    return false;
  const number = parseDecimalInput(text, locale, currencyOf(column));
  if (number === null) return false;
  const isAmount =
    !!column.minor || column.valueKind === "decimal" || currencyOf(column) !== undefined;
  return number.includes(".") || isCell || (isAmount && !/\s/.test(text));
}

/**
 * The forms the filter input reads as a condition: `>=100`, `10...100`, `/a,b/`, `*ab*`, `<empty>`.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function isTypedForm(text: string): boolean {
  return (
    /^(?:!=|[<>=]|\*)|\*$/.test(text) ||
    /^!?<empty>$/i.test(text) ||
    /^\/.+\/$/.test(text) ||
    /^.+\.\.\..+$/.test(text)
  );
}

/**
 * Splits at any of `separators`. A part that starts with a quote and ends with one, as a
 * spreadsheet writes it, may hold separators; two quotes in it stand for one.
 */
function split(text: string, separators: string): string[] {
  const parts: string[] = [];
  const isEnd = (at: number) => at >= text.length || separators.includes(text[at]!);
  let at = 0;
  while (at <= text.length) {
    let end = at;
    const quoted = text[at] === '"' ? closingQuote(text, at) : -1;
    if (quoted > 0 && isEnd(quoted + 1)) {
      end = quoted + 1;
      parts.push(text.slice(at + 1, quoted).replaceAll('""', '"'));
    } else {
      while (!isEnd(end)) end++;
      parts.push(text.slice(at, end));
    }
    at = end + 1;
  }
  return parts;
}

/** Where the quote that opens at `start` closes; `-1` when it does not. */
function closingQuote(text: string, start: number): number {
  for (let at = start + 1; at < text.length; at++) {
    if (text[at] !== '"') continue;
    if (text[at + 1] !== '"') return at;
    at++;
  }
  return -1;
}
