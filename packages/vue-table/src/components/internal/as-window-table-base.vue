<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from "vue";
import { useResizeObserver } from "@vueuse/core";
import type { ColumnDef } from "@atscript/ui";
import {
  clampTopIndex,
  filledFilterCount,
  rowsToPks,
  type SelectionMode,
} from "@atscript/ui-table";
import type {
  ColumnMenuConfig,
  EnterAction,
  RowAttrsHook,
  RowClassHook,
  RowSelectableVerdict,
  SelectAllState,
  SelectOn,
} from "../../types";
import { useTableContext } from "../../composables/use-table-state";
import { useCellResolver } from "../../composables/use-cell-resolver";
import { useCellComponents } from "../../composables/use-cell-components";
import { useRafBatch } from "../../composables/use-raf-batch";
import { useTableColumnHandlers } from "../../composables/use-table-column-handlers";
import { useFillColumn } from "../../composables/use-fill-column";
import { toSelectAllState } from "../../composables/state/create-selection";
import { getCellValue } from "../../utils/get-cell-value";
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
    /** Extra classes for the row element. Since 0.1.133. */
    rowClass?: RowClassHook;
    /**
     * Extra attributes for the row element; the framework's own `id`, `role`,
     * `aria-*`, `data-*`, `class` and `style` win. Since 0.1.133.
     */
    rowAttrs?: RowAttrsHook;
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
  (
    e: "viewport-metrics-change",
    metrics: { fits: number; rowHeightPx: number; chromePx: number },
  ): void;
}>();

const slots = useSlots();
const { state } = useTableContext();
const { resolve: cellResolver, hasAnyCellBindings } = useCellResolver(() => state.tableDef.value);
const columns = computed(() => props.columns ?? state.columns.value);
const cellComponents = useCellComponents(() => columns.value);

// Drop the sort affordance on a client-owned column when it would not do
// anything here; `state.localSortAvailable` owns that rule.
const headerColumns = computed(() =>
  state.localSortAvailable.value
    ? columns.value
    : columns.value.map((c) => (c.local && c.sortable ? { ...c, sortable: false } : c)),
);

const hasValue = computed(() => props.select !== "none");

// `@ui.table.fill`: the fill column takes the spare width — no filler column then.
const { fillPath, withFiller, tableStyle } = useFillColumn({
  columns: () => columns.value,
  columnWidths: () => state.columnWidths.value,
  hasSelect: () => hasValue.value,
});
const hasActiveFilters = computed(() => filledFilterCount(state.filters.value) > 0);

/**
 * Every row of the dataset, in order — or `null` while any is not loaded.
 * The header checkbox exists only when this is known: acting on whatever
 * blocks happen to be cached would pick rows the user never saw, so a
 * partially loaded dataset gets no select-all control at all.
 */
const allLoadedRows = computed<Row[] | null>(() => {
  if (props.select !== "multi") return null;
  const total = state.totalCount.value;
  const cache = state.windowCache.value;
  if (total <= 0 || cache.size < total) return null;
  const rows: Row[] = [];
  for (let i = 0; i < total; i++) {
    const row = cache.get(i);
    if (row === undefined) return null;
    rows.push(row);
  }
  return rows;
});

// Depends only on the rows and the predicate — never re-runs the predicate on
// a selection change.
const eligibleLoadedPks = computed<Set<unknown> | null>(() => {
  const rows = allLoadedRows.value;
  return rows ? new Set(rowsToPks(state.selectableRows(rows), state.rowValueFn)) : null;
});

/**
 * The header acts on the CACHED rows instead of the whole dataset while a
 * query selection is held (it covers unloaded rows anyway), and — for a
 * table that offers "Select all N matching" — while the dataset is only
 * partly loaded: picking the cached rows is the step before the banner's
 * offer. Since 0.1.147.
 */
const cachedScope = computed(
  () =>
    props.select === "multi" &&
    (!!state.querySelection.value ||
      (allLoadedRows.value === null && state.canSelectAllMatching.value)),
);

