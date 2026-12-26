import {
  currencyDigits,
  extractFieldLiteralOptions,
  parentPrefix,
  storedWhole,
  toMainUnit,
  toSmallestUnit,
  type ColumnDef,
  type TableDef,
} from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import { isFilled } from "./filter-conditions";
import type { FieldFilters, FilterCondition } from "./filter-types";
import { isExclusionType } from "./filters-to-uniquery";

// The filter of an amount stored in the smallest unit (`@db.amount.minor`): its conditions hold the
// stored number, as the address and the presets do (`total>=1999`); the user types and reads
// `19.99`. With a currency per row that needs rows whose currencies have the same digits.

type AmountColumn = Pick<ColumnDef, "minor" | "minorDigits" | "valueKind">;

/** Whether a filter of `column` cannot take an amount: the digits of its currency are not known. */
export function isAmountLocked(column: Partial<AmountColumn>): boolean {
  return column.minor === true && column.minorDigits === undefined;
}

/** Typed text as the stored number; `undefined` for no number, and for more digits than there are. */
export function coerceAmount(
  raw: string,
  column: Partial<AmountColumn>,
): string | number | undefined {
  if (raw === "") return "";
  if (column.minorDigits === undefined) return undefined;
  const whole = toSmallestUnit(raw.trim(), column.minorDigits);
  return whole === undefined ? undefined : storedWhole(whole, column.valueKind === "long");
}

/**
 * A stored amount of `column` as it is typed; `undefined` for any other column and value.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function amountText(column: Partial<AmountColumn>, value: unknown): string | undefined {
  const { minor, minorDigits } = column;
  return minor && minorDigits !== undefined ? toMainUnit(value, minorDigits) : undefined;
}

/** What limits the rows of a table, for {@link amountFilterDigits}. */
export interface AmountFilterScope {
  tableDef: Pick<TableDef, "flatMap"> | null | undefined;
  filters: FieldFilters;
  /** The app's own filter and those of the address, which all hold. */
  exprs?: readonly (FilterExpr | undefined)[];
}

/**
 * The digits of the amounts of `column` in the rows a table shows: those the model settles, else
 * those of the currencies the rows can have, by the type of the currency field (`'EUR' | 'USD'`)
 * or a filter on it. `undefined` when they differ, or any currency can come.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function amountFilterDigits(
  column: ColumnDef,
  scope: AmountFilterScope,
): number | undefined {
  if (column.minorDigits !== undefined || !column.currencyRefField) return column.minorDigits;
  const field = parentPrefix(column.path) + column.currencyRefField;
  const prop = scope.tableDef?.flatMap?.get(field);
  const declared = prop && extractFieldLiteralOptions(prop)?.map((o) => o.value);
  return (
    digitsOf(declared) ??
    digitsOf(codesOfConditions(scope.filters[field])) ??
    scope.exprs?.map((expr) => digitsOf(valuesOfExpr(expr, field))).find((d) => d !== undefined)
  );
}

/** The digits all these currencies have. */
function digitsOf(codes: readonly unknown[] | undefined): number | undefined {
  if (!codes?.length) return undefined;
  const digits = new Set(codes.map((c) => (typeof c === "string" ? currencyDigits(c) : undefined)));
  return digits.size === 1 ? [...digits][0] : undefined;
}

/** The currencies `conditions` let through; `undefined` when they do not name them. */
function codesOfConditions(conditions: readonly FilterCondition[] = []): unknown[] | undefined {
  const codes: unknown[] = [];
  for (const { type, value } of conditions.filter(isFilled)) {
    if (isExclusionType(type)) continue;
    // `EUR` typed into the filter of a text field is "contains", which takes any case.
    const isPart = type === "contains" || type === "starts" || type === "ends";
    if (type !== "eq" && !isPart) return undefined;
    codes.push(isPart ? String(value[0]).trim().toUpperCase() : value[0]);
  }
  return codes;
}

/**
 * The values `expr` lets through in `field` (`null` for an empty one), of every condition that all
 * rows have to meet the shortest list; `undefined` when it does not name them.
 *
 * @internal Shared with the totals.
 */
export function valuesOfExpr(expr: FilterExpr | undefined, field: string): unknown[] | undefined {
  let found: unknown[] | undefined;
  for (const [key, operand] of Object.entries((expr ?? {}) as Record<string, unknown>)) {
    let values: (unknown[] | undefined)[] = [];
    if (key === "$and") {
      values = (operand as FilterExpr[]).map((e) => valuesOfExpr(e, field));
    } else if (key === "$or") {
      const all = (operand as FilterExpr[]).map((e) => valuesOfExpr(e, field));
      if (all.every((v) => v)) values = [all.flatMap((v) => v!)];
    } else if (key === field) {
      values = [valuesOfOperand(operand)];
    }
    for (const list of values) if (list && (!found || list.length < found.length)) found = list;
  }
  return found;
}

function valuesOfOperand(operand: unknown): unknown[] | undefined {
  if (operand === null || typeof operand !== "object") return [operand];
  const { $eq, $in, $exists } = operand as { $eq?: unknown; $in?: unknown[]; $exists?: unknown };
  return $eq !== undefined ? [$eq] : ($in ?? ($exists === false ? [null] : undefined));
}
