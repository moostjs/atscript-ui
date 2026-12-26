import type { FilterExpr } from "@uniqu/core";
import type { FieldFilters, FilterConditionType } from "./filter-types";
import { isFilled } from "./filter-conditions";
import { conditionToExpr } from "./condition-to-expr";
import type { ConditionEncoder } from "./value-encoder";

/** Exclusion condition types — AND'd together per field. */
const EXCLUSION_TYPES = new Set<FilterConditionType>(["ne", "notNull"]);

/** Whether conditions of `type` are exclusions (AND'd per field) rather than inclusions (OR'd). */
export function isExclusionType(type: FilterConditionType): boolean {
  return EXCLUSION_TYPES.has(type);
}

/** Push a group of expressions: unwrap single, wrap multiple with the given operator. */
function pushGroup(target: FilterExpr[], items: FilterExpr[], op: "$or" | "$and"): void {
  if (items.length === 1) target.push(items[0]);
  else if (items.length > 1) target.push({ [op]: items } as FilterExpr);
}

/** Options for {@link filtersToUniqueryFilter}. */
export interface FiltersToUniqueryOptions {
  /**
   * Column-aware value encoder (see `createColumnValueEncoder`), consulted for
   * each condition before the default conversion — an `undefined` result
   * falls through to it.
   */
  encode?: ConditionEncoder;
  /**
   * The clock reading the encoder resolves relative dates against. A caller
   * building a larger query passes its own so every condition shares one "today";
   * defaults to `Date.now()` (read once per call).
   */
  now?: number;
  /**
   * Whether the server takes a list (`$in`, `$nin`) on `field`; by default it does. Without one,
   * the values are sent one by one: `a=1^a=2`.
   */
  takesList?: (field: string, op: "$in" | "$nin") => boolean;
}

/**
 * Several values of `items` that equal (`$in`), or do not (`$nin`), as one list in the place of
 * the first: a query travels in an address, and a list is much shorter.
 */
function joinValues(
  field: string,
  items: FilterExpr[],
  op: "$in" | "$nin",
  takesList: FiltersToUniqueryOptions["takesList"],
): FilterExpr[] {
  const values: unknown[] = [];
  let first = -1;
  const others = items.filter((expr, at) => {
    const operand = (expr as Record<string, unknown>)[field];
    const value = op === "$in" ? operand : (operand as { $ne?: unknown } | undefined)?.$ne;
    // A date is a range, a pattern an operator.
    if (value === undefined || typeof value === "object") return true;
    if (first < 0) first = at;
    values.push(value);
    return false;
  });
  if (values.length < 2 || takesList?.(field, op) === false) return items;
  return others.toSpliced(first, 0, { [field]: { [op]: values } } as FilterExpr);
}

/**
 * Convert UI filter model to a Uniquery FilterExpr.
 *
 * Combination logic:
 * - Per field: inclusion (positive) conditions are OR'd, exclusion (negative) conditions are AND'd.
 * - Across fields: all groups are AND'd at the top level.
 * - Several values that equal are one list (`$in`), as are several that do not (`$nin`).
 *
 * Returns `undefined` when no filled conditions exist.
 */
export function filtersToUniqueryFilter(
  fieldFilters: FieldFilters,
  opts?: FiltersToUniqueryOptions,
): FilterExpr | undefined {
  const encode = opts?.encode;
  // One clock reading for the whole query: every relative date means the same "today".
  const now = encode ? (opts?.now ?? Date.now()) : undefined;
  const topGroups: FilterExpr[] = [];

  for (const field in fieldFilters) {
    const conditions = fieldFilters[field];
    let inclusions: FilterExpr[] | undefined;
    let exclusions: FilterExpr[] | undefined;

    for (const condition of conditions) {
      if (!isFilled(condition)) continue;
      const expr = encode?.(field, condition, now) ?? conditionToExpr(field, condition);
      if (isExclusionType(condition.type)) {
        (exclusions ??= []).push(expr);
      } else {
        (inclusions ??= []).push(expr);
      }
    }

    if (inclusions) {
      pushGroup(topGroups, joinValues(field, inclusions, "$in", opts?.takesList), "$or");
    }
    if (exclusions) {
      pushGroup(topGroups, joinValues(field, exclusions, "$nin", opts?.takesList), "$and");
    }
  }

  if (topGroups.length === 0) return undefined;
  if (topGroups.length === 1) return topGroups[0];
  return { $and: topGroups };
}
