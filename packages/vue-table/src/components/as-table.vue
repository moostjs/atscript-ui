<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type { SelectionMode } from "@atscript/ui-table";
import {
  type CellStatusMap,
  type ColumnMenuConfig,
  type EnterAction,
  type QuickViewMap,
  type RowActionsColumnPlacement,
  type RowAttrsHook,
  type RowClassHook,
  type RowDeleteOpt,
  type RowSelectableHook,
  type RowStatusHook,
  type SelectOn,
} from "../types";
import { useRegisterMainActionListener, useTableContext } from "../composables/use-table-state";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { createColumnHandlers } from "@atscript/ui-core/table";
import { useTableOfflineNote } from "../composables/use-table-offline-note";
import { useTableRenderer } from "../composables/use-table-renderer";
import AsTableBase from "./internal/as-table-base.vue";
import AsOfflineNote from "./internal/as-offline-note.vue";
import AsSelectionBanner from "./internal/as-selection-banner.vue";
import { AsTableQuickView } from "./internal/as-table-quick-view";

const props = withDefaults(
  defineProps<{
    rows?: Record<string, unknown>[];
    /**
     * The columns to render instead of `state.columns` (e.g. relabelled).
     * Their `label` and `width` set the default column widths.
     */
    columns?: ColumnDef[];
    stickyHeader?: boolean;
    virtualRowHeight?: number;
    virtualOverscan?: number;
    columnMenu?: ColumnMenuConfig;
    /** Allow header drag-and-drop column reorder. Default true. */
    reorderable?: boolean;
    /** Allow header drag-resize. Default true. */
    resizable?: boolean;
    /** Pixel floor for the resize clamp. Default 48. */
    columnMinWidth?: number;
    /**
     * Selection mode — rendering concern owned by the renderer. `"multi"`
     * shows a leading checkbox column and turns row clicks into selection
     * toggles; `"none"` (default) hides the column and routes clicks
     * through the main-action path. A switch to `"none"` clears the
     * selection; a table that starts with `"none"` leaves the one it was
     * given (`selectedRows`) as it is.
     */
    select?: SelectionMode;
    /** See {@link SelectOn}. */
    selectOn?: SelectOn;
    /**
     * What Enter does on the active row. Default `"main-action"`: it opens the row, or toggles it
     * in a table without anything to open. `"toggle-select"`: the same as Space.
     * `"passthrough"`: nothing, the key is left to the page.
     */
    enterAction?: EnterAction;
    /**
     * Built-in row-delete: `false` (off, default), `true` (on with defaults),
     * or a `RowDeleteOpt` overriding label/icon/intent/promptText. The
     * synthesised `__remove` action only appears when the consumer opts in
     * AND `tableDef.canRemove === true`. Pushed into `state.rowDelete` via
     * a watcher — the action set live-updates as the prop flips.
     */
    rowDelete?: boolean | RowDeleteOpt;
    /**
     * Synthesised row-actions pseudo-column. `'first'` / `'last'` prepend or
     * append a fixed `__actions` column rendering `controls.rowActions`.
     * `'merge-select'` only renders the column when `select === "none"` —
     * sharing the leading gutter with the multi-select checkbox column so the
     * row gutter shows a checkbox in `select="multi"` mode and an action
     * trigger in `select="none"` mode (toggled at the consumer level).
     *
     * The column is locked: no header dropdown, no resize, no drag-reorder,
     * NOT in the `columnNames` v-model. Hidden entirely when
     * the cell has no action to show (no row / rows-level action, no
     * `:row-actions` `extra` one).
     *
     * Wrapper-only prop — not forwarded by `<AsTableRoot>`. Raw consumers
     * compose their own column layout.
     */
    rowActionsColumn?: RowActionsColumnPlacement | false;
    /**
     * Render without a header row. Omits `<thead>` entirely (not
     * `display:none`); column widths are carried by the `<colgroup>`, so data
     * columns keep their annotated/seeded widths. Header-driven interactions
     * (sort/filter/reorder/resize) are unavailable in headless mode.
     */
    headless?: boolean;
    /**
     * Per-row selectability. Return `false` — or a string, surfaced as the
     * disabled reason on the row's selection control — to make a row not
     * selectable. Enforced on every path: row click, Space/Enter toggle, and
     * the header select-all (which also stops counting ineligible rows).
     *
     * @example
     * `:row-selectable="(row) => row.locked ? 'Locked by another user' : true"`
     */
    rowSelectable?: RowSelectableHook;
    /**
     * Extra classes for the row element — string, array, or
     * `{ class: boolean }` map, merged with the framework's own row classes.
     */
    rowClass?: RowClassHook;
    /**
     * Extra attributes for the row element. The framework's own `id`, `role`,
     * `aria-*`, `data-*`, `class` and `style` always win, so a hook can
     * decorate a row but never rewrite its accessibility contract.
     */
    rowAttrs?: RowAttrsHook;
    /**
     * The status of cells, a function per column path: `good`, `warning`, `error`, `info` or
     * `neutral`, with a text that says why when it needs one, or nothing. Our own cells show it with
     * colour and icon; one of yours asks `state.cellStatus(row, column)`.
     *
     * @example
     * `:cell-status="{ stock: (row) => (row.stock < 10 ? 'warning' : undefined) }"`
     */
    cellStatus?: CellStatusMap;
    /**
     * The columns whose cells open a quick view of the record they name, by column path: `true` for
     * the facts that its model marks (`@ui.dict.*`), a list of fields, or
     * `{ fields, href, name, hover }`.
     *
     * @example
     * `:quick-view="{ customerId: { href: '/customers/$1' }, productId: ['price', 'stock'] }"`
     */
    quickView?: QuickViewMap;
    /**
     * The status of a row: a mark at its side. A screen reader does not say it: show the column it
     * comes from, too.
     */
    rowStatus?: RowStatusHook;
  }>(),
  {
    stickyHeader: true,
    virtualOverscan: 5,
    reorderable: true,
    resizable: true,
    columnMinWidth: 48,
    select: "none",
    selectOn: "row",
    rowDelete: false,
    rowActionsColumn: false,
    headless: false,
  },
);