// Same rule as `<AsTableBase>`: measured against the selectable rows only.
// O(|selection|) per selection change. In a query selection: "all" while no
// cached eligible row is excluded, "some" otherwise.
const selectAllState = computed<SelectAllState | undefined>(() => {
  if (cachedScope.value) {
    return toSelectAllState(
      state.loadedSelectedCount.value,
      state.loadedEligiblePks.value.length,
      !!state.querySelection.value,
    );
  }
  const eligible = eligibleLoadedPks.value;
  if (!eligible) return undefined;
  let selected = 0;
  for (const pk of state.selectedRows.value) if (eligible.has(pk)) selected++;
  return toSelectAllState(selected, eligible.size);
});

const cellSlotFlags = computed(() => {
  const out: Record<string, boolean> = {};
  for (const c of columns.value) out[c.path] = !!slots[`cell-${c.path}`];
  return out;
});

const rowStyle = computed(() => ({ height: `${props.rowHeight}px` }));

/** Shared "selectable" verdict — frozen, so a hookless pool allocates nothing. */
const SELECTABLE: RowSelectableVerdict = Object.freeze({ ok: true });

/**
 * Set by `recompute` when the box leaves a band under its last whole row: the
 * band gets one more "peek" row, cut off by the wrapper's `overflow-y: hidden`.
 * Rendered only — `viewportRowCount` (scroll range, page step, keyboard nav,
 * fetch plan) stays the WHOLE rows. A box sized from its rows (`rows` /
 * `min-rows` / `max-rows`, or no definite height) has no band, so the peek row
 * never grows the box it is measured in.
 */
const peekRow = ref(false);

const visibleSlots = computed(() => {
  const viewport = state.viewportRowCount.value;
  if (viewport <= 0) return [];
  const total = state.totalCount.value;
  const top = state.topIndex.value;
  // No peek row at the end of the data: the last row is then fully visible.
  const count = Math.min(viewport + (peekRow.value ? 1 : 0), Math.max(total - top, 0));
  const rowValueFn = state.rowValueFn;
  const hasSelection = props.select !== "none";
  // `isPkSelected` reads the memoised selection set — or, in a query
  // selection, "not excluded".
  const isSelected = state.isPkSelected;
  // Same three per-row hooks as `<AsTableBase>`, resolved once per slot pass.
  const gated = !!state.rowSelectable.value;
  const hasHooks = gated || !!props.rowClass || !!props.rowAttrs;
  const out: {
    s: number;
    abs: number;
    /** The peek row, cut off by the box. */
    peek: boolean;
    row: Row | undefined;
    pk: unknown;
    errored: boolean;
    selected: boolean;
    ariaSelected: "true" | "false" | undefined;
    selectable: RowSelectableVerdict;
    cls: ReturnType<RowClassHook> | undefined;
    attrs: Record<string, unknown> | undefined;
  }[] = [];
  for (let s = 0; s < count; s++) {
    const abs = top + s;
    const row = state.dataAt(abs);
    const pk = row === undefined ? undefined : rowValueFn(row);
    const selected = hasSelection && row !== undefined && isSelected(pk);
    let selectable = SELECTABLE;
    let cls: ReturnType<RowClassHook> | undefined;
    let attrs: Record<string, unknown> | undefined;
    if (hasHooks && row !== undefined) {
      // `index` is the ABSOLUTE row index in window mode — that is the only
      // index that identifies a row in an unbounded dataset.
      const hookCtx = {
        index: abs,
        get selected() {
          return selected;
        },
      };
      if (gated) selectable = state.isRowSelectable(row, abs);
      cls = props.rowClass?.(row, hookCtx);
      attrs = props.rowAttrs?.(row, hookCtx);
    }
    out.push({
      s,
      abs,
      peek: s === viewport,
      row,
      pk,
      errored: row === undefined && state.errorAt(abs) !== null,
      selected,
      ariaSelected: hasSelection ? (selected ? "true" : "false") : undefined,
      selectable,
      cls,
      attrs,
    });
  }
  return out;
});

function clamp(n: number) {
  return clampTopIndex(n, state.totalCount.value, state.viewportRowCount.value);
}

