import type { FilterExpr } from "@atscript/db-client";
import { escapeRegex } from "../shared/str";
import type { ColumnDef, ColumnValueKind } from "../table/types";
import { coerceNumericText } from "../table/value-kind";

/** Storage kinds that are texts. */
const TEXTS: readonly (ColumnValueKind | undefined)[] = ["string", "date", "isoDate"];
/** Storage kinds the server matches text against (`$regex`): strings and whole numbers. */
export const TEXT_MATCHED: ReadonlySet<ColumnValueKind | undefined> = new Set([
  ...TEXTS,
  "integer",
]);

/** Whether the server takes `op` on a field with these `filterOps` of its `/meta`. */
export const takesOp = (filterOps: readonly string[] | undefined, op: string): boolean =>
  filterOps?.includes(op) ?? true;

/** The values of `field` that begin with `text`, in any case. */
export const beginsWith = (field: string, text: string): FilterExpr =>
  ({ [field]: { $regex: `/^${escapeRegex(text)}/i` } }) as FilterExpr;

/**
 * The search for `text` among the values of one field, with what the server takes: by the beginning
 * of a text, else by the whole value. `undefined` when no value can match (a name against a number
 * or a UUID): there is nothing to ask, and the server might refuse it.
 */
export function searchField(
  field: string,
  text: string,
  { valueKind, format, filterOps }: Pick<ColumnDef, "valueKind" | "format" | "filterOps">,
): FilterExpr | undefined {
  if (TEXTS.includes(valueKind) && takesOp(filterOps, "$regex") && !format?.noPatterns) {
    return beginsWith(field, text);
  }
  const value = takesOp(filterOps, "$eq") ? wholeValue(text, { valueKind, format }) : undefined;
  return value === undefined ? undefined : ({ [field]: value } as FilterExpr);
}

/** `text` as a value of the field, or `undefined` when it is none. */
function wholeValue(text: string, { valueKind, format }: Pick<ColumnDef, "valueKind" | "format">) {
  switch (valueKind) {
    case "number":
    case "integer":
    case "decimal":
    case "long":
    case "timestamp":
      return coerceNumericText(text, valueKind);
    case "boolean":
      return undefined;
    default:
      return format ? format.read(text) : text;
  }
}
