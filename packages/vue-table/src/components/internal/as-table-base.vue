<script setup lang="ts">
import { computed, onBeforeUpdate, ref, shallowRef, useSlots, type Slots } from "vue";
import type { ColumnDef, SortControl } from "@atscript/ui";
import {
  filledFilterCount,
  getCellValue,
  type ColumnReorderPosition,
  type ColumnWidthsMap,
  type FieldFilters,
} from "@atscript/ui-table";
import type {
  ColumnMenuConfig,
  EnterAction,
  RowAttrsHook,
  RowClassHook,
  RowStatusHook,
  SelectAllState,
  SelectOn,
} from "../../types";
import {
  ComboboxItem,
  ComboboxItemIndicator,
  ListboxItem,
  ListboxItemIndicator,
  type AcceptableValue,
} from "reka-ui";
import { useTableContextOptional } from "../../composables/use-table-state";
import {
  clickRow,
  createFillColumn,
  createTableScroll,
  doubleClickRow,
  isStrayClick,
  hasCellBindings,
  hasRowHooks,
  PLAIN_ROW_META,
  resolveRowMeta,
  resolveRowStatus,
  type RowMeta,
} from "@atscript/ui-core/table";
import { useMountedUnit } from "../../composables/use-mounted-unit";
import { useCellComponents } from "../../composables/use-cell-components";
import AsTableColgroup from "./as-table-colgroup.vue";
import AsTableHeader from "./as-table-header.vue";
import AsTableStatus from "./as-table-status.vue";
import AsTableVirtualizer from "./as-table-virtualizer.vue";
import AsTableRow from "./as-table-row.vue";

type RenderMode = "standalone" | "combobox" | "listbox";

const props = withDefaults(
  defineProps<{
    columns: ColumnDef[];
    rows: Record<string, unknown>[];
    sorters: SortControl[];
    /** Currently selected row values (for header checkbox state). */
    selectedRows?: unknown[];
    /** Selection mode for standalone (non-combobox) rendering. */
    select?: "none" | "single" | "multi";
    /** See {@link SelectOn}. Standalone only. */
    selectOn?: SelectOn;
    /** What Enter does. Standalone only. */
    enterAction?: EnterAction;
    /**
     * Row-rendering branch:
     * - `"standalone"` (default): plain `<tr>` driven by the custom keyboard
     *   nav layer; selection writes go to `state.selectedRows` directly.
     * - `"combobox"`: rows render as Reka `ComboboxItem` (used by the filter
     *   input dropdown). Parent Reka `ComboboxRoot` owns the keyboard; the
     *   `<tbody>` is the list box (see `listbox`).
     * - `"listbox"`: rows render as Reka `ListboxItem` (used by the enum
     *   value-help dialog table). Parent Reka `ListboxRoot` owns ARIA + keyboard.
     */
    renderMode?: RenderMode;
    /** `"combobox"`: the attributes of the list box, `id` and `aria-label`. */
    listbox?: Record<string, string>;
    /** Extract unique value from a row (required when select !== 'none' or renderMode is combobox/listbox). */
    rowValueFn?: (row: Record<string, unknown>) => unknown;
    querying?: boolean;
    queryError?: Error | null;
    onRetry?: () => void;
    stickyHeader?: boolean;
    virtualRowHeight?: number;
    virtualOverscan?: number;
    filters?: FieldFilters;
    /** Top-level search term (used by the default empty state body). */
    searchTerm?: string;
    /** Invoked by the default empty-state "Clear filters" shortcut. */
    onClearFilters?: () => void;
    columnMenu?: ColumnMenuConfig;
    /**
     * Span the container (default). The spare width goes to the first
     * visible `@ui.table.fill` column, or else to a trailing filler column;
     * `false` sizes the table to its columns.
     */
    stretch?: boolean;
    /** Allow header drag-and-drop column reorder. Default true. */
    reorderable?: boolean;
    /** Allow header drag-resize. Default true. */
    resizable?: boolean;
    /** Pixel floor for the resize clamp. Default 48. */
    columnMinWidth?: number;
    /**
     * Per-column widths keyed by column path. Each entry: `{ w, d }`. Always
     * fully populated for every column once the parent has seeded defaults.
     */
    columnWidths?: ColumnWidthsMap;
    /**
     * When true, omit the `<thead>` entirely (not `display:none`). Column
     * widths are carried by the `<colgroup>`, so data columns keep their
     * annotated/seeded widths without a header. Header-driven interactions
     * (sort/filter/reorder/resize) simply don't exist in this mode.
     */
    headless?: boolean;
    /** Extra classes for the row element. Standalone only. */
    rowClass?: RowClassHook;
    /**
     * Extra attributes for the row element; the framework's own `id`, `role`,
     * `aria-*`, `data-*`, `class` and `style` win. Standalone only.
     */
    rowAttrs?: RowAttrsHook;
    /** The status of the row: a mark at its side. Standalone only. */
    rowStatus?: RowStatusHook;
    /**
     * The consumer's own slots when they are re-forwarded (by `<AsTable>`):
     * rows re-render on a change of THESE functions, not of the forwarding
     * closures. Internal.
     */
    slotSource?: Slots;
  }>(),
  {
    select: "none",
    selectOn: "row",
    renderMode: "standalone",
    stickyHeader: true,
    virtualOverscan: 5,
    stretch: true,
    reorderable: true,
    resizable: true,
    columnMinWidth: 48,
    columnWidths: () => ({}),
    headless: false,
  },
);