// trackpad wheel events fire >120Hz; coalesce so planFetch + visibleSlots run once per frame.
let pendingTopIndex: number | null = null;
const topIndexBatch = useRafBatch<number>((next) => {
  pendingTopIndex = null;
  if (next !== state.topIndex.value) state.topIndex.value = next;
});

function scheduleTopIndex(next: number) {
  if (next === (pendingTopIndex ?? state.topIndex.value)) return;
  pendingTopIndex = next;
  topIndexBatch.schedule(next);
}

// Window mode: `clampActive` caps by `totalCount` (rows load on demand)
// instead of `results.length` (which only reflects the materialized island).
const prevNavMode = state.navMode.value;
state.navMode.value = "window";

onBeforeUnmount(() => {
  state.viewportRowCount.value = 0;
  state.navMode.value = prevNavMode;
});

function onWheel(event: WheelEvent) {
  // Dominantly-horizontal trackpad gestures fall through (no preventDefault)
  // to the native horizontal scroller.
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  event.preventDefault();
  const delta = Math.sign(event.deltaY) * props.wheelRowsPerTick;
  const target = pendingTopIndex ?? state.topIndex.value;
  scheduleTopIndex(clamp(target + delta));
}

function onKeydown(event: KeyboardEvent) {
  pointerIdx = -1;
  // Enter / Space on a control inside a cell stays with that control — the
  // nav handler guards them against interactive targets (see
  // `isInteractiveKeyTarget`), walking up to the element this handler is
  // bound on.
  state.handleNavKey(event, {
    enterAction: props.enterAction,
    mode: props.select,
  });
}

/**
 * The row a click lands on (set in the capture phase, so a checkbox that stops
 * the click still counts). The watcher below counts it in view when it is the
 * peek row: moving the window would put the NEXT row under the same `<tr>`
 * (rows are keyed by slot) for a double-click's second click. Cleared by the
 * watcher and by a key press, so keyboard navigation onto the peek row scrolls.
 */
let pointerIdx = -1;

// Keep the active row inside `[topIndex, topIndex + viewportRowCount)` so
// it stays in the DOM (aria-activedescendant requires the target to be
// rendered). `viewportRowCount` is required as a dep — when real rows
// replace skeletons they may measure taller, shrinking the viewport, and
// `topIndex` chosen against the old viewport drops the active row out of
// range.
watch([() => state.activeIndex.value, () => state.viewportRowCount.value], ([idx, viewport]) => {
  const inView = viewport + (idx === pointerIdx ? 1 : 0);
  pointerIdx = -1;
  if (idx < 0) return;
  if (viewport <= 0) return;
  const top = pendingTopIndex ?? state.topIndex.value;
  if (idx < top) {
    scheduleTopIndex(clamp(idx));
  } else if (idx >= top + inView) {
    scheduleTopIndex(clamp(idx - viewport + 1));
  }
});

// Touch drags lock to one axis per gesture, on the first move past
// `TOUCH_AXIS_SLOP_PX`: a vertical drag moves the window, a sideways one is
// left to the browser so the wrapper scrolls horizontally — the touch twin of
// `onWheel`'s rule. The pool's cells carry `touch-action: pan-x`
// (`ROW_POOL_CELL_STYLE`), so the browser never pans vertically from the rows,
// whenever it commits to a pan; cancelling a vertical move is only a fallback,
// skipped once the browser has made the move uncancelable.
const TOUCH_AXIS_SLOP_PX = 6;
/** The gesture in progress: start point, start `topIndex`, and the axis once locked. */
let gesture: { x: number; y: number; top: number; axis?: "x" | "y" } | null = null;

function onTouchStart(event: TouchEvent) {
  const touch = event.touches[0];
  if (!touch) return;
  gesture = { x: touch.clientX, y: touch.clientY, top: state.topIndex.value };
}

