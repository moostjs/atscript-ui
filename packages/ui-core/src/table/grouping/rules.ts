import type { ColumnDef, TableDef } from "@atscript/ui";
import { DEV, totalKey, type GroupingSource, type GroupingTotal } from "@atscript/ui-table";
import { defaultTotals, measureRefs, totalFnsOf } from "@atscript/ui-table/grouping";
import type { OfferedTotals } from "../types";

// Imported on demand (`createGroupingModel`): a table without a grouping does not load it.

export * from "@atscript/ui-table/grouping";

const isMarked = (column: ColumnDef) => column.dimension || column.measure;

/** What `def` offers for groups; nothing at all, not even the number of rows, without marks. */
export function groupingSourceOf(def: TableDef): GroupingSource {
  return def.columns.some(isMarked) ? def : { columns: def.columns };
}

/** Every total of a table: the first one of each field and the number of rows, then the others. */
export function offeredTotals(source: GroupingSource): OfferedTotals {
  const defaults = defaultTotals(source);
  const all = new Map<string, GroupingTotal>(defaults.map((total) => [totalKey(total), total]));
  for (const column of source.columns) {
    for (const fn of totalFnsOf(column, source)) {
      const total = { fn, field: column.path };
      if (!all.has(totalKey(total))) all.set(totalKey(total), total);
    }
  }
  return { defaults, all: [...all.values()] };
}

const checked = new WeakSet<TableDef>();

/** Tells a developer, once per definition, why a table with a grouping offers less than expected. */
export function checkMarks(def: TableDef): void {
  if (!DEV || checked.has(def)) return;
  checked.add(def);
  if (!def.totals?.fns.length) {
    console.warn(
      "[atscript-ui] This table has a grouping, but its server cannot total: `/meta` lists no " +
        "`aggregateFns`. It shows no groups and no totals.",
    );
    return;
  }
  if (!def.columns.some(isMarked)) {
    console.warn(
      "[atscript-ui] This table has a grouping, but no field to group by or to total. Mark fields " +
        "with `@db.column.dimension` and `@db.column.measure`.",
    );
    return;
  }
  for (const column of def.columns) {
    if (!column.measure || totalFnsOf(column, def).length > 0) continue;
    const refs = measureRefs(column).filter(
      (path) => !def.columns.some((c) => c.path === path && c.dimension),
    );
    console.warn(
      `[atscript-ui] "${column.path}" is not offered as a total: ${refs.map((r) => `"${r}"`).join(" and ")}, ` +
        "which says what its numbers are, is no column with `@db.column.dimension` here.",
    );
  }
}
