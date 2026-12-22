<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef, SortControl } from "@atscript/ui";
import type { ColumnReorderPosition, ColumnWidthsMap, FieldFilters } from "@atscript/ui-table";
import { ROW_ACTIONS_PATH, type ColumnMenuConfig, type SelectAllState } from "../../types";
import { useColumnHeaderDragResize } from "../../composables/use-column-header-drag-resize";
import { useTableComponent } from "../../composables/use-table-component";
import { useTableContextOptional } from "../../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import AsTableHeaderCell from "../defaults/as-table-header-cell.vue";

// Static skin-slot resolution — `controls.headerCell ?? AsTableHeaderCell`.
// Plain const (no reactivity): controls are captured once at table setup.
const HeaderCell = useTableComponent("headerCell", AsTableHeaderCell);

const props = withDefaults(
  defineProps<{
    columns: ColumnDef[];
    sorters: SortControl[];
    filters?: FieldFilters;
    columnMenu?: ColumnMenuConfig;
    columnWidths: ColumnWidthsMap;
    reorderable?: boolean;
    resizable?: boolean;
    columnMinWidth?: number;
    /** `aria-rowindex` of the header row, in a grid. */
    rowIndex?: number;
    /** Whether the leading select cell (`<th class="as-th-select">`) renders. */
    hasSelectColumn?: boolean;
    /** Tri-state for the multi-select header checkbox. Undefined → no checkbox rendered. */
    selectAllState?: SelectAllState;
    /** Size of the whole selection, handed to the `header-__select` slot. */
    selectedCount?: number;
    /** Whether the trailing `<th class="as-th-filler">` renders. */
    withFiller?: boolean;
    /** The `@ui.table.fill` column — its `<th>` gets no width (see `useFillColumn`). */
    fillPath?: string;
    /** Optional double-click auto-fit on the resize handle (base only). */
    enableAutoFit?: boolean;
  }>(),
  {
    reorderable: true,
    resizable: true,
    columnMinWidth: 48,
    hasSelectColumn: false,
    withFiller: false,
    enableAutoFit: false,
  },
);

const emit = defineEmits<{
  (e: "sort", column: ColumnDef, direction: "asc" | "desc" | null): void;
  (e: "hide", column: ColumnDef): void;
  (e: "filter", column: ColumnDef): void;
  (e: "filters-off", column: ColumnDef): void;
  (e: "reset-width", column: ColumnDef): void;
  (e: "reorder", fromPath: string, toPath: string, position: ColumnReorderPosition): void;
  (e: "resize", path: string, width: string): void;
  /**
   * The header checkbox was activated (click, Space / Enter, or the slot's
   * `toggle`); the renderer runs `state.toggleAll` over its rows in scope.
   */
  (e: "toggle-all"): void;
}>();

// The selection model behind the `header-__select` slot's query-selection
// props — absent in the Reka-wrapped (value-help) renderings.
const tableState = useTableContextOptional()?.state;
const NO_OP = () => {};

const sortMap = computed(() => {
  const map: Record<string, "asc" | "desc"> = {};
  for (const s of props.sorters) map[s.field] = s.direction;
  return map;
});
function ariaSort(path: string): "ascending" | "descending" | undefined {
  const direction = sortMap.value[path];
  return direction && (direction === "asc" ? "ascending" : "descending");
}

const {
  onHeaderDragStart,
  onHeaderDragOver,
  onHeaderDrop,
  onHeaderDragEnd,
  onResizeHandlePointerDown,
  onResizeHandlePointerMove,
  onResizeHandleEnd,
  onResizeHandleDoubleClick,
  thClasses,
  widthStyle,
} = useColumnHeaderDragResize({
  reorderable: () => props.reorderable,
  resizable: () => props.resizable,
  columnMinWidth: () => props.columnMinWidth,
  columnWidths: () => props.columnWidths,
  onReorder: (from, to, position) => emit("reorder", from, to, position),
  onResize: (path, width) => emit("resize", path, width),
  fillPath: () => props.fillPath,
  onAutoFit: props.enableAutoFit
    ? (th, path) => {
        const table = th.closest("table") as HTMLTableElement | null;
        if (!table) return;
        const measured = measureNaturalColumnWidth(th, table);
        if (measured > 0) {
          emit("resize", path, `${Math.max(Math.ceil(measured), props.columnMinWidth)}px`);
          return;
        }
        // Layout-based measurement returned 0 (test environment without real
        // layout, e.g. happy-dom). Fall back to scrollWidth across the column.
        let fallback = th.scrollWidth;
        const colIndex = th.cellIndex;
        for (const tr of table.querySelectorAll("tbody tr")) {
          const cell = tr.children[colIndex] as HTMLElement | undefined;
          if (cell) fallback = Math.max(fallback, cell.scrollWidth);
        }
        emit("resize", path, `${Math.max(fallback, props.columnMinWidth)}px`);
      }
    : undefined,
});