function onTouchMove(event: TouchEvent) {
  const touch = event.touches[0];
  if (touch === undefined || gesture === null) return;
  if (gesture.axis === undefined) {
    const dx = Math.abs(touch.clientX - gesture.x);
    const dy = Math.abs(touch.clientY - gesture.y);
    if (dx < TOUCH_AXIS_SLOP_PX && dy < TOUCH_AXIS_SLOP_PX) return;
    gesture.axis = dx > dy ? "x" : "y";
  }
  if (gesture.axis === "x") return;
  if (event.cancelable) event.preventDefault();
  if (props.rowHeight <= 0) return;
  const rowsDelta = Math.trunc((gesture.y - touch.clientY) / props.rowHeight);
  state.topIndex.value = clamp(gesture.top + rowsDelta);
}

function onTouchEnd() {
  gesture = null;
}

// `overflow-y: hidden` still scrolls by script, and the browser does so when a
// control in the clipped peek row takes focus — shifting the header. Rows move
// by `topIndex` only (keyboard navigation onto the peek row brings it into view
// that way), so the vertical scroll position stays 0.
function onWrapperScroll() {
  const wrapper = wrapperRef.value;
  if (wrapper && wrapper.scrollTop !== 0) wrapper.scrollTop = 0;
}

function onRowPointer(absIdx: number) {
  pointerIdx = absIdx;
}

function onRowClick(row: Row, event: MouseEvent, absIdx: number) {
  emit("row-click", row, event);
  state.setActive(absIdx);
  // Single-click never fires main-action — that's reserved for double-click
  // and Enter (per the keyboard contract). In `select="none"` click just
  // sets the active row; in select mode click toggles.
  // With `selectOn: "control"` only the checkbox toggles.
  if (props.select === "none" || props.selectOn === "control") return;
  // `toggleActiveSelection` gates on `rowSelectable` itself.
  state.toggleActiveSelection(props.select);
}

function onRowDblClick(row: Row, event: MouseEvent, absIdx: number) {
  emit("row-dblclick", row, event);
  // dblclick activates regardless of select mode; in select="none" the prior
  // single-click already requested main-action.
  state.setActive(absIdx);
  state.requestMainAction(event);
}

// Only reachable with every row loaded; positions are absolute indexes.
function onToggleAll() {
  if (!cachedScope.value) {
    const rows = allLoadedRows.value;
    if (rows) state.toggleAll(rows);
    return;
  }
  // Over the cached rows (see `cachedScope`), predicate indexes absolute.
  const entries = [...state.windowCache.value.entries()];
  state.toggleAll(
    entries.map(([, row]) => row),
    (i) => entries[i]![0],
  );
}

const { onSort, onHide, onFilter, onFiltersOff, onResetWidth, onReorder, onClearFilters } =
  useTableColumnHandlers(state);

// ── Viewport measurement ───────────────────────────────────────────────────
//
// The base owns its DOM, so it measures geometry directly via template refs
// instead of asking the wrapper to querySelector across the boundary.
// Emits raw `fits` (uncapped row count) + chrome + measured row stride; the
// Tier-1 wrapper applies its rows / minRows / maxRows constraints and
// writes container styles. This keeps min/max height policy at the user-facing
// surface where the props live, and DOM math in the renderer that owns the DOM.
const wrapperRef = ref<HTMLElement | null>(null);
const poolRef = ref<HTMLElement | null>(null);

let recomputeScheduled = false;
function scheduleRecompute() {
  if (recomputeScheduled) return;
  recomputeScheduled = true;
  void nextTick(() => {
    recomputeScheduled = false;
    recompute();
  });
}

