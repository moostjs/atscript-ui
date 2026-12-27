<script setup lang="ts">
import { computed, ref, useSlots } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { filledFilterCount, getCellValue, type SelectionMode } from "@atscript/ui-table";
import type {
  ColumnMenuConfig,
  EnterAction,
  RowAttrsHook,
  RowClassHook,
  RowStatusHook,
  SelectOn,
} from "../../types";
import { useTableContext } from "../../composables/use-table-state";
import {
  clickRow,
  createColumnHandlers,
  createFillColumn,
  createWindowRows,
  createWindowViewport,
  doubleClickRow,
  isStrayClick,
  hasCellBindings,
  type WindowMetrics,
} from "@atscript/ui-core/table";
import { useCellComponents } from "../../composables/use-cell-components";
import { useCellText } from "../../composables/use-cell-text";
import AsTableCellValue from "../defaults/as-table-cell-value.vue";
import { useMountedUnit } from "../../composables/use-mounted-unit";
import { ROW_POOL_CELL_STYLE } from "../../utils/row-pool";
import AsTableColgroup from "./as-table-colgroup.vue";
import AsTableHeader from "./as-table-header.vue";
import AsTableStatus from "./as-table-status.vue";
import AsSelectCell from "./as-select-cell.vue";
import AsWindowSkeletonRow from "./as-window-skeleton-row.vue";
import AsWindowScrollbar from "./as-window-scrollbar.vue";

type Row = Record<string, unknown>;

const props = withDefaults(
  defineProps<{
    /**
     * Columns to render. Defaults to `state.columns`; the `<AsWindowTable>`
     * wrapper passes its effective list (with the synthesised `__actions`
     * column when `rowActionsColumn` is set).
     */
    columns?: ColumnDef[];
    /** Pixel height of one row. */
    rowHeight: number;
    /** Number of rows the viewport advances per wheel-tick. */
    wheelRowsPerTick?: number;
    columnMenu?: ColumnMenuConfig;
    reorderable?: boolean;
    resizable?: boolean;
    columnMinWidth?: number;
    /**
     * Selection mode — owned by the renderer wrapper (`<AsWindowTable>`)
     * and forwarded down. Drives whether the leading checkbox column is
     * visible, whether row clicks toggle selection, and the
     * `aria-multiselectable` attribute. Passed at call time to state's
     * mode-aware methods (`handleNavKey`, `toggleActiveSelection`).
     */
    select?: SelectionMode;
    /** See {@link SelectOn}. */
    selectOn?: SelectOn;
    /**
     * Override Enter-key semantics inside the table. Default `"main-action"`
     * (raises `@main-action` if the parent listens, otherwise toggles
     * selection). Value-help dialogs pass `"toggle-select"` so Enter mirrors
     * Space — pick/unpick the active row into the chip model — regardless of
     * whether anyone listens for `main-action`.
     */
    enterAction?: EnterAction;
    /**
     * When true, omit the `<thead>` entirely (not `display:none`). The
     * `<colgroup>` carries column widths, so data columns keep their
     * annotated/seeded widths without a header. Header-driven interactions
     * (sort/filter/reorder/resize) don't exist in this mode.
     */
    headless?: boolean;
    /** Extra classes for the row element. */
    rowClass?: RowClassHook;
    /**
     * Extra attributes for the row element; the framework's own `id`, `role`,
     * `aria-*`, `data-*`, `class` and `style` win.
     */
    rowAttrs?: RowAttrsHook;
    /** The status of the row: a mark at its side. */
    rowStatus?: RowStatusHook;
  }>(),
  {
    reorderable: true,
    resizable: true,
    columnMinWidth: 48,
    wheelRowsPerTick: 3,
    select: "none",
    selectOn: "row",
    headless: false,
  },
);

const emit = defineEmits<{
  (e: "row-click", row: Row, event: MouseEvent): void;
  (e: "row-dblclick", row: Row, event: MouseEvent): void;
  /**
   * Raw (uncapped) measurement of how many rows fit, plus the chrome height
   * that must surround them. The Tier-1 wrapper applies min/max-rows clamps
   * and writes container styles — this base does NOT own outer geometry.
   */
  (e: "viewport-metrics-change", metrics: WindowMetrics): void;
}>();

const slots = useSlots();
const { state } = useTableContext();
// `@ui.table.classes` / `styles` / `attr` per cell (`state.cellBindings`), skipped without any.
const hasAnyCellBindings = computed(() => hasCellBindings(state.tableDef.value));
const columns = computed(() => props.columns ?? state.columns.value);
const cellComponents = useCellComponents(() => columns.value);
// The default cell's text, rendered inline (`AsTableCellValue` without its component).
const { cellText } = useCellText();

const hasValue = computed(() => props.select !== "none");

