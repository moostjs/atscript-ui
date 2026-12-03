import type { FilterExpr } from "@atscript/db-client";

/**
 * AND-merge filter expressions (`undefined` ones skipped) — how the UI ANDs
 * every filter it sends. A nested `$and` is flattened into the one, the
 * fields next to it kept; a single expression is returned as is. Variadic
 * since 0.1.140. In `@atscript/ui` since 0.1.208 (`@atscript/ui-table`
 * re-exports it).
 */
export function mergeFilters(...exprs: (FilterExpr | undefined)[]): FilterExpr | undefined {
  const list = exprs.filter((e): e is FilterExpr => !!e);
  return list.length <= 1 ? list[0] : { $and: flattenAnd(list) };
}

/** The AND-ed clauses of `exprs`: each nested `$and` spread in, the keys next to it kept as one clause. */
function flattenAnd(exprs: FilterExpr[]): FilterExpr[] {
  const out: FilterExpr[] = [];
  for (const expr of exprs) {
    const { $and, ...rest } = expr as { $and?: unknown } & Record<string, unknown>;
    if (!Array.isArray($and)) {
      out.push(expr);
      continue;
    }
    out.push(...flattenAnd($and as FilterExpr[]));
    if (Object.keys(rest).length > 0) out.push(rest as FilterExpr);
  }
  return out;
}