function recompute() {
  const wrapper = wrapperRef.value;
  const tbody = poolRef.value;
  if (!wrapper) return;
  // wrapper.clientHeight excludes the horizontal scrollbar; offsetHeight
  // includes it.
  const wrapperClient = wrapper.clientHeight;
  const wrapperOffset = wrapper.offsetHeight;
  const hScrollbar = Math.max(0, wrapperOffset - wrapperClient);
  // Derive thead height as table.offsetHeight - tbody.offsetHeight when both
  // are measurable. This is more robust than reading `<thead>.offsetHeight`
  // directly, which can disagree with the actual layout (the row pool tbody
  // is what the rendered rows live in, so anchor everything to it).
  const tbodyHeight = tbody?.offsetHeight ?? 0;
  const table = tbody?.parentElement as HTMLTableElement | null;
  const tableHeight = table?.offsetHeight ?? 0;
  const theadHeight =
    table && tbody
      ? Math.max(0, tableHeight - tbodyHeight)
      : ((wrapper.querySelector("thead") as HTMLElement | null)?.offsetHeight ?? 0);
  const chromePx = theadHeight + hScrollbar;
  const usable = Math.max(0, wrapperClient - theadHeight);

  // `height` on `<tr>` is a *minimum* in CSS table layout — cell padding,
  // line-height, and borders can grow each row past `props.rowHeight`. If we
  // divide by the prop, we overcount and bottom rows clip. Measure the
  // ACTUAL rendered row stride from the tbody: average row height = tbody
  // height / row count. More robust than reading the first row's
  // `offsetHeight` (which can lie under `overflow: hidden`). `Math.ceil` is
  // a safety margin so an off-by-fraction can never overcount.
  const rowCount = tbody?.children.length ?? 0;
  const measuredRowHeight = rowCount > 0 && tbodyHeight > 0 ? Math.ceil(tbodyHeight / rowCount) : 0;
  const rowHeightPx = measuredRowHeight || props.rowHeight;
  const fits = Math.max(0, Math.floor(usable / rowHeightPx));
  // A band of a pixel or so is rounding (the stride is rounded up), not room.
  peekRow.value = usable - fits * rowHeightPx >= 2;

  emit("viewport-metrics-change", { fits, rowHeightPx, chromePx });
}

useResizeObserver(wrapperRef, scheduleRecompute);
useResizeObserver(poolRef, scheduleRecompute);

onMounted(() => {
  void nextTick(() => recompute());
});

// Row-height prop and column visibility change chrome height without
// resizing the wrapper itself — measure those explicitly. ResizeObservers
// already cover layout-driven causes (column widths flipping scrollbar
// visibility, pool reflow on first paint). `totalCount` is intentionally
// NOT a trigger: it fires on every block settlement during scroll, and
// each fire forces layout reads (offsetHeight/clientHeight) without
// affecting any geometry that recompute depends on.
watch(() => [props.rowHeight, columns.value], scheduleRecompute);
</script>

<template>
  <div class="as-window-table-scroll-area">
    <div ref="wrapperRef" class="as-window-table-wrapper" @scroll="onWrapperScroll">
      <table
        class="as-table as-table-stretch"
        :style="tableStyle"
        role="grid"
        :aria-rowcount="state.totalCount.value + 1"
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
          :aria-rowindex="1"
          @sort="onSort"
          @hide="onHide"
          @filter="onFilter"
          @filters-off="onFiltersOff"
          @reset-width="onResetWidth"
          @reorder="onReorder"
          @resize="state.setColumnWidth"
          @toggle-all="onToggleAll"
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
          :aria-activedescendant="
            state.activeIndex.value >= 0 ? state.rowId(state.activeIndex.value) : ''
          "
          @wheel="onWheel"
          @keydown="onKeydown"
          @touchstart="onTouchStart"
          @touchmove="onTouchMove"
          @touchend="onTouchEnd"
          @touchcancel="onTouchEnd"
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
              @click.capture="onRowPointer(slot.abs)"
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
                    v-for="bindings in [cellResolver(col, slot.row as Row, slot.abs)]"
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
            />
          </template>
        </tbody>
      </table>
      <!-- Error / empty placeholders render INSIDE the wrapper so they cover
           the empty pool body when there's nothing to show; suppressed during
           a `querying` refresh because the full-table overlay covers that case. -->
      <AsTableStatus
        :query-error="state.queryError.value"
        :is-empty="state.totalCount.value === 0"
        :querying="state.querying.value"
        :columns="columns"
        :search-term="state.searchTerm.value"
        :has-active-filters="hasActiveFilters"
        :on-clear-filters="onClearFilters"
        :on-retry="state.query"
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
