import { createTableRenderer, type UseTableRendererOptions } from "@atscript/ui-core/table";
import type { ColumnDef } from "@atscript/ui";
import { onScopeDispose, type ComputedRef } from "vue";
import { useTableContext } from "./use-table-state";

export type { UseTableRendererOptions } from "@atscript/ui-core/table";

/**
 * Wire a table renderer to its `<AsTableRoot>` the way `<AsTable>` and
 * `<AsWindowTable>` are: pushes the selection mode (which "Select all N
 * matching" needs, clearing the selection on a switch to `"none"`), the row
 * delete and the row-selectable hook into the state, and adds the
 * synthesised row-actions column (`ROW_ACTIONS_PATH`, cell type
 * `ROW_ACTIONS_TYPE`), asking for each row's `$actions` while it is shown.
 * One renderer per state: on unmount it gives back what it set (the default
 * widths its `columns` set included). Returns the columns to render.
 */
export function useTableRenderer(opts: UseTableRendererOptions): ComputedRef<ColumnDef[]> {
  const renderer = createTableRenderer(useTableContext().state, opts);
  onScopeDispose(renderer.start());
  return renderer.columns;
}