const emit = defineEmits<{
  (e: "row-click", row: Record<string, unknown>, event: MouseEvent): void;
  (e: "row-dblclick", row: Record<string, unknown>, event: MouseEvent): void;
  (
    e: "main-action",
    row: Record<string, unknown>,
    absIndex: number,
    event: KeyboardEvent | MouseEvent,
  ): void;
}>();

const { state } = useTableContext();
const offlineNote = useTableOfflineNote();

const effectiveColumns = useTableRenderer({
  select: () => props.select,
  rowActionsColumn: () => props.rowActionsColumn,
  rowDelete: () => props.rowDelete,
  rowSelectable: () => props.rowSelectable,
  cellStatus: () => props.cellStatus,
  quickView: () => props.quickView,
  columns: () => props.columns,
});

// The page as the state orders it (`renderedResults`: a sorter on a
// client-owned `:display-columns` column re-orders it — those never reach the
// server), the order `getActiveRow` reads; `:rows` of the caller's get the
// same local sort.
const effectiveRows = computed<Record<string, unknown>[]>(() =>
  props.rows ? state.applyLocalSort(props.rows) : state.renderedResults.value,
);

useRegisterMainActionListener(
  state,
  (req) => emit("main-action", req.row, req.absIndex, req.event),
  useHasEmitListener("onMainAction"),
);

const { onSort, onHide, onFilter, onFiltersOff, onResetWidth, onReorder, onClearFilters } =
  createColumnHandlers(state);
</script>

<template>
  <div class="as-table-outer-wrap">
    <AsSelectionBanner scope="page">
      <template v-if="$slots['selection-banner']" #default="bannerProps">
        <slot name="selection-banner" v-bind="bannerProps" />
      </template>
    </AsSelectionBanner>
    <AsOfflineNote v-if="offlineNote" :note="offlineNote" />
    <AsTableBase
      render-mode="standalone"
      :columns="effectiveColumns"
      :rows="effectiveRows"
      :sorters="state.sorters.value"
      :selected-rows="state.selectedRows.value"
      :select="props.select"
      :select-on="props.selectOn"
      :enter-action="props.enterAction"
      :row-value-fn="state.rowValueFn"
      :querying="state.loading.value"
      :query-error="state.queryError.value ?? state.metadataError.value"
      :on-retry="state.metadataError.value ? undefined : state.query"
      :sticky-header="stickyHeader"
      :headless="headless"
      :virtual-row-height="virtualRowHeight"
      :virtual-overscan="virtualOverscan"
      :filters="state.filters.value"
      :search-term="state.searchTerm.value"
      :on-clear-filters="onClearFilters"
      :column-menu="columnMenu"
      :reorderable="reorderable"
      :resizable="resizable"
      :column-min-width="columnMinWidth"
      :column-widths="state.columnWidths.value"
      :row-class="rowClass"
      :row-attrs="rowAttrs"
      :row-status="rowStatus"
      :slot-source="$slots"
      @sort="onSort"
      @hide="onHide"
      @filter="onFilter"
      @filters-off="onFiltersOff"
      @reorder="onReorder"
      @resize="state.setColumnWidth"
      @reset-width="onResetWidth"
      @row-click="(row: Record<string, unknown>, ev: MouseEvent) => emit('row-click', row, ev)"
      @row-dblclick="
        (row: Record<string, unknown>, ev: MouseEvent) => emit('row-dblclick', row, ev)
      "
    >
      <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
        <slot :name="name" v-bind="slotProps ?? {}" />
      </template>
    </AsTableBase>
    <div v-if="state.loading.value" class="as-table-query-overlay">
      <slot name="query-loading">
        <span class="as-table-query-overlay-icon" aria-hidden="true" />
      </slot>
    </div>
    <AsTableQuickView :slots="$slots" />
  </div>
</template>
