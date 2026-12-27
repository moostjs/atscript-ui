<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, type VNode } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type {
  AllRowsRow,
  FailedGroupsRow,
  GroupLink,
  GroupRow,
  GroupRowsSetting,
  MoreGroupsRow,
  TotalCell,
  TotalHeader,
} from "@atscript/ui-core/table";
import {
  allRowsWayOf,
  createColumnHandlers,
  groupRowsSettings,
  groupWayOf,
  nearestGroup,
  shimmerDelay,
  singleRowsOf,
  stepTowards,
  tallOf,
} from "@atscript/ui-core/table";
import {
  filledFilterCount,
  type GroupingTotal,
  type SelectionQuery,
  type TotalEntry,
} from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsFullNames } from "../composables/use-as-full-names";
import { useAsGroupingBar } from "../composables/use-as-grouping";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { useNotLoaded } from "../composables/use-not-loaded";
import { useTableGroups } from "../composables/use-table-groups";
import { useTableContext } from "../composables/use-table-state";
import AsGroupAllRows from "./internal/as-group-all-rows.vue";
import AsGroupHeader from "./internal/as-group-header.vue";
import AsGroupSingleRow from "./internal/as-group-single-row.vue";
import AsGroupingBar from "./internal/as-grouping-bar.vue";
import AsSearchNote from "./internal/as-search-note.vue";
import AsTableStatus from "./internal/as-table-status.vue";
import AsTotalHeader from "./internal/as-total-header.vue";
import { lazyPart } from "./internal/lazy-part";

const AsGroupRowsDialog = lazyPart(() => import("./defaults/as-group-rows-dialog.vue"));

/**
 * A table with totals: the groups of the table around it (`<AsTableRoot>` with a `grouping`), which
 * open level by level, a number per total, and a line of totals over all rows. A group of the last
 * level opens its rows, by default in a dialog (`group-rows`).
 */
const props = withDefaults(
  defineProps<{
    /** The name of the table for screen readers. Default: "Groups". */
    label?: string;
    /** The bar above it, to choose the groups and the totals. */
    bar?: boolean;
    /** Groups a level loads at once: 50 by default, 100 at most. */
    pageSize?: number;
    /**
     * Where a group of the last level leads: `"dialog"` (default) shows its rows in a dialog,
     * `"inside"` the first five below it, with the way to all of them,
     * `{ open: "page", href: "/orders" }` is a link to a page of yours with the group and the
     * filters in its address, `null` only emits `open-rows`. With `{ open: "dialog", href }` the
     * dialog has the link; with `{ open: "inside", href }` "All 132 rows" leads to the page.
     */
    groupRows?: GroupRowsSetting;
  }>(),
  { bar: true, groupRows: "dialog" },
);

const emit = defineEmits<{
  /** All rows of a group are asked for, in the dialog, on a page or by you; `filter` finds its rows, as `filterOf` of `useTableGroups` gives it. */
  (e: "open-rows", row: GroupRow, filter: SelectionQuery): void;
}>();

defineSlots<{
  /** The text of a group. */
  group?: (props: { row: GroupRow; text: string }) => unknown;
  /** One number: a line of a cell. `row` is `null` in the line of totals. */
  total?: (props: {
    row: GroupRow | null;
    total: GroupingTotal;
    column: ColumnDef | undefined;
    entry: TotalEntry | undefined;
    text: string;
  }) => unknown;
  /**
   * The first cell of a group at the last level. `open()` does what a click on its name does; `href`
   * is there when that leads to a page.
   */
  rows?: (props: {
    row: GroupRow;
    text: string;
    filter: SelectionQuery;
    href: string | undefined;
    open: () => void;
  }) => unknown;
  /** No rows match. */
  empty?: (props: {
    searchTerm?: string;
    hasActiveFilters: boolean;
    onClearFilters?: () => void;
  }) => unknown;
}>();

const table = useTableContext();
const { state, controls } = table;
const { t } = useAsTexts();
const singleRows = computed(() => singleRowsOf(props.groupRows));
const groups = useTableGroups(() => ({ pageSize: props.pageSize, singleRows: singleRows.value }));
const { rows, total, totals, depth, groupDirection, loading, outdated, message } = groups;
const { isEmpty, hasNothing, searchNote } = groups;
const lists = useAsGroupingBar();
const { levels } = lists;
/** Not while it is unknown yet: then there may be some. */
const isUngrouped = computed(() => state.grouping.value?.by.length === 0);
useAsFullNames();
const { onClearFilters } = createColumnHandlers(state);

