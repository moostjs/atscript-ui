<script setup lang="ts">
import { computed, ref } from "vue";
import type { ColumnDef, SortControl } from "@atscript/ui";
import type { ColumnReorderPosition, ColumnWidthsMap, FieldFilters } from "@atscript/ui-table";
import { fitColumnWidth } from "@atscript/ui-core/table";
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
  fitWidth,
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
        const width = fitColumnWidth(th, props.columnMinWidth);
        if (width) emit("resize", path, width);
      }
    : undefined,
});

const theadEl = ref<HTMLElement | null>(null);
const onFitWidth = computed(() =>
  props.resizable && props.enableAutoFit
    ? (column: ColumnDef) => fitWidth(theadEl.value, column.path)
    : undefined,
);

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
  <thead ref="theadEl">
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
            :on-fit-width="onFitWidth"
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