// `@ui.table.fill`: the fill column takes the spare width — no filler column then.
const { fillPath, withFiller, tableStyle } = createFillColumn({
  columns: () => columns.value,
  columnWidths: () => state.columnWidths.value,
  hasSelect: () => hasValue.value,
});
const hasActiveFilters = computed(() => filledFilterCount(state.filters.value) > 0);

const cellSlotFlags = computed(() => {
  const out: Record<string, boolean> = {};
  for (const c of columns.value) out[c.path] = !!slots[`cell-${c.path}`];
  return out;
});

const rowStyle = computed(() => ({ height: `${props.rowHeight}px` }));

const wrapperRef = ref<HTMLElement | null>(null);
const poolRef = ref<HTMLElement | null>(null);

// The base owns its DOM, so it measures it; the Tier-1 wrapper applies its rows / minRows /
// maxRows to the result and sizes the container.
const viewport = createWindowViewport(state, {
  wrapper: wrapperRef,
  pool: poolRef,
  rowHeight: () => props.rowHeight,
  wheelRowsPerTick: () => props.wheelRowsPerTick,
  columns: () => columns.value,
  onMetrics: (metrics) => emit("viewport-metrics-change", metrics),
});
useMountedUnit(viewport);

const {
  slots: visibleSlots,
  activeRowId,
  headerColumns,
  selectAllState,
  toggleAll,
} = createWindowRows(state, {
  columns: () => columns.value,
  select: () => props.select,
  hooks: () => ({ rowClass: props.rowClass, rowAttrs: props.rowAttrs, rowStatus: props.rowStatus }),
  peekRow: () => viewport.peekRow.value,
});

function onKeydown(event: KeyboardEvent) {
  viewport.press(-1);
  // Enter / Space on a control inside a cell stays with that control — the
  // nav handler guards them against interactive targets (see
  // `isInteractiveKeyTarget`), walking up to the element this handler is
  // bound on.
  state.handleNavKey(event, {
    enterAction: props.enterAction,
    mode: props.select,
    selectOn: props.selectOn,
  });
}

function onRowClick(row: Row, event: MouseEvent, absIdx: number) {
  if (isStrayClick(event)) return;
  emit("row-click", row, event);
  clickRow(state, row, absIdx, props, event);
}

function onRowDblClick(row: Row, event: MouseEvent, absIdx: number) {
  if (isStrayClick(event)) return;
  emit("row-dblclick", row, event);
  doubleClickRow(state, absIdx, event);
}

const { onSort, onHide, onFilter, onFiltersOff, onResetWidth, onReorder, onClearFilters } =
  createColumnHandlers(state);
</script>