const error = computed(() => groups.error.value ?? state.metadataError.value);
const hasActiveFilters = computed(() => filledFilterCount(state.filters.value) > 0);

const ariaSort = (direction: "asc" | "desc" | undefined) =>
  direction && (direction === "asc" ? "ascending" : "descending");

// ── The rows of a group ─────────────────────────────────────
const hasDialog = controls.groupRowsDialog !== null;
const hasListener = useHasEmitListener("onOpenRows");
const opened = shallowRef<{ row: GroupRow; filter: SelectionQuery; link?: GroupLink } | null>(null);
/** The key of the row whose button has opened the dialog. */
let openedFrom: string | undefined;
const isOpen = ref(false);
const wayOptions = computed(() => ({
  setting: props.groupRows,
  linkOf: groups.linkOf,
  hasDialog,
  hasListener: hasListener.value,
}));
const wayOf = (row: GroupRow) => groupWayOf(row, wayOptions.value);
const isLast = (row: GroupRow) => row.level === depth.value - 1;

function openRows(row: GroupRow, { opens, link } = wayOf(row), from = row.key) {
  if (opens === "inside") return groups.toggle(row);
  const filter = groups.filterOf(row);
  emit("open-rows", row, filter);
  if (opens === "page") link!.go();
  if (opens !== "dialog") return;
  opened.value = { row, filter, link };
  openedFrom = from;
  isOpen.value = true;
}
const groupOf = ({ parentKey }: AllRowsRow) =>
  rows.value.find((row): row is GroupRow => row.key === parentKey)!;
function followLink(row: GroupRow, link: GroupLink, event: MouseEvent) {
  const filter = groups.filterOf(row);
  if (link.follow(event)) emit("open-rows", row, filter);
}
const columnOfActions = computed(() => {
  const setting = groupRowsSettings(props.groupRows);
  return setting && "rowActionsColumn" in setting ? setting.rowActionsColumn : undefined;
});
const dialogProps = computed(
  () =>
    opened.value && {
      ...opened.value,
      rowActionsColumn: columnOfActions.value,
      open: isOpen.value,
      "onUpdate:open": (value: boolean) => (isOpen.value = value),
      // Safari does not focus a button that is clicked, so the dialog does not know where from.
      onCloseAutoFocus(event: Event) {
        const { key } = opened.value!.row;
        const nearest = nearestGroup(rows.value, opened.value!.row);
        if (focusRow(openedFrom) || focusRow(nearest)) event.preventDefault();
        else if (nearest !== key) {
          // The group is gone.
          event.preventDefault();
          void focusHeader(null);
        }
      },
    },
);
const tellNotLoaded = useNotLoaded(table);
function onNotLoaded(failure: Error) {
  opened.value = null;
  isOpen.value = false;
  tellNotLoaded(failure);
}

/** Where its page is, when it leads to one. */
function pageOf(row: GroupRow) {
  const { opens, link } = wayOf(row);
  return opens === "page" ? link!.href : undefined;
}

/** The element in the first cell of a group: a button where there is something to open. */
function openerOf(row: GroupRow) {
  if (row.canOpen) {
    return {
      is: "button",
      attrs: {
        type: "button",
        "aria-expanded": row.open,
        "aria-busy": row.loading || undefined,
        onClick: () => groups.toggle(row),
      },
      icon: row.loading ? "i-as-loading" : row.open ? "i-as-chevron-down" : "i-as-chevron-right",
    };
  }
  const { opens, link } = wayOf(row);
  if (!opens) return { is: "div" };
  if (opens === "page") {
    const onClick = (event: MouseEvent) => followLink(row, link!, event);
    return { is: "a", attrs: { href: link!.href, onClick }, icon: "i-as-arrow-right" };
  }
  return {
    is: "button",
    attrs: {
      type: "button",
      "aria-haspopup": opens === "dialog" ? "dialog" : undefined,
      onClick: () => openRows(row),
    },
    icon: "i-as-rows",
  };
}