// Measure a column's natural content width by temporarily switching the table
// to `table-layout: auto` and letting the th size to `max-content`. The browser
// computes the right answer across all visible rows in one synchronous reflow.
// This is the only reliable way: scrollWidth equals clientWidth once the cell
// is wider than its content, and the inner header button uses `w-full` so its
// own natural width is unmeasurable from the outside.
//
// The table also gets `width: max-content; min-width: 0` during measurement —
// otherwise `as-table-stretch` (`min-w-full`) keeps the table glued to its
// container, and the target column absorbs whatever leftover space the other
// explicit-width columns don't claim, measuring far wider than its content.
function measureNaturalColumnWidth(th: HTMLTableCellElement, table: HTMLTableElement): number {
  const origTableLayout = table.style.tableLayout;
  const origTableWidth = table.style.width;
  const origTableMinWidth = table.style.minWidth;
  const origThWidth = th.style.width;
  // The matching `<col>` in the `<colgroup>` pins this column's width via
  // `table-layout: fixed`. During `auto`-layout measurement it must be
  // neutralized too — otherwise the pinned col keeps the column from sizing
  // to its content and we measure the pinned width back, not the natural one.
  const path = th.dataset.columnPath;
  const col = path
    ? (table.querySelector(
        `colgroup col[data-column-path="${path}"]`,
      ) as HTMLTableColElement | null)
    : null;
  const origColWidth = col?.style.width;
  table.style.tableLayout = "auto";
  table.style.minWidth = "0";
  table.style.width = "max-content";
  th.style.width = "max-content";
  if (col) col.style.width = "";
  const measured = th.offsetWidth;
  if (col) col.style.width = origColWidth ?? "";
  th.style.width = origThWidth;
  table.style.width = origTableWidth;
  table.style.minWidth = origTableMinWidth;
  table.style.tableLayout = origTableLayout;
  return measured;
}

/**
 * The select-all control is a `role="checkbox"` span, not a `<button>`, so
 * it gets no native key activation: bind Space (checkbox semantics) and
 * Enter (the table's row-activation key) explicitly.
 */
function onSelectAllKeydown(event: KeyboardEvent) {
  if (event.key !== " " && event.key !== "Enter") return;
  if (!props.selectAllState) return;
  event.preventDefault();
  event.stopPropagation();
  toggleSelectAll();
}

/** The header control's action — click, keys and the `header-__select` slot. */
function toggleSelectAll() {
  if (props.selectAllState) emit("toggle-all");
}
const { t } = useAsTexts();
</script>

<template>
  <thead>
    <tr :aria-rowindex="rowIndex">
      <th v-if="hasSelectColumn" class="as-th-select">
        <slot
          name="header-__select"
          :state="selectAllState"
          :toggle="toggleSelectAll"
          :selected-count="selectedCount ?? 0"
          :mode="tableState?.querySelection.value ? 'query' : 'ids'"
          :can-select-all-matching="tableState?.canSelectAllMatching.value ?? false"
          :select-all-matching="tableState?.selectAllMatching ?? NO_OP"
        >
          <span
            v-if="selectAllState"
            class="as-table-checkbox"
            :class="{
              'as-table-checkbox-checked': selectAllState === 'all',
              'as-table-checkbox-indeterminate': selectAllState === 'some',
            }"
            role="checkbox"
            tabindex="0"
            :aria-label="t('UI_TABLE_SELECT_ALL_ROWS')"
            :aria-checked="
              selectAllState === 'none' ? 'false' : selectAllState === 'all' ? 'true' : 'mixed'
            "
            @click="toggleSelectAll"
            @keydown="onSelectAllKeydown"
          >
            <span
              v-if="selectAllState === 'all'"
              class="as-table-checkbox-tick"
              aria-hidden="true"
            />
            <span v-else-if="selectAllState === 'some'" class="as-table-checkbox-dash" />
          </span>
        </slot>
      </th>
      <th
        v-for="col in columns"
        :key="col.path"
        :data-column-path="col.path"
        :aria-sort="ariaSort(col.path)"
        :draggable="(reorderable && !col.fixed) || undefined"
        :class="[thClasses(col.path), col.fixed ? 'as-th-fixed' : undefined]"
        :style="widthStyle(col, fillPath)"
        :aria-label="col.fixed && col.path === ROW_ACTIONS_PATH ? t('UI_TABLE_ACTIONS') : undefined"
        @dragstart="col.fixed ? undefined : onHeaderDragStart($event)"
        @dragover="col.fixed ? undefined : onHeaderDragOver($event)"
        @drop="col.fixed ? undefined : onHeaderDrop($event)"
        @dragend="col.fixed ? undefined : onHeaderDragEnd()"
      >
        <!-- An explicitly supplied `header-<path>` slot renders for fixed
             (synthesised) columns too; only the DEFAULT header cell is
             suppressed there, so `__actions` keeps its blank gutter unless
             the consumer fills it. Reorder/resize stay disabled regardless. -->
        <slot :name="`header-${col.path}`" :column="col">
          <component
            v-if="!col.fixed"
            :is="HeaderCell"
            :column="col"
            :sort-direction="sortMap[col.path] ?? null"
            :filters="filters?.[col.path]"
            :column-menu="columnMenu"
            :width-entry="columnWidths[col.path]"
            @sort="(c: ColumnDef, d: 'asc' | 'desc' | null) => emit('sort', c, d)"
            @hide="(c: ColumnDef) => emit('hide', c)"
            @filter="(c: ColumnDef) => emit('filter', c)"
            @filters-off="(c: ColumnDef) => emit('filters-off', c)"
            @reset-width="(c: ColumnDef) => emit('reset-width', c)"
          />
        </slot>
        <div
          v-if="resizable && !col.fixed"
          class="as-th-resize-handle"
          draggable="false"
          @dragstart.prevent.stop
          @pointerdown.stop="onResizeHandlePointerDown"
          @pointermove="onResizeHandlePointerMove"
          @pointerup="onResizeHandleEnd"
          @pointercancel="onResizeHandleEnd"
          @dblclick.stop="onResizeHandleDoubleClick"
        />
      </th>
      <th v-if="withFiller" class="as-th-filler" />
    </tr>
  </thead>
</template>
