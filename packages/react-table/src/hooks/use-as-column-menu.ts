import type { ColumnDef } from "@atscript/ui";
import { useUnit } from "@atscript/react-form/reactivity";
import { createColumnMenu, type ColumnMenuConfig } from "@atscript/ui-core/table";
import { shallowRef } from "@atscript/ui-core/reactivity";
import type { ColumnWidthEntry, FilterCondition } from "@atscript/ui-table";
import type { AsColumnHandlers } from "./use-as-grid";
import { useView } from "./plain";

export interface UseAsColumnMenuOptions extends AsColumnHandlers {
  column: ColumnDef;
  /** How the table is sorted by it. */
  sort: "asc" | "desc" | null;
  filters: FilterCondition[] | undefined;
  /** Which entries the menu may have. */
  columnMenu: ColumnMenuConfig;
  width: ColumnWidthEntry | undefined;
}

export interface UseAsColumnMenuReturn {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** Which entries there are. */
  showSort: boolean;
  showFilters: boolean;
  showFitWidth: boolean;
  showResetWidth: boolean;
  showHide: boolean;
  /** There is one at least. */
  hasAnyItem: boolean;
  /** How many conditions the column is filtered by. */
  filledCount: number;
  /** Sorts by the column; the direction it already has turns the sort off. */
  sort: (direction: "asc" | "desc") => void;
}

/**
 * The menu of a column's header: which entries it has, and whether it is open. While it is, the
 * letter of an entry does it (A, D, F, C, T, W, H).
 */
export function useAsColumnMenu(options: UseAsColumnMenuOptions): UseAsColumnMenuReturn {
  const menu = useUnit((live) => {
    const open = shallowRef(false);
    const unit = createColumnMenu({
      open,
      column: () => live.column,
      order: () => live.sort,
      filters: () => live.filters,
      config: () => live.columnMenu,
      widthEntry: () => live.width,
      onSort: (direction) => live.onSort(direction),
      onFilter: () => live.onFilter(),
      onFiltersOff: () => live.onFiltersOff(),
      onFitWidth: () => live.onFitWidth,
      onResetWidth: () => live.onResetWidth(),
      onHide: () => live.onHide(),
    });
    return { ...unit, isOpen: open, setOpen: (next: boolean) => void (open.value = next) };
  }, options);
  return useView(menu);
}
