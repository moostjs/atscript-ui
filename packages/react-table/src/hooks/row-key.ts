import { extractIdentifier, identifierFieldsOf } from "@atscript/ui-table";
import { stableValueKey } from "@atscript/ui";
import type { ReactiveTableState } from "@atscript/ui-core/table";
import type { AsRow } from "./table-handle";

interface Place {
  row: AsRow | undefined;
  /** Where the row is shown, for one without an identity. */
  place: number;
}

/**
 * The keys of rows for React: what a row is known by, wherever it stands. That is the value
 * `rowValueFn` gives it, else its identifier (`@meta.id`). A row without either, or with the same
 * one as a row before it, has its place.
 */
export function createRowKeys(
  state: ReactiveTableState,
): (rows: readonly Place[]) => (string | number)[] {
  // Asked for all rows at each step of the active one.
  let known = new WeakMap<AsRow, string | undefined>();
  let fields: readonly string[] | undefined;
  function identifierOf(row: AsRow): string | undefined {
    const now = identifierFieldsOf(state.tableDef.value);
    if (now !== fields) {
      fields = now;
      known = new WeakMap();
    }
    if (now.length === 0) return undefined;
    if (known.has(row)) return known.get(row);
    const id = extractIdentifier(row, now)!;
    const isWhole = Object.values(id).every((part) => part !== undefined && part !== null);
    const key = isWhole ? stableValueKey(id) : undefined;
    known.set(row, key);
    return key;
  }
  function identityOf(row: AsRow): string | undefined {
    const value = state.rowValueFn(row);
    return typeof value === "string" || typeof value === "number" || typeof value === "bigint"
      ? `${typeof value}:${value}`
      : identifierOf(row);
  }
  return (rows) => {
    const taken = new Set<string>();
    return rows.map(({ row, place }) => {
      const identity = row && identityOf(row);
      if (identity === undefined || taken.has(identity)) return place;
      taken.add(identity);
      return identity;
    });
  };
}
