import { computed, type ComputedRef } from "../reactivity";
import type { ColumnDef } from "@atscript/ui";
import type { SelectionMode } from "@atscript/ui-table";
import { isOfflineError } from "../network";
import type { ReactiveTableState, SelectAllState } from "./types";
import {
  hasRowHooks,
  PLAIN_ROW_META,
  resolveRowMeta,
  type RowHooks,
  type RowMeta,
} from "./row-meta";

type Row = Record<string, unknown>;

export interface WindowRowsOptions {
  columns: () => ColumnDef[];
  select: () => SelectionMode;
  hooks: () => RowHooks;
  /** One more row than fits, cut off by the box (`createWindowViewport`'s `peekRow`). */
  peekRow: () => boolean;
}

/** One rendered row of a window table. */
export interface WindowSlot extends RowMeta {
  /** Position in the window: the row's key, so that a scroll reuses the elements. */
  s: number;
  /** Row index in the whole dataset. */
  abs: number;
  /** The row the box cuts off. */
  peek: boolean;
  /** `undefined` while the row is not loaded. */
  row: Row | undefined;
  pk: unknown;
  /** Loading the row failed. */
  errored: boolean;
  /** What stands in place of the failed rows, at the first one of them: "Not available offline". */
  note: string;
  selected: boolean;
  /** `undefined` for a table without selection. */
  ariaSelected: "true" | "false" | undefined;
}

export interface WindowRows {
  /** The rows in view, loaded or not. */
  slots: ComputedRef<WindowSlot[]>;
  /** {@link slots} as they are with `rows`, all of the table, in the place of the loaded ones. */
  slotsOf: (rows: readonly Row[]) => WindowSlot[];
  /** The active row's element id, while the row is rendered. */
  activeRowId: ComputedRef<string | undefined>;
  /** The columns as the header shows them. */
  headerColumns: ComputedRef<ColumnDef[]>;
  /** The header checkbox; `undefined` when the header has none. */
  selectAllState: ComputedRef<SelectAllState | undefined>;
  /** The header checkbox was pressed. */
  toggleAll: () => void;
}

const unsortable = (column: ColumnDef): ColumnDef => ({ ...column, sortable: false });

/** What a window table renders: the rows between `state.topIndex` and the end of the viewport. */
export function createWindowRows(state: ReactiveTableState, opts: WindowRowsOptions): WindowRows {
  // No sort affordance on a column the one rule (`state.sortableColumns`) leaves out: a local
  // sort of a client-owned column would do nothing here.
  const headerColumns = computed(() => {
    const sortable = new Set(state.sortableColumns.value.map((c) => c.path));
    return opts.columns().map((c) => (!c.sortable || sortable.has(c.path) ? c : unsortable(c)));
  });

  const allLoaded = computed(() => {
    if (opts.select() !== "multi") return false;
    const total = state.totalCount.value;
    const cache = state.windowCache.value;
    if (total <= 0 || cache.size < total) return false;
    for (let i = 0; i < total; i++) if (!cache.has(i)) return false;
    return true;
  });

  /**
   * The header acts on the loaded rows. It has a checkbox only when these are all rows — acting
   * on whatever is loaded would pick rows the user never saw — or while a query selection is held
   * (it covers the other rows anyway), or in a table that offers "Select all N matching": picking
   * the loaded rows is the step before that offer.
   */
  const hasHeaderControl = computed(
    () =>
      opts.select() === "multi" &&
      (!!state.querySelection.value || allLoaded.value || state.canSelectAllMatching.value),
  );
  const selectAllState = computed<SelectAllState | undefined>(() =>
    hasHeaderControl.value ? state.selectAllState() : undefined,
  );

  function slotsOf(rows?: readonly Row[]): WindowSlot[] {
    const viewport = state.viewportRowCount.value;
    if (viewport <= 0) return [];
    const total = rows ? rows.length : state.totalCount.value;
    // Fewer rows than before: scrolled no further than they go.
    const top = rows
      ? Math.max(0, Math.min(state.topIndex.value, total - viewport))
      : state.topIndex.value;
    // No peek row at the end of the data: the last row is then fully visible.
    const count = Math.min(viewport + (opts.peekRow() ? 1 : 0), Math.max(total - top, 0));
    const { rowValueFn, isPkSelected } = state;
    const hasSelection = opts.select() !== "none";
    const hooks = opts.hooks();
    const hasHooks = hasRowHooks(state, hooks);
    const out: WindowSlot[] = [];
    let isTold = false;
    for (let s = 0; s < count; s++) {
      const abs = top + s;
      const row = rows ? rows[abs] : state.dataAt(abs);
      const pk = row === undefined ? undefined : rowValueFn(row);
      const selected = hasSelection && row !== undefined && isPkSelected(pk);
      const meta =
        hasHooks && row !== undefined
          ? resolveRowMeta(state, hooks, row, abs, () => selected)
          : PLAIN_ROW_META;
      const error = row === undefined ? state.errorAt(abs) : null;
      const note: string = !isTold && isOfflineError(error) ? error!.message : "";
      isTold ||= note !== "";
      out.push({
        s,
        abs,
        peek: s === viewport,
        row,
        pk,
        errored: error !== null,
        note,
        selected,
        ariaSelected: hasSelection ? (selected ? "true" : "false") : undefined,
        selectable: meta.selectable,
        cls: meta.cls,
        attrs: meta.attrs,
      });
    }
    return out;
  }
  const slots = computed(() => slotsOf());

  const activeRowId = computed(() => {
    const active = state.activeIndex.value;
    const rendered = slots.value.some((slot) => slot.abs === active && slot.row !== undefined);
    return rendered ? state.rowId(active) : undefined;
  });

  return {
    slots,
    slotsOf,
    activeRowId,
    headerColumns,
    selectAllState,
    toggleAll() {
      if (hasHeaderControl.value) state.toggleAll();
    },
  };
}
