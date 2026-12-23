import { arraysEqual, extractIdentifier, identifierFieldsOf } from "@atscript/ui-table";
import { stableValueKey } from "@atscript/ui";
import type { ReactiveTableState } from "@atscript/ui-core/table";
import type { AsRow } from "./table-types";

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
  // Asked for all rows at each step of the active one, and for each row that is selected.
  let known = new WeakMap<AsRow, string | undefined>();
  let fields: readonly string[] | undefined;
  let last: readonly Place[] = [];
  let keys: (string | number)[] = [];

  function identityOf(row: AsRow): string | undefined {
    const value = state.rowValueFn(row);
    if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
      return `${typeof value}:${value}`;
    }
    if (!fields || fields.length === 0) return undefined;
    const id = extractIdentifier(row, fields)!;
    const isWhole = Object.values(id).every((part) => part !== undefined && part !== null);
    return isWhole ? stableValueKey(id) : undefined;
  }
  return (rows) => {
    const now = identifierFieldsOf(state.tableDef.value);
    if (!fields || !arraysEqual(now, fields)) {
      fields = now;
      known = new WeakMap();
    } else if (
      rows.length === last.length &&
      rows.every(({ row, place }, i) => row === last[i]!.row && place === last[i]!.place)
    ) {
      return keys;
    }
    const taken = new Set<string>();
    last = rows;
    keys = rows.map(({ row, place }) => {
      if (!row) return place;
      if (!known.has(row)) known.set(row, identityOf(row));
      const identity = known.get(row);
      if (identity === undefined || taken.has(identity)) return place;
      taken.add(identity);
      return identity;
    });
    return keys;
  };
}
