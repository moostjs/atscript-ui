<script setup lang="ts">
import { computed, onMounted, ref, watch, type Ref } from "vue";
import type { FilterExpr } from "@uniqu/core";
import type { ClientFactory, ValueHelpInfo } from "@atscript/ui";
import { filledFilterCount, isColumnFilterable } from "@atscript/ui-table";
import type { ReactiveTableState } from "../../types";
import { useTableContextOptional } from "../../composables/use-table-state";
import { useValueHelpTable } from "../../composables/use-value-help-table";
import { useTableNavBridge } from "../../composables/use-table-nav-bridge";
import AsWindowTable from "../as-window-table.vue";
import AsFilterDialog from "../defaults/as-filter-dialog.vue";
import AsConfigDialog from "../defaults/as-config-dialog.vue";
import AsFilters from "../as-filters.vue";
import { useAsTexts } from "@atscript/vue-form/locale";

type Row = Record<string, unknown>;

/**
 * The inner table of the value-help pickers: the table filter dialog's
 * (`select: "multi"`, values toggled into `selection`) and a form field's
 * picker dialog (`select: "single"`, Enter or a double-click picks a row).
 * With `info` it reads the dictionary itself; without, it renders the table
 * state its parent provided (the enum and distinct-values pickers).
 */
const props = defineProps<{
  select: "multi" | "single";
  /** The binding whose dictionary the table lists. */
  info?: ValueHelpInfo;
  /** The dictionary scope, AND'd into every query. Default: `info.filter`. */
  filter?: FilterExpr;
  /** Fields the scope pins: constant, so no column and no filter input. Default: `info.pinned`. */
  pinned?: string[];
  /** Text searched for once the dictionary is known to be searchable. */
  search?: string;
  /** The selected values (`"multi"`), kept as the selection model of the table. */
  selection?: Ref<unknown[]>;
  clientFactory?: ClientFactory;
}>();
const emit = defineEmits<{ pick: [row: Row] }>();
const { t } = useAsTexts();

// The table around the picker (a filter dialog's) — read before the inner state is provided.
const outer = useTableContextOptional();
const info = props.info;

let innerState: ReactiveTableState | undefined;
if (info) {
  // The scope, AND'd into every query; fields it pins with `=` are constant in the picker —
  // no column, no filter input. A 4xx declines the picker: a filter dialog falls back to its
  // conditions tab.
  const dictionary = useValueHelpTable(info, {
    scope: () => ({ filter: props.filter ?? info.filter, pinned: props.pinned ?? info.pinned }),
    clientFactory: props.clientFactory,
    limit: 100,
    provideContext: true,
    selectionPersistence: "persist",
    selectedRows: props.selection,
  });
  const inner = (innerState = dictionary.state);
  // Its columns clamped (`@ui.valueHelp.column`, else the dictionary view), the filter
  // inputs seeded, then one fetch (the state coalesces them).
  onMounted(async () => {
    if (!(await dictionary.open())) return;
    if (inner.filterFields.value.length === 0) {
      inner.filterFields.value = dictionary.columns.value
        .filter(isColumnFilterable)
        .map((c) => c.path);
    }
    if (props.search && inner.tableDef.value?.searchable) inner.searchTerm.value = props.search;
    inner.query();
  });
} else {
  innerState = outer?.state;
}

// Enter: `"multi"` toggles the active row (nobody listens for the main action);
// `"single"` picks it, as a double-click does.
const navBridge = innerState ? useTableNavBridge(innerState) : undefined;
const pickListener =
  props.select === "single" ? { mainAction: (row: Row) => emit("pick", row) } : {};

const searchable = computed(() => !!innerState?.tableDef.value?.searchable);

const showFilters = ref(false);
watch(
  searchable,
  (v) => {
    showFilters.value = !v;
  },
  { immediate: true },
);

const hasFilterableFields = computed(
  () => !!innerState && innerState.filterFields.value.length > 0,
);

/** The record count: `"100+"` while the source reports no total, none before the first answer. */
const recordCount = computed(() => {
  if (!innerState || innerState.loading.value) return undefined;
  const { totalCount, totalCountKnown } = innerState;
  return totalCountKnown.value ? totalCount.value : `${totalCount.value - 1}+`;
});

const hasActiveFilters = computed(() =>
  innerState
    ? filledFilterCount(innerState.filters.value) > 0 || innerState.residualFilters.value.length > 0
    : false,
);

function clearAllFilters() {
  innerState?.resetFilters();
}
</script>

<template>
  <div class="as-filter-value-help">
    <div class="as-filter-value-help-toolbar">
      <div v-if="searchable" class="as-filter-value-help-search-wrap">
        <span class="as-filter-value-help-search-icon i-as-search" aria-hidden="true" />
        <input
          :value="innerState?.searchTerm.value ?? ''"
          type="text"
          class="as-filter-value-help-search"
          :placeholder="t('UI_SEARCH_PLACEHOLDER')"
          autocomplete="off"
          @input="
            (e: Event) => {
              if (innerState) innerState.searchTerm.value = (e.target as HTMLInputElement).value;
            }
          "
          @keydown="(e: KeyboardEvent) => navBridge?.onKeydown(e)"
        />
      </div>
      <span class="as-filter-value-help-count">
        <button
          v-if="info && searchable && hasFilterableFields"
          type="button"
          class="as-filter-value-help-filters-toggle"
          :class="{ 'as-filter-value-help-filters-toggle-active': showFilters }"
          :title="t(showFilters ? 'UI_FILTER_HIDE_FILTERS' : 'UI_FILTER_SHOW_FILTERS')"
          @click="showFilters = !showFilters"
        >
          <span class="i-as-filter" aria-hidden="true" />
        </button>
        {{ recordCount === undefined ? "" : t("UI_TABLE_RECORDS", { count: recordCount }) }}
      </span>
    </div>
    <div v-if="info && showFilters" class="as-filter-value-help-filters">
      <AsFilters />
      <div class="as-spacer" />
      <button
        v-if="hasActiveFilters"
        type="button"
        class="as-filter-dialog-clear-all"
        @click="clearAllFilters"
      >
        {{ t("UI_CLEAR_ALL") }}
      </button>
    </div>
    <!-- One window-table chrome for every picker: the dictionary state above or the
         parent's in-memory one, both in context. `"multi"` renders the checkbox
         column; `"single"` none — Enter or a double-click picks. -->
    <AsWindowTable
      v-if="innerState"
      :select="select === 'multi' ? 'multi' : 'none'"
      :column-menu="{
        sort: true,
        filters: !!info,
        hide: false,
      }"
      v-on="pickListener"
    />
    <!-- A dictionary only: the inner table's column menu opens its own filter / config
         dialogs. The enum and distinct pickers have filters/hide disabled. -->
    <template v-if="info">
      <AsFilterDialog />
      <AsConfigDialog />
    </template>
  </div>
</template>
