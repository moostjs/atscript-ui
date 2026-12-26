import { resolveComponent, type ColumnDef } from "@atscript/ui";
import { computed, type Component, type ComputedRef } from "vue";
import { ROW_ACTIONS_TYPE } from "../types";
import {
  AsCellDate,
  AsCellNumber,
  AsCellUnion,
  AsRowActions,
  AsTableCellValue,
} from "../components/defaults";
import AsCellStatus from "../components/internal/as-cell-status.vue";
import { quickViewParts } from "./quick-view-parts";
import { useTableContextOptional, type TableContext } from "./use-table-state";

/** The stock cells with one value: they can show a status, and open a quick view. */
const WITH_ONE_VALUE = new Set<Component>([
  AsTableCellValue,
  AsCellNumber,
  AsCellDate,
  AsCellUnion,
]);

/**
 * The component that renders `column`'s cells in the table of `ctx`
 * (`useTableContext()`) — the order a form field's is resolved
 * in (`resolveComponent`): `@ui.table.component "name"` → `ctx.components[name]`,
 * else `ctx.types[column.type]`, else `AsTableCellValue`. The row-actions
 * column (`ROW_ACTIONS_TYPE`) is chrome, not data: `controls.rowActions`, else
 * `ctx.types.__actions`, else `AsRowActions`. For a column with a `cellStatus`
 * function a stock cell that shows the status, too; for one with a `quickView` one that opens it.
 */
export function resolveCellComponent(
  column: ColumnDef,
  ctx?: Pick<TableContext, "types" | "components" | "controls"> &
    Partial<Pick<TableContext, "state" | "onNotLoaded">>,
): Component {
  if (column.type === ROW_ACTIONS_TYPE) {
    return ctx?.controls.rowActions ?? ctx?.types?.[ROW_ACTIONS_TYPE] ?? AsRowActions;
  }
  const cell: Component =
    resolveComponent(column, { components: ctx?.components, types: ctx?.types }) ??
    AsTableCellValue;
  const state = ctx?.state;
  if (!state || !WITH_ONE_VALUE.has(cell)) return cell;
  if (state.quickViewMap.value?.[column.path] && column.valueHelpInfo) {
    if (quickViewParts.parts.value) return quickViewParts.parts.value.cell;
    // Until it is there the cells are as without it.
    quickViewParts.ask((error) => ctx.onNotLoaded?.(error));
  }
  return state.cellStatusMap.value?.[column.path] ? AsCellStatus : cell;
}

/**
 * The cell component of each column, by `column.path` — {@link resolveCellComponent}
 * once per column, not per cell (a 50×10 table avoids ~500 lookups). The same
 * object for as long as the components are: rows render again for another one,
 * and `cellStatus` and `quickView` may be new at each render of the app.
 */
export function useCellComponents(
  getColumns: () => ColumnDef[],
): ComputedRef<Record<string, Component>> {
  const ctx = useTableContextOptional();
  return computed<Record<string, Component>>((before) => {
    const out: Record<string, Component> = {};
    let same = !!before;
    for (const col of getColumns()) {
      const cell = resolveCellComponent(col, ctx);
      out[col.path] = cell;
      if (same && before![col.path] !== cell) same = false;
    }
    return same ? before! : out;
  });
}