const ctx = useTableContextOptional();
// `@ui.table.classes` / `styles` / `attr` per cell (`state.cellBindings`), skipped without any.
const cellBindings = ctx?.state.cellBindings;
const hasAnyCellBindings = computed(() => hasCellBindings(ctx?.state.tableDef.value));
const cellComponents = useCellComponents(() => props.columns);

const isStandalone = computed(() => props.renderMode === "standalone");
const isCombobox = computed(() => props.renderMode === "combobox");
const isListbox = computed(() => props.renderMode === "listbox");
const isRekaWrapped = computed(() => isCombobox.value || isListbox.value);

const hasValue = computed(() => isRekaWrapped.value || props.select !== "none");

// `@ui.table.fill`: the fill column takes the spare width — no filler column then.
const { fillPath, withFiller, tableStyle } = createFillColumn({
  columns: () => props.columns,
  columnWidths: () => props.columnWidths,
  hasSelect: () => hasValue.value,
  enabled: () => props.stretch,
});

// One pass per rows / hook change instead of three hook calls per row per render; skipped
// without a hook. Row hooks are for standalone rendering only: the Reka-wrapped modes let their
// own root own the selection.
const rowMetas = computed<RowMeta[]>(() => {
  const hooks = { rowClass: props.rowClass, rowAttrs: props.rowAttrs };
  if (!isStandalone.value || !hasRowHooks(ctx?.state, hooks)) return [];
  return props.rows.map((row, index) =>
    resolveRowMeta(ctx?.state, hooks, row, index, () => isPkSelected(row)),
  );
});

function metaFor(index: number): RowMeta {
  return rowMetas.value[index] ?? PLAIN_ROW_META;
}

/**
 * For `<AsTableRow>`, which asks for itself: only the rows that are rendered, each again when it
 * changes. The same function for another hook, or every row would render for it.
 */
const rowStatusOf = (row: Record<string, unknown>) =>
  props.rowStatus && resolveRowStatus(props.rowStatus, row, ctx?.state.askApp);

const hasActiveFilters = computed(() =>
  props.filters ? filledFilterCount(props.filters) > 0 : false,
);

const showSelectAllCheckbox = computed(
  () => isStandalone.value && props.select === "multi" && !!props.selectedRows,
);

// Over the rows the header's click acts on (`onToggleAll`) — the rendered ones.
const selectAllState = computed<SelectAllState | undefined>(() =>
  showSelectAllCheckbox.value ? ctx?.state.selectAllState(props.rows) : undefined,
);

const emit = defineEmits<{
  (e: "sort", column: ColumnDef, direction: "asc" | "desc" | null): void;
  (e: "hide", column: ColumnDef): void;
  (e: "filter", column: ColumnDef): void;
  (e: "filters-off", column: ColumnDef): void;
  (e: "row-click", row: Record<string, unknown>, event: MouseEvent): void;
  (e: "row-dblclick", row: Record<string, unknown>, event: MouseEvent): void;
  (e: "reorder", fromPath: string, toPath: string, position: ColumnReorderPosition): void;
  (e: "resize", path: string, width: string): void;
  /** Reset this column's width back to its default (`d`). */
  (e: "reset-width", column: ColumnDef): void;
}>();