<template>
  <div class="as-window-table-scroll-area">
    <div ref="wrapperRef" class="as-window-table-wrapper">
      <table
        class="as-table as-table-stretch"
        :style="tableStyle"
        role="grid"
        :aria-rowcount="state.totalCountKnown.value ? state.totalCount.value + 1 : -1"
        :aria-multiselectable="select === 'multi' ? 'true' : undefined"
      >
        <AsTableColgroup
          :columns="columns"
          :column-widths="state.columnWidths.value"
          :has-select="hasValue"
          :with-filler="withFiller"
          :fill-path="fillPath"
        />
        <AsTableHeader
          v-if="!headless"
          :columns="headerColumns"
          :sorters="state.sorters.value"
          :filters="state.filters.value"
          :column-menu="columnMenu"
          :column-widths="state.columnWidths.value"
          :reorderable="reorderable"
          :resizable="resizable"
          :column-min-width="columnMinWidth"
          :has-select-column="hasValue"
          :select-all-state="selectAllState"
          :selected-count="state.selectedCount.value"
          :with-filler="withFiller"
          :fill-path="fillPath"
          :enable-auto-fit="true"
          :row-index="1"
          @sort="onSort"
          @hide="onHide"
          @filter="onFilter"
          @filters-off="onFiltersOff"
          @reset-width="onResetWidth"
          @reorder="onReorder"
          @resize="state.setColumnWidth"
          @toggle-all="toggleAll"
        >
          <template v-for="col in columns" #[`header-${col.path}`]="scope">
            <slot :name="`header-${col.path}`" v-bind="scope" />
          </template>
          <template #header-__select="scope">
            <slot name="header-__select" v-bind="scope" />
          </template>
        </AsTableHeader>
        <tbody
          ref="poolRef"
          class="as-window-row-pool"
          tabindex="0"
          :aria-activedescendant="activeRowId"
          @keydown="onKeydown"
        >
          <template v-for="slot in visibleSlots" :key="`slot-${slot.s}`">
            <!--
              `v-bind="slot.attrs"` comes FIRST so every framework binding
              after it wins — consumer attrs decorate a row, never rewrite its
              id / role / aria / data contract.
            -->
            <tr
              v-if="slot.row !== undefined"
              v-bind="slot.attrs"
              :id="state.rowId(slot.abs)"
              :class="[
                'as-window-data-row',
                {
                  'as-table-row-active': state.activeIndex.value === slot.abs,
                },
                slot.cls,
              ]"
              :data-selectable="slot.selectable.ok ? undefined : 'false'"
              role="row"
              :aria-rowindex="slot.abs + 2"
              :aria-selected="slot.ariaSelected"
              :style="rowStyle"
              @click.capture="viewport.press(slot.abs)"
              @click="onRowClick(slot.row as Row, $event, slot.abs)"
              @dblclick="onRowDblClick(slot.row as Row, $event, slot.abs)"
            >
              <AsSelectCell
                v-if="hasValue"
                :row="slot.row as Row"
                :index="slot.abs"
                :selected="slot.selected"
                :verdict="slot.selectable"
                :select="select"
                :select-on="selectOn"
                :clipped="slot.peek"
                :style="ROW_POOL_CELL_STYLE"
              >
                <!-- Always forwarded (a conditional slot would re-render every
                     row's select cell on each pass); an absent renderer slot
                     renders empty, so the default control shows. -->
                <template #default="scope">
                  <slot name="cell-__select" v-bind="scope" />
                </template>
              </AsSelectCell>
              <template v-if="hasAnyCellBindings">
                <template v-for="col in columns" :key="col.path">
                  <template
                    v-for="bindings in [state.cellBindings(slot.row as Row, col, slot.abs)]"
                    :key="0"
                  >
                    <td
                      v-if="cellSlotFlags[col.path]"
                      role="gridcell"
                      v-bind="bindings"
                      :style="ROW_POOL_CELL_STYLE"
                    >
                      <slot
                        :name="`cell-${col.path}`"
                        :row="slot.row"
                        :value="getCellValue(slot.row, col.path)"
                        :column="col"
                      />
                    </td>
                    <td
                      v-else-if="cellComponents[col.path] === AsTableCellValue"
                      :class="{ 'as-cell-number': col.type === 'number' }"
                      role="gridcell"
                      v-bind="bindings"
                      :style="ROW_POOL_CELL_STYLE"
                    >
                      {{ cellText(slot.row as Row, col) }}
                    </td>
                    <component
                      v-else
                      :is="cellComponents[col.path]"
                      :row="slot.row"
                      :column="col"
                      role="gridcell"
                      v-bind="bindings"
                      :style="ROW_POOL_CELL_STYLE"
                    />
                  </template>
                </template>
              </template>
              <template v-else>
                <template v-for="col in columns" :key="col.path">
                  <td v-if="cellSlotFlags[col.path]" role="gridcell" :style="ROW_POOL_CELL_STYLE">
                    <slot
                      :name="`cell-${col.path}`"
                      :row="slot.row"
                      :value="getCellValue(slot.row, col.path)"
                      :column="col"
                    />
                  </td>
                  <td
                    v-else-if="cellComponents[col.path] === AsTableCellValue"
                    :class="{ 'as-cell-number': col.type === 'number' }"
                    role="gridcell"
                    :style="ROW_POOL_CELL_STYLE"
                  >
                    {{ cellText(slot.row as Row, col) }}
                  </td>
                  <component
                    v-else
                    :is="cellComponents[col.path]"
                    :row="slot.row"
                    :column="col"
                    role="gridcell"
                    :style="ROW_POOL_CELL_STYLE"
                  />
                </template>
              </template>
              <td
                v-if="withFiller"
                class="as-td-filler"
                role="gridcell"
                :style="ROW_POOL_CELL_STYLE"
              />
            </tr>
            <AsWindowSkeletonRow
              v-else
              :columns="columns"
              :row-height="rowHeight"
              :has-select="hasValue"
              :with-filler="withFiller"
              :errored="slot.errored"
              :note="slot.note"
            />
          </template>
        </tbody>
      </table>
      <!-- Error / empty placeholders render INSIDE the wrapper so they cover
           the empty pool body when there's nothing to show; suppressed during
           a `loading` table because the full-table overlay covers that case. -->
      <AsTableStatus
        :query-error="state.queryError.value ?? state.metadataError.value"
        :is-empty="state.totalCount.value === 0"
        :querying="state.loading.value"
        :columns="columns"
        :search-term="state.searchTerm.value"
        :has-active-filters="hasActiveFilters"
        :on-clear-filters="onClearFilters"
        :on-retry="state.metadataError.value ? undefined : state.query"
      >
        <template #error="scope"><slot name="error" v-bind="scope" /></template>
        <template #empty="scope"><slot name="empty" v-bind="scope" /></template>
      </AsTableStatus>
    </div>
    <AsWindowScrollbar
      :top-index="state.topIndex.value"
      :viewport-row-count="state.viewportRowCount.value"
      :total-count="state.totalCount.value"
      @top-index-change="(v: number) => (state.topIndex.value = v)"
    />
  </div>
</template>
