import { computed, onScopeDispose, watch, watchEffect, type ComputedRef, type Ref } from "vue";
import type { Unit } from "@atscript/ui-core/reactivity";
import type { ColumnDef } from "@atscript/ui";
import { reconcileColumnWidthDefaults, type SelectionMode } from "@atscript/ui-table";
import {
  ROW_ACTIONS_PATH,
  ROW_ACTIONS_TYPE,
  type ReactiveTableState,
  type RowActionsColumnPlacement,
  type RowDeleteOpt,
  type RowSelectableHook,
} from "../types";
import { SELECT_COLUMN_WIDTH } from "../utils/select-column-width";
import { resolveRowActions } from "./state/resolve-row-actions";
import { useTableContext } from "./use-table-state";

/** What a renderer pushes into the table (`useTableRenderer`). */
export interface UseTableRendererOptions {
  /**
   * The selection mode — `state.selectMode`. A switch to `"none"` clears the
   * selection; leaving `"multi"` ends a query selection.
   */
  select: () => SelectionMode;
  /**
   * Where the synthesised row-actions column goes, or `false` (default). While
   * it is shown the table asks for each row's `$actions` (`state.includeActions`).
   */
  rowActionsColumn?: () => RowActionsColumnPlacement | false | undefined;
  /** The built-in row delete — `state.rowDelete`. Default `false`. */
  rowDelete?: () => boolean | RowDeleteOpt | undefined;
  /** The per-row selectability hook — `state.rowSelectable`. */
  rowSelectable?: () => RowSelectableHook | undefined;
  /**
   * The columns to render; `undefined` (default) — `state.columns`. Their
   * `label` and `width` set the default column widths.
   */
  columns?: () => ColumnDef[] | undefined;
  /**
   * A windowed renderer — rows by absolute index, loaded as they scroll in
   * (`state.loadRange`): `state.navMode` becomes `"window"`, so the active
   * row, keyboard paging and the loaded rows read the window cache.
   */
  window?: boolean;
}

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

/** A renderer's wiring while started; `columns`: the ones to render. */
export interface TableRenderer extends Unit {
  columns: ComputedRef<ColumnDef[]>;
}

export function createTableRenderer(
  state: ReactiveTableState,
  opts: UseTableRendererOptions,
): TableRenderer {
  const placement = () => opts.rowActionsColumn?.() || false;
  const columns = () => opts.columns?.() ?? state.columns.value;

  // What the cell can show before any row's gate: the row and rows-level
  // actions (rows-level ones join the per-row menu) and the `:row-actions`
  // policy's app-owned `extra` ones, after its `include` / `exclude`.
  const cellActions = computed(() => {
    const r = resolveRowActions(state, undefined);
    return [...(r.default ? [r.default] : []), ...r.others, ...r.rows, ...r.extra];
  });

  // 'merge-select': the column only in select="none". In select="multi" the
  // checkbox column owns the leading gutter; the actions surface through the
  // toolbar `<AsTableActions>` (selection-aware) instead.
  const shown = computed(() => {
    const at = placement();
    if (!at || cellActions.value.length === 0) return false;
    return at !== "merge-select" || opts.select() === "none";
  });

  // Width adapts to the row-action shape so the column hugs its content:
  //   - 0 or >1 actions OR single icon action → 4em (matches the multi-select
  //     checkbox column `as-th-select`/`as-td-select`, so square icon
  //     buttons line up with checkboxes visually).
  //   - single label-only action (e.g. customers' "View orders") → 8em
  //     (fits typical short labels with the chrome-button padding).
  // The column never enters `state.columnWidths`: `col.width` reaches the TH
  // through `resolveColumnWidth`'s fallback, and `table-layout: fixed` then
  // locks the column to it.
  const actionsCol = computed<ColumnDef>(() => {
    const acts = cellActions.value;
    const isLabelOnly = acts.length === 1 && !acts[0].icon;
    return {
      path: ROW_ACTIONS_PATH,
      label: "",
      type: ROW_ACTIONS_TYPE,
      sortable: false,
      filterable: false,
      nullable: false,
      order: 0,
      fixed: true,
      width: isLabelOnly ? "8em" : SELECT_COLUMN_WIDTH,
    };
  });

  const rendered = computed(() => {
    const base = columns();
    if (!shown.value) return base;
    return placement() === "last" ? [...base, actionsCol.value] : [actionsCol.value, ...base];
  });

  // Default widths follow the shown columns (an empty or absent override: the
  // table's own); `allColumns` re-runs it after a TableDef init. A resized width stays.
  const reconcileWidths = (cols: ColumnDef[]) => {
    const next = reconcileColumnWidthDefaults(cols, state.columnWidths.value);
    if (next !== state.columnWidths.value) state.columnWidths.value = next;
  };

  /** The last selection mode seen; `undefined` before the first start. */
  let mode: SelectionMode | undefined;

  function start(): () => void {
    // One renderer per state: what it sets goes back to what it found.
    const owned: Ref<unknown>[] = [
      state.rowDelete,
      state.rowSelectable,
      state.selectMode,
      state.includeActions,
      state.navMode,
    ];
    const found = owned.map((r) => r.value);
    // Window mode: `clampActive` caps by `totalCount` (rows load on demand)
    // instead of the loaded page.
    if (opts.window) state.navMode.value = "window";

    const stops = [
      // The selection model owns the predicate's rule, so click / Space / Enter /
      // select-all all gate on it.
      watchEffect(() => {
        state.rowDelete.value = opts.rowDelete?.() ?? false;
        state.rowSelectable.value = opts.rowSelectable?.();
      }),
      watch(
        opts.select,
        (next) => {
          const prev = mode;
          mode = next;
          // The mode also feeds `state.canSelectAllMatching` (multi only).
          state.selectMode.value = next;
          // mount: never clobber seeded selections
          if (prev === undefined || prev === next) return;
          if (next === "none") state.clearSelection();
          // A query selection exists only in multi-select.
          else if (next !== "multi" && state.querySelection.value) {
            state.querySelection.value = null;
          }
        },
        { immediate: true },
      ),
      watch(
        [() => opts.columns?.(), state.allColumns],
        ([cols, all]) => reconcileWidths(cols?.length ? cols : all),
        { immediate: true },
      ),
      // `?$actions=true` follows the column, so tables without one don't pay the
      // per-row payload cost.
      watchEffect(() => {
        state.includeActions.value = shown.value;
      }),
    ];
    return () => {
      for (const stop of stops) stop();
      owned.forEach((r, i) => {
        r.value = found[i];
      });
      reconcileWidths(state.allColumns.value);
    };
  }

  return { columns: rendered, start };
}