// ── Focus ───────────────────────────────────────────────────
const body = useTemplateRef("body");
function focusRow(key: string | undefined) {
  const at = rows.value.findIndex((row) => row.key === key);
  const button =
    at < 0 ? null : body.value?.children[at]?.querySelector<HTMLElement>("button, a[href]");
  button?.focus();
  return !!button;
}

const head = useTemplateRef("head");
const stepLeft = () => (head.value ? stepTowards("left", head.value) : -1);
/** The header of a total, without one the first button of the table; `isOpen` opens its menu too. */
async function focusHeader(id: string | null, isOpen = false) {
  await nextTick();
  const at = totals.value.findIndex((header) => header.id === id);
  const place = at < 0 ? head.value?.closest("table") : head.value?.children[at + 1];
  const button = place?.querySelector("button");
  button?.focus();
  if (isOpen) button?.click();
}
function addLevel(field: string) {
  levels.add(field);
  void focusHeader(null);
}
function showUsualTotals() {
  lists.totals.addUsual();
  void focusHeader(totals.value[0]?.id ?? null);
}

/** Waits for new groups and gives the first one the focus, unless the user has moved on. */
async function focusFirst(loaded: Promise<string | undefined>, pressed: EventTarget | null) {
  const key = await loaded;
  await nextTick();
  const { activeElement } = document;
  if (activeElement === pressed || activeElement === document.body) focusRow(key);
}

function loadMore(row: MoreGroupsRow | FailedGroupsRow, { currentTarget }: Event) {
  const loaded = groups.loadMore(row);
  if (row.kind === "failed" && row.parentKey) focusRow(row.parentKey);
  else void focusFirst(loaded, currentTarget);
}
const retry = () => void focusFirst(groups.refresh(), document.activeElement);

// On mount, not in the template: a server would render another delay.
function startShimmer({ el }: VNode) {
  (el as HTMLElement).style.animationDelay = shimmerDelay();
}

const SKELETON_ROWS = 5;
/** Without a total there is a column to choose some. */
const columnCount = computed(() => 1 + Math.max(1, totals.value.length));
const lineProps = (
  row: GroupRow | null,
  { total: of, column }: TotalHeader,
  { entry, text }: TotalCell["lines"][number],
) => ({ row, total: of, column, entry, text });
</script>

