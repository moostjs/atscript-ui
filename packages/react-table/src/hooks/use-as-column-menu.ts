import type { ColumnDef } from "@atscript/ui";
import { useUnit } from "@atscript/react-form/reactivity";
import { createColumnMenu, type ColumnMenuConfig } from "@atscript/ui-core/table";
import { shallowRef } from "@atscript/ui-core/reactivity";
import type { ColumnWidthEntry, FilterCondition } from "@atscript/ui-table";
import type { AsColumnHandlers } from "./use-as-grid";
import { useView } from "./plain";

export interface UseAsColumnMenuOptions extends AsColumnHandlers {
  column: ColumnDef;
  order: "asc" | "desc" | null;
  filters: FilterCondition[] | undefined;
  config: ColumnMenuConfig;
  widthEntry: ColumnWidthEntry | undefined;
}

/**
 * The menu of a column's header: which entries it has, and whether it is open. While it is, the
 * first letter of an entry does it (A, D, F, C, W, H).
 */
export function useAsColumnMenu(options: UseAsColumnMenuOptions) {
  const menu = useUnit((live) => {
    const open = shallowRef(false);
    const unit = createColumnMenu({
      open,
      column: () => live.column,
      order: () => live.order,
      filters: () => live.filters,
      config: () => live.config,
      widthEntry: () => live.widthEntry,
      onSort: (direction) => live.onSort(direction),
      onFilter: () => live.onFilter(),
      onFiltersOff: () => live.onFiltersOff(),
      onResetWidth: () => live.onResetWidth(),
      onHide: () => live.onHide(),
    });
    return { ...unit, open, setOpen: (next: boolean) => void (open.value = next) };
  }, options);
  return useView(menu);
}