const slots = useSlots();

// Rows render the renderer's cell slots straight from `slots` (a prop), so a
// row re-renders only when its own props change. `slotRev` moves when the
// slot functions themselves change (a dynamic consumer slot): every row
// re-renders then, exactly when its slot content could differ. The functions
// are read from `slotSource` (the `<AsTable>` consumer's own slots) when
// given — `<AsTable>` re-forwards slots with fresh closures on each render.
const slotRev = shallowRef(0);
let slotFns = snapshotSlotFns();
function snapshotSlotFns(): Map<string, unknown> {
  const source = (props.slotSource ?? slots) as Record<string, unknown>;
  const out = new Map<string, unknown>();
  for (const name in source) if (name.startsWith("cell-")) out.set(name, source[name]);
  return out;
}
onBeforeUpdate(() => {
  const next = snapshotSlotFns();
  let same = next.size === slotFns.size;
  if (same) for (const [name, fn] of next) if (slotFns.get(name) !== fn) same = false;
  if (!same) {
    slotFns = next;
    slotRev.value++;
  }
});

// `slots` is not reactive: both read `slotRev` so a slot added / removed by
// the consumer is picked up.
const hasSelectSlot = computed(() => {
  void slotRev.value;
  return !!slots["cell-__select"];
});
const cellSlotFlags = computed(() => {
  void slotRev.value;
  const out: Record<string, boolean> = {};
  for (const c of props.columns) out[c.path] = !!slots[`cell-${c.path}`];
  return out;
});

function isPkSelected(row: Record<string, unknown>): boolean {
  if (!ctx || !props.rowValueFn) return false;
  return ctx.state.isPkSelected(props.rowValueFn(row));
}

function onRowClick(row: Record<string, unknown>, event: MouseEvent, index: number) {
  if (isStrayClick(event)) return;
  emit("row-click", row, event);
  if (isStandalone.value && ctx) clickRow(ctx.state, row, index, props, event);
}

function onRowDblClick(row: Record<string, unknown>, event: MouseEvent, index: number) {
  if (isStrayClick(event)) return;
  emit("row-dblclick", row, event);
  if (isStandalone.value && ctx) doubleClickRow(ctx.state, index, event);
}

/** The header checkbox acts on the loaded (rendered) rows. */
function onToggleAll() {
  ctx?.state.toggleAll(props.rows);
}

function onTbodyKeydown(event: KeyboardEvent) {
  if (!isStandalone.value || !ctx) return;
  // Space / Enter on an ineligible ACTIVE row is still consumed by the nav
  // handler; `toggleActiveSelection` then no-ops on the predicate, so the
  // keyboard path matches the click path without a second rule here.
  // Enter / Space on a control inside a cell stays with that control — the
  // nav handler guards them against interactive targets (see
  // `isInteractiveKeyTarget`); this handler is bound on the `<tbody>`, which
  // is the boundary the guard walks up to.
  const { select: mode, selectOn, enterAction } = props;
  ctx.state.handleNavKey(event, { mode, selectOn, enterAction });
}

const scrollContainerRef = ref<HTMLElement | null>(null);

if (ctx && isStandalone.value) {
  useMountedUnit(
    createTableScroll(ctx.state, {
      container: scrollContainerRef,
      virtualRowHeight: () => props.virtualRowHeight,
      rowCount: () => props.rows.length,
      columns: () => props.columns,
    }),
  );
}

const ariaRowCount = computed(() => {
  if (!isStandalone.value || !ctx) return undefined;
  return ctx.state.totalCountKnown.value ? ctx.state.totalCount.value + 1 : -1;
});

function rowIdFor(index: number): string | undefined {
  if (!isStandalone.value || !ctx) return undefined;
  return ctx.state.rowId(index);
}

function isActiveRow(index: number): boolean {
  if (!isStandalone.value || !ctx) return false;
  return ctx.state.activeIndex.value === index;
}

