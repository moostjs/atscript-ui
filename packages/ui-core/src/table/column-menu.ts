import { computed, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import {
  isColumnFilterable,
  isFilled,
  type ColumnWidthEntry,
  type FilterCondition,
} from "@atscript/ui-table";
import type { ColumnMenuConfig } from "./types";
import { createOpenShortcuts, hasCommandKey } from "./open-shortcuts";

export interface ColumnMenuOptions {
  open: Ref<boolean>;
  column: () => ColumnDef;
  /** How the table is sorted by the column. */
  order: () => "asc" | "desc" | null | undefined;
  filters: () => FilterCondition[] | undefined;
  config: () => ColumnMenuConfig;
  widthEntry: () => ColumnWidthEntry | undefined;
  onSort: (direction: "asc" | "desc" | null) => void;
  onFilter: () => void;
  onFiltersOff: () => void;
  /** Makes the column as wide as its content; none where columns cannot be resized. */
  onFitWidth: () => (() => void) | undefined;
  onResetWidth: () => void;
  onHide: () => void;
}

/**
 * The menu of a column header: which entries it has, and their one-letter keys, which work while
 * it is open.
 */
export interface ColumnMenu extends Unit {
  showSort: ComputedRef<boolean>;
  showFilters: ComputedRef<boolean>;
  showFitWidth: ComputedRef<boolean>;
  showResetWidth: ComputedRef<boolean>;
  showHide: ComputedRef<boolean>;
  hasAnyItem: ComputedRef<boolean>;
  /** Conditions the column is filtered by. */
  filledCount: ComputedRef<number>;
  /** Sorts by the column; the direction it already has turns the sort off. */
  sort: (direction: "asc" | "desc") => void;
}

export function createColumnMenu(opts: ColumnMenuOptions): ColumnMenu {
  const showSort = computed(() => !!opts.config().sort && opts.column().sortable);
  const showFilters = computed(() => !!opts.config().filters && isColumnFilterable(opts.column()));
  const showHide = computed(() => !!opts.config().hide);
  const showFitWidth = computed(() => !!opts.config().resetWidth && !!opts.onFitWidth());
  const showResetWidth = computed(() => {
    const entry = opts.widthEntry();
    return !!opts.config().resetWidth && !!entry && entry.w !== entry.d;
  });
  const filledCount = computed(() => opts.filters()?.filter(isFilled).length ?? 0);
  const hasAnyItem = computed(
    () =>
      showSort.value ||
      showFilters.value ||
      showFitWidth.value ||
      showResetWidth.value ||
      showHide.value,
  );

  function sort(direction: "asc" | "desc") {
    opts.onSort(direction === opts.order() ? null : direction);
  }

  function entryOf(key: string): (() => void) | false {
    switch (key) {
      case "a":
        return showSort.value && (() => sort("asc"));
      case "d":
        return showSort.value && (() => sort("desc"));
      case "f":
        return showFilters.value && opts.onFilter;
      case "c":
        return showFilters.value && filledCount.value > 0 && opts.onFiltersOff;
      case "t":
        return showFitWidth.value && opts.onFitWidth()!;
      case "w":
        return showResetWidth.value && opts.onResetWidth;
      case "h":
        return showHide.value && opts.onHide;
      default:
        return false;
    }
  }
  const shortcuts = createOpenShortcuts(opts.open, (event) => {
    const run = !hasCommandKey(event) && entryOf(event.key.toLowerCase());
    if (!run) return;
    run();
    event.preventDefault();
    opts.open.value = false;
  });

  return {
    showSort,
    showFilters,
    showFitWidth,
    showResetWidth,
    showHide,
    hasAnyItem,
    filledCount,
    sort,
    start: () => shortcuts.start(),
  };
}
