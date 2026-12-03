import { resolveComponent, type ColumnDef } from "@atscript/ui";
import { computed, type Component, type ComputedRef } from "vue";
import { ROW_ACTIONS_TYPE } from "../types";
import { AsRowActions, AsTableCellValue } from "../components/defaults";
import { useTableContextOptional, type TableContext } from "./use-table-state";

/**
 * The component that renders `column`'s cells in the table of `ctx`
 * (`useTableContext()`; since 0.1.208) — the order a form field's is resolved
 * in (`resolveComponent`): `@ui.table.component "name"` → `ctx.components[name]`,
 * else `ctx.types[column.type]`, else `AsTableCellValue`. The row-actions
 * column (`ROW_ACTIONS_TYPE`) is chrome, not data: `controls.rowActions`, else
 * `ctx.types.__actions`, else `AsRowActions`.
 */
export function resolveCellComponent(
  column: ColumnDef,
  ctx?: Pick<TableContext, "types" | "components" | "controls">,
): Component {
  if (column.type === ROW_ACTIONS_TYPE) {
    return ctx?.controls.rowActions ?? ctx?.types?.[ROW_ACTIONS_TYPE] ?? AsRowActions;
  }
  return (
    resolveComponent(column, { components: ctx?.components, types: ctx?.types }) ?? AsTableCellValue
  );
}

/**
 * The cell component of each column, by `column.path` — {@link resolveCellComponent}
 * once per column, not per cell (a 50×10 table avoids ~500 lookups).
 */
export function useCellComponents(
  getColumns: () => ColumnDef[],
): ComputedRef<Record<string, Component>> {
  const ctx = useTableContextOptional();
  return computed(() => {
    const out: Record<string, Component> = {};
    for (const col of getColumns()) out[col.path] = resolveCellComponent(col, ctx);
    return out;
  });
}
