<script setup lang="ts">
import { onScopeDispose, ref, watch } from "vue";
import { useResizeObserver } from "@vueuse/core";
import { DEFAULT_ROW_HEIGHT_PX, type SelectionMode } from "@atscript/ui-table";
import { createWindowSize } from "@atscript/ui-core/table";
import type {
  CellStatusMap,
  ColumnMenuConfig,
  EnterAction,
  QueryErrorKind,
  QuickViewMap,
  RowActionsColumnPlacement,
  RowAttrsHook,
  RowClassHook,
  RowDeleteOpt,
  RowSelectableHook,
  RowStatusHook,
  SelectOn,
} from "../types";
import { useRegisterMainActionListener, useTableContext } from "../composables/use-table-state";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { useTableOfflineNote } from "../composables/use-table-offline-note";
import { useTableRenderer } from "../composables/use-table-renderer";
import AsWindowTableBase from "./internal/as-window-table-base.vue";
import AsOfflineNote from "./internal/as-offline-note.vue";
import AsSelectionBanner from "./internal/as-selection-banner.vue";
import { AsTableQuickView } from "./internal/as-table-quick-view";

type Row = Record<string, unknown>;

const props = withDefaults(
  defineProps<{
    /** Pixel height of one row. Defaults to `DEFAULT_ROW_HEIGHT_PX`. */
    rowHeight?: number;
    /** Number of rows the viewport advances per wheel-tick. */
    wheelRowsPerTick?: number;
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
     * Force exactly N rows tall. Equivalent to setting both `min-rows` and
     * `max-rows` to N — overrides both when set. The table reserves N rows
     * worth of height even when empty.
     */
    rows?: number;
    /**
     * Minimum row count. The table is at least this tall even when empty
     * or when fewer rows would fit the available area.
     */
    minRows?: number;
    /**
     * Maximum row count. The table caps at this many rows tall even if the
     * available area would fit more; with fewer rows it is as tall as they are
     * (`min-rows` still counts). While the first rows load it has the height of
     * all of them. Useful for value-help dialogs.
     */
    maxRows?: number;
    columnMenu?: ColumnMenuConfig;
    /** Allow header drag-and-drop column reorder. Default true. */
    reorderable?: boolean;
    /** Allow header drag-resize. Default true. */
    resizable?: boolean;
    /** Pixel floor for the resize clamp. Default 48. */
    columnMinWidth?: number;
    /**
     * Override Enter-key semantics. Default `"main-action"`. Pass
     * `"toggle-select"` to make Enter mirror Space (pick/unpick the active
     * row) — used by value-help dialog tables where Enter shouldn't fire a
     * main action.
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
     * Synthesised row-actions pseudo-column, as on `<AsTable>`. `'first'` /
     * `'last'` prepend or append a fixed `__actions` column rendering
     * `controls.rowActions` (the `@DbAction` row actions, per-row gated by
     * `$actions`). `'merge-select'` only renders it when `select === "none"`,
     * sharing the leading gutter with the checkbox column.
     *
     * The column is locked: no header dropdown, no resize, no drag-reorder,
     * NOT in the `columnNames` v-model. Hidden entirely when
     * the cell has no action to show (no row / rows-level action, no
     * `:row-actions` `extra` one).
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
     * the header select-all.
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
    rowHeight: DEFAULT_ROW_HEIGHT_PX,
    // Native browsers report `deltaY` in already-quantized line/pixel units;
    // multiplying further makes scroll feel runaway.
    wheelRowsPerTick: 1,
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
  (e: "row-click", row: Row, event: MouseEvent): void;
  (e: "row-dblclick", row: Row, event: MouseEvent): void;
  (e: "main-action", row: Row, absIndex: number, event: KeyboardEvent | MouseEvent): void;
  /**
   * Fired whenever ANY fetch fails — initial load, refresh (a silent one
   * too), load-more, or a per-block scroll fetch. The `kind` arg disambiguates so consumers
   * can format toasts differently per source. Sourced from
   * `state.lastError`; one emit per new error.
   */
  (e: "error", error: Error, kind: QueryErrorKind): void;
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
  window: true,
});

useRegisterMainActionListener(
  state,
  (req) => emit("main-action", req.row, req.absIndex, req.event),
  useHasEmitListener("onMainAction"),
);

const containerRef = ref<HTMLElement | null>(null);

// The selection banner and the note sit inside the clamped container, above the rows:
// their height is part of the chrome the row constraints must leave room for.
const aboveRef = ref<HTMLElement | null>(null);
const aboveHeight = ref(0);
useResizeObserver(aboveRef, (entries) => {
  const el = entries[0]?.target as HTMLElement | undefined;
  aboveHeight.value = el?.offsetHeight ?? 0;
});
const size = createWindowSize(state, {
  container: containerRef,
  limits: () => ({ rows: props.rows, minRows: props.minRows, maxRows: props.maxRows }),
  extraHeight: aboveHeight,
});
onScopeDispose(size.start());

// Re-emit any fetch error (initial / query / queryNext / loadRange) so
// consumers can pipe into toasts. `lastError` is only set on failures; a
// successful retry does NOT clear it, so the watcher only fires when a NEW
// failure happens (each set creates a new `{error, kind}` object).
watch(
  () => state.lastError.value,
  (info) => {
    if (info) emit("error", info.error, info.kind);
  },
);
</script>

<template>
  <div ref="containerRef" class="as-table-outer-wrap as-window-table-outer-wrap">
    <div ref="aboveRef" class="as-window-table-above">
      <AsSelectionBanner scope="loaded">
        <template v-if="$slots['selection-banner']" #default="bannerProps">
          <slot name="selection-banner" v-bind="bannerProps" />
        </template>
      </AsSelectionBanner>
      <AsOfflineNote v-if="offlineNote" :note="offlineNote" />
    </div>
    <AsWindowTableBase
      :columns="effectiveColumns"
      :row-height="rowHeight"
      :wheel-rows-per-tick="wheelRowsPerTick"
      :column-menu="columnMenu"
      :reorderable="reorderable"
      :resizable="resizable"
      :column-min-width="columnMinWidth"
      :select="select"
      :select-on="selectOn"
      :headless="headless"
      :enter-action="enterAction"
      :row-class="rowClass"
      :row-attrs="rowAttrs"
      :row-status="rowStatus"
      @row-click="(row: Row, ev: MouseEvent) => emit('row-click', row, ev)"
      @row-dblclick="(row: Row, ev: MouseEvent) => emit('row-dblclick', row, ev)"
      @viewport-metrics-change="size.onMetrics"
    >
      <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
        <slot :name="name" v-bind="slotProps ?? {}" />
      </template>
    </AsWindowTableBase>
    <div v-if="state.loading.value" class="as-table-query-overlay">
      <slot name="query-loading">
        <span class="as-table-query-overlay-icon" aria-hidden="true" />
      </slot>
    </div>
    <AsTableQuickView :slots="$slots" />
  </div>
</template>