/**
 * A row's Reka item value (`rowValueFn`'s, `undefined` without one). Any type works, not only
 * `AcceptableValue`: Reka only stores item values and compares them by deep equality.
 */
function rekaItemValue(row: Record<string, unknown>): AcceptableValue {
  return props.rowValueFn?.(row) as AcceptableValue;
}

// Raw (unformatted) filter/typeahead text for Reka ComboboxItem. Without an
// explicit textValue, reka registers the rendered <tr> textContent — i.e.
// FORMATTED cell output — as the item's filter text.
// Runs per row per render, so column paths are pre-split once per column set.
const columnPathKeys = computed(() => props.columns.map((col) => col.path.split(".")));

function rowTextValue(row: Record<string, unknown>): string {
  let text = "";
  for (const keys of columnPathKeys.value) {
    let value: unknown = row;
    for (const key of keys) {
      if (value === null || value === undefined || typeof value !== "object") {
        value = undefined;
        break;
      }
      value = (value as Record<string, unknown>)[key];
    }
    if (value === null || value === undefined) continue;
    text = text ? `${text} ${String(value)}` : String(value);
  }
  return text;
}
</script>

<template>
  <!--
    A table around Reka items is `presentation`: its options belong to Reka's listbox.
    Always render the table + header so filter/sort/hide menus stay reachable
    even when rows are empty or the last query errored. The empty/error block
    renders AFTER </table> (but inside the scroll container) so its width is
    bound to the container, not the table's intrinsic fit-content width.
  -->
  <div
    ref="scrollContainerRef"
    class="as-table-scroll-container"
    data-virtual-scroll
    :tabindex="isCombobox ? -1 : undefined"
  >
    <table
      class="as-table"
      :class="{
        'as-table-sticky': stickyHeader,
        'as-table-stretch': stretch,
      }"
      :style="tableStyle"
      :role="isStandalone ? 'grid' : 'presentation'"
      :aria-rowcount="ariaRowCount"
      :aria-multiselectable="isStandalone && select === 'multi' ? 'true' : undefined"
    >
      <AsTableColgroup
        :columns="columns"
        :column-widths="columnWidths"
        :has-select="hasValue"
        :with-filler="withFiller"
        :fill-path="fillPath"
      />
      <AsTableHeader
        v-if="!headless"
        :columns="columns"
        :sorters="sorters"
        :filters="filters"
        :column-menu="columnMenu"
        :column-widths="columnWidths"
        :reorderable="reorderable"
        :resizable="resizable"
        :column-min-width="columnMinWidth"
        :has-select-column="hasValue"
        :select-all-state="selectAllState"
        :selected-count="ctx?.state.selectedCount.value ?? 0"
        :with-filler="withFiller"
        :fill-path="fillPath"
        :enable-auto-fit="true"
        :row-index="isStandalone ? 1 : undefined"
        @sort="(c, d) => emit('sort', c, d)"
        @hide="(c) => emit('hide', c)"
        @filter="(c) => emit('filter', c)"
        @filters-off="(c) => emit('filters-off', c)"
        @reset-width="(c) => emit('reset-width', c)"
        @reorder="(f, t, p) => emit('reorder', f, t, p)"
        @resize="(p, w) => emit('resize', p, w)"
        @toggle-all="onToggleAll"
      >
        <template v-for="col in columns" #[`header-${col.path}`]="scope">
          <slot :name="`header-${col.path}`" v-bind="scope" />
        </template>
        <template #header-__select="scope">
          <slot name="header-__select" v-bind="scope" />
        </template>
      </AsTableHeader>

      <!-- Combobox / listbox branches: rows render as Reka items. -->
      <template v-if="isRekaWrapped && !queryError">
        <AsTableVirtualizer
          :options="rows"
          :estimate-size="virtualRowHeight"
          :overscan="virtualOverscan"
          :bypass="!virtualRowHeight"
          as="tbody"
          v-bind="isCombobox ? { role: 'listbox', 'aria-multiselectable': 'true', ...listbox } : {}"
        >
          <template #default="{ item, index, spaceBefore }">
            <component
              :is="isCombobox ? ComboboxItem : ListboxItem"
              as="tr"
              :value="rekaItemValue(item)"
              :text-value="isCombobox ? rowTextValue(item) : undefined"
              :style="{
                height: virtualRowHeight ? `${virtualRowHeight}px` : undefined,
                transform: spaceBefore ? `translateY(${spaceBefore}px)` : undefined,
              }"
              @click="emit('row-click', item, $event)"
              @dblclick="emit('row-dblclick', item, $event)"
            >
              <td v-if="hasValue" class="as-td-select">
                <span class="as-table-checkbox">
                  <component
                    :is="isCombobox ? ComboboxItemIndicator : ListboxItemIndicator"
                    class="as-table-checkbox-tick"
                    aria-hidden="true"
                  />
                </span>
              </td>
              <template v-if="hasAnyCellBindings">
                <template v-for="col in columns" :key="col.path">
                  <template v-for="bindings in [cellBindings!(item, col, index)]" :key="0">
                    <td v-if="cellSlotFlags[col.path]" v-bind="bindings">
                      <slot
                        :name="`cell-${col.path}`"
                        :row="item"
                        :value="getCellValue(item, col.path)"
                        :column="col"
                      />
                    </td>
                    <component
                      v-else
                      :is="cellComponents[col.path]"
                      :row="item"
                      :column="col"
                      v-bind="bindings"
                    />
                  </template>
                </template>
              </template>
              <template v-else>
                <template v-for="col in columns" :key="col.path">
                  <td v-if="cellSlotFlags[col.path]">
                    <slot
                      :name="`cell-${col.path}`"
                      :row="item"
                      :value="getCellValue(item, col.path)"
                      :column="col"
                    />
                  </td>
                  <component v-else :is="cellComponents[col.path]" :row="item" :column="col" />
                </template>
              </template>
              <td v-if="withFiller" class="as-td-filler" />
            </component>
          </template>
        </AsTableVirtualizer>
      </template>

      <!-- Standalone branch — plain rows + custom keyboard nav, ARIA grid. -->
      <AsTableVirtualizer
        v-else-if="isStandalone && !queryError"
        :options="rows"
        :estimate-size="virtualRowHeight"
        :overscan="virtualOverscan"
        :bypass="!virtualRowHeight"
        as="tbody"
        :tabindex="0"
        :active-index="ctx?.state.activeIndex.value"
        :active-id="rowIdFor(ctx?.state.activeIndex.value ?? -1)"
        @keydown="onTbodyKeydown"
      >
        <template #default="{ item, index, spaceBefore }">
          <!--
            `meta` (the row's hook results + its selectability verdict) and
            `selected` are resolved ONCE per row. Each row is its own
            component: a change that touches one row re-renders that row only.
          -->
          <template
            v-for="[meta, selected] in [[metaFor(index), isPkSelected(item)] as const]"
            :key="0"
          >
            <AsTableRow
              :row="item"
              :index="index"
              :space-before="spaceBefore"
              :selectable="meta.selectable"
              :row-class="meta.cls"
              :row-attrs="meta.attrs"
              :status-of="rowStatus && rowStatusOf"
              :selected="selected"
              :active="isActiveRow(index)"
              :row-id="rowIdFor(index)"
              :row-height="virtualRowHeight"
              :has-value="hasValue"
              :select="select"
              :select-on="selectOn"
              :columns="columns"
              :cell-components="cellComponents"
              :cell-slot-flags="cellSlotFlags"
              :cell-bindings="hasAnyCellBindings ? cellBindings : undefined"
              :with-filler="withFiller"
              :slots="slots"
              :has-select-slot="hasSelectSlot"
              :slot-rev="slotRev"
              :on-row-click="onRowClick"
              :on-row-dbl-click="onRowDblClick"
            />
          </template>
        </template>
      </AsTableVirtualizer>
    </table>
    <AsTableStatus
      :query-error="queryError"
      :is-empty="rows.length === 0"
      :querying="!!querying"
      :columns="columns"
      :search-term="searchTerm"
      :has-active-filters="hasActiveFilters"
      :on-clear-filters="onClearFilters"
      :on-retry="onRetry"
    >
      <template #error="scope"><slot name="error" v-bind="scope" /></template>
      <template #empty="scope"><slot name="empty" v-bind="scope" /></template>
    </AsTableStatus>
    <slot name="last-row" />
  </div>
</template>