<template>
  <div class="as-analytical-table-wrap">
    <AsGroupingBar v-if="bar && !hasNothing" :groups="groups" :lists="lists" />
    <div class="as-table-outer-wrap">
      <div class="as-table-scroll-container as-analytical-table-scroll">
        <div v-if="hasNothing" class="as-table-empty">
          <div class="as-vh-empty">
            <span class="as-vh-empty-icon i-as-grouping" aria-hidden="true" />
            <p class="as-vh-empty-title">{{ t("UI_GROUP_NOTHING") }}</p>
          </div>
        </div>
        <table
          v-else
          class="as-table as-table-stretch as-table-sticky as-analytical-table"
          :class="{ 'as-analytical-table-inside': singleRows }"
          :aria-label="label ?? t('UI_TABLE_GROUPS')"
          :aria-busy="loading || undefined"
        >
          <thead class="as-analytical-table-head">
            <tr ref="head">
              <th
                scope="col"
                class="as-analytical-table-group"
                :aria-sort="isUngrouped ? undefined : ariaSort(groupDirection)"
              >
                <AsGroupHeader v-if="!isUngrouped" :groups="groups" />
                <span v-else class="as-th-label">{{ t("UI_GROUP_COLUMN") }}</span>
              </th>
              <th
                v-for="header of totals"
                :key="header.id"
                scope="col"
                class="as-analytical-table-head-number"
                :class="{
                  'as-th-reorderable': totals.length > 1,
                  'as-th-dragging': header.dragging,
                  'as-th-drop-indicator-before': header.drop === 'before',
                  'as-th-drop-indicator-after': header.drop === 'after',
                }"
                data-as-name-box
                v-bind="totals.length > 1 ? lists.totals.getDragProps(header) : undefined"
                :aria-sort="isUngrouped ? undefined : ariaSort(header.direction)"
              >
                <AsTotalHeader
                  :total="header"
                  :totals="lists.totals"
                  :groups="groups"
                  :step-left="stepLeft"
                  @go="focusHeader"
                />
              </th>
              <th v-if="totals.length === 0" class="as-analytical-table-head-number">
                <button
                  v-if="lists.totals.canAdd.value"
                  type="button"
                  class="as-grouping-btn"
                  @click="showUsualTotals"
                >
                  <span class="as-grouping-btn-label">{{ t("UI_GROUP_USUAL_TOTALS") }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody ref="body">
            <tr v-if="isUngrouped && !isEmpty && !error && !searchNote && levels.canAdd.value">
              <td :colspan="columnCount" class="as-analytical-table-note-cell">
                <div class="as-analytical-table-note">
                  <span class="as-analytical-table-note-text">{{ t("UI_GROUP_NO_LEVELS") }}</span>
                  <button
                    v-for="{ field, label: name } of levels.addable.value.slice(0, 3)"
                    :key="field"
                    type="button"
                    class="as-grouping-btn"
                    @click="addLevel(field)"
                  >
                    <span class="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
                    <span class="as-grouping-btn-label">{{ name }}</span>
                  </button>
                </div>
              </td>
            </tr>
            <template v-if="!isUngrouped && loading && !outdated && !error">
              <tr
                v-for="n of SKELETON_ROWS"
                :key="`skeleton ${n}`"
                class="as-window-skeleton-row"
                aria-hidden="true"
                @vue:mounted="startShimmer"
              >
                <td v-for="column of columnCount" :key="column" class="as-window-skeleton-cell">
                  &nbsp;
                </td>
              </tr>
            </template>
            <template v-for="row of rows" :key="row.key">
              <tr
                v-if="row.kind === 'group'"
                :class="{
                  'as-analytical-table-row-top': row.level === 0 && (depth > 1 || singleRows),
                }"
                :style="{ '--as-group-level': row.level }"
              >
                <th scope="row" class="as-analytical-table-group">
                  <slot
                    v-if="isLast(row) && $slots.rows"
                    name="rows"
                    :row="row"
                    :text="row.text"
                    :filter="groups.filterOf(row)"
                    :href="pageOf(row)"
                    :open="() => openRows(row)"
                  />
                  <template v-else>
                    <component
                      :is="opener.is"
                      v-for="opener of [openerOf(row)]"
                      :key="opener.is"
                      class="as-analytical-table-group-label"
                      v-bind="opener.attrs"
                    >
                      <span
                        class="as-analytical-table-toggle"
                        :class="opener.icon"
                        :aria-hidden="opener.icon ? true : undefined"
                      />
                      <span
                        class="as-analytical-table-group-text"
                        :class="{
                          'as-analytical-table-group-empty': row.isEmpty,
                          'as-analytical-table-group-link': opener.is === 'a',
                        }"
                        ><span v-if="row.parents" class="as-sr-only">{{ `${row.parents} / ` }}</span
                        ><slot name="group" :row="row" :text="row.text">{{ row.text }}</slot></span
                      >
                      <span v-if="!row.canOpen && opener.icon" class="as-sr-only"
                        >, {{ t("UI_GROUP_SHOW_ROWS") }}</span
                      >
                    </component>
                  </template>
                </th>
                <td v-for="(cell, i) of row.cells" :key="cell.key" class="as-cell-number">
                  <span v-for="line of cell.lines" :key="line.key" class="as-analytical-table-line"
                    ><slot name="total" v-bind="lineProps(row, totals[i]!, line)">{{
                      line.text
                    }}</slot></span
                  >
                </td>
                <td v-if="row.cells.length === 0" />
              </tr>
              <tr
                v-else-if="row.kind === 'row'"
                class="as-group-row-line"
                :style="{ '--as-group-level': row.level }"
                @dblclick="groups.openRow(row, $event)"
              >
                <AsGroupSingleRow :row="row" @open="groups.openRow(row, $event)" />
              </tr>
              <tr
                v-else
                :class="{ 'as-group-row-line': singleRows && row.level === depth }"
                :style="{ '--as-group-level': row.level }"
              >
                <td :colspan="columnCount" class="as-analytical-table-note-cell">
                  <template v-if="row.kind === 'rows'">
                    <AsGroupAllRows
                      v-for="group of [groupOf(row)]"
                      :key="group.key"
                      :row="row"
                      :way="allRowsWayOf(group, wayOptions)"
                      @open="openRows(group, allRowsWayOf(group, wayOptions), row.key)"
                      @follow="followLink(group, allRowsWayOf(group, wayOptions).link!, $event)"
                    />
                  </template>
                  <div
                    v-else-if="row.kind === 'failed'"
                    class="as-analytical-table-note"
                    role="alert"
                  >
                    <span class="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
                    <span class="as-analytical-table-note-text" :title="row.error.message">{{
                      t(row.of === "rows" ? "UI_GROUP_ROWS_FAILED" : "UI_GROUP_FAILED")
                    }}</span>
                    <button
                      type="button"
                      class="as-analytical-table-note-btn"
                      @click="loadMore(row, $event)"
                    >
                      {{ t("UI_GROUP_TRY_AGAIN") }}
                    </button>
                  </div>
                  <div v-else class="as-analytical-table-note">
                    <button
                      type="button"
                      class="as-analytical-table-note-btn"
                      :aria-label="
                        row.level > 0 ? t('UI_GROUP_MORE_IN', { group: row.parents }) : undefined
                      "
                      :aria-busy="row.loading || undefined"
                      @click="loadMore(row, $event)"
                    >
                      <span
                        class="as-analytical-table-toggle"
                        :class="row.loading ? 'i-as-loading' : 'i-as-chevron-down'"
                        aria-hidden="true"
                      />
                      {{ t("UI_GROUP_MORE") }}
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
          <tfoot v-if="total" class="as-analytical-table-total" :data-tall="tallOf(total)">
            <tr>
              <th scope="row" class="as-analytical-table-group">
                <div class="as-analytical-table-group-label">
                  <span class="as-analytical-table-toggle" />
                  <span class="as-analytical-table-group-text">{{ t("UI_GROUP_TOTAL") }}</span>
                </div>
              </th>
              <td v-for="(cell, i) of total.cells" :key="cell.key" class="as-cell-number">
                <span v-for="line of cell.lines" :key="line.key" class="as-analytical-table-line"
                  ><slot name="total" v-bind="lineProps(null, totals[i]!, line)">{{
                    line.text
                  }}</slot></span
                >
              </td>
            </tr>
          </tfoot>
        </table>
        <div v-if="searchNote === 'says'" class="as-table-empty" role="status">
          <div class="as-vh-empty">
            <span class="as-vh-empty-icon i-as-search" aria-hidden="true" />
            <p class="as-vh-empty-title">{{ t("UI_GROUP_NO_SEARCH") }}</p>
            <button type="button" class="as-vh-empty-clear" @click="groups.clearSearch">
              {{ t("UI_GROUP_CLEAR_SEARCH") }}
            </button>
          </div>
        </div>
        <div v-else-if="searchNote" class="as-table-empty"><AsSearchNote :note="searchNote" /></div>
        <AsTableStatus
          :query-error="error"
          :is-empty="isEmpty"
          :querying="loading"
          :columns="state.allColumns.value"
          :search-term="state.searchTerm.value"
          :has-active-filters="hasActiveFilters"
          :on-clear-filters="onClearFilters"
          :on-retry="state.metadataError.value ? undefined : retry"
        >
          <template v-if="$slots.empty" #empty="scope"
            ><slot name="empty" v-bind="scope"
          /></template>
        </AsTableStatus>
      </div>
      <div v-if="loading && (outdated || error)" class="as-table-query-overlay">
        <span class="as-table-query-overlay-icon" aria-hidden="true" />
      </div>
    </div>
    <span class="as-sr-only" role="status">{{ message }}</span>
    <!-- What a change in the bar, its panels or a header has made. -->
    <span class="as-sr-only" role="status">{{ lists.message.value }}</span>
    <template v-if="dialogProps">
      <component
        :is="controls.groupRowsDialog"
        v-if="controls.groupRowsDialog"
        v-bind="dialogProps"
      />
      <AsGroupRowsDialog v-else v-bind="dialogProps" @failed="onNotLoaded" />
    </template>
  </div>
</template>
