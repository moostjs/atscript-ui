<script setup lang="ts">
import { onMounted, onScopeDispose, type Ref } from "vue";
import type { FilterExpr } from "@uniqu/core";
import type { ClientFactory, ValueHelpInfo } from "@atscript/ui";
import { createValueHelpToolbar, openValueHelp } from "@atscript/ui-core/table";
import type { ReactiveTableState } from "../../types";
import { useTableContext } from "../../composables/use-table-state";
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
  /** Picks the values of a text pasted into the search box; `false`: a text to search for. */
  paste?: (text: string, setSearch: (text: string) => void) => boolean;
  /** What the last paste did. */
  note?: string;
}>();
const emit = defineEmits<{ pick: [row: Row] }>();
const { t } = useAsTexts();

const info = props.info;

function dictionaryState(binding: ValueHelpInfo): ReactiveTableState {
  // The scope, AND'd into every query; fields it pins with `=` are constant in the picker —
  // no column, no filter input. A 4xx declines the picker: a filter dialog falls back to its
  // conditions tab.
  const dictionary = useValueHelpTable(binding, {
    scope: () => ({
      filter: props.filter ?? binding.filter,
      pinned: props.pinned ?? binding.pinned,
    }),
    clientFactory: props.clientFactory,
    provideContext: true,
    selectionPersistence: "persist",
    selectedRows: props.selection,
  });
  onMounted(() => void openValueHelp(dictionary, props.search));
  return dictionary.state;
}
const innerState = info ? dictionaryState(info) : useTableContext().state;

// Enter: `"multi"` toggles the active row (nobody listens for the main action);
// `"single"` picks it, as a double-click does.
const navBridge = useTableNavBridge(innerState);
const pickListener =
  props.select === "single" ? { mainAction: (row: Row) => emit("pick", row) } : {};

const toolbar = createValueHelpToolbar(innerState);
onScopeDispose(toolbar.start());
const { searchable, showFilters, hasFilterFields, hasActiveFilters, recordCount } = toolbar;
const { searchTerm } = innerState;

function onPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData("text") ?? "";
  if (props.paste?.(text, (next) => (searchTerm.value = next))) event.preventDefault();
}

function onSearchInput(event: Event) {
  searchTerm.value = (event.target as HTMLInputElement).value;
}
</script>

<template>
  <div class="as-filter-value-help">
    <div class="as-filter-value-help-toolbar">
      <div v-if="searchable" class="as-filter-value-help-search-wrap">
        <span class="as-filter-value-help-search-icon i-as-search" aria-hidden="true" />
        <input
          :value="searchTerm"
          type="text"
          class="as-filter-value-help-search"
          :placeholder="t('UI_SEARCH_PLACEHOLDER')"
          autocomplete="off"
          @input="onSearchInput"
          @paste="onPaste"
          @keydown="navBridge.onKeydown($event)"
        />
      </div>
      <span class="as-filter-value-help-count">
        <button
          v-if="info && searchable && hasFilterFields"
          type="button"
          class="as-filter-value-help-filters-toggle"
          :class="{ 'as-filter-value-help-filters-toggle-active': showFilters }"
          :title="t(showFilters ? 'UI_FILTER_HIDE_FILTERS' : 'UI_FILTER_SHOW_FILTERS')"
          @click="showFilters = !showFilters"
        >
          <span class="i-as-filter" aria-hidden="true" />
        </button>
        <span class="as-filter-value-help-count-text">{{
          recordCount === undefined
            ? ""
            : t(recordCount === 1 ? "UI_TABLE_RECORDS_ONE" : "UI_TABLE_RECORDS", {
                count: recordCount,
              })
        }}</span>
      </span>
    </div>
    <p v-if="paste" role="status" class="as-filter-value-help-note">{{ note }}</p>
    <div v-if="info && showFilters" class="as-filter-value-help-filters">
      <AsFilters />
      <div class="as-spacer" />
      <button
        v-if="hasActiveFilters"
        type="button"
        class="as-filter-dialog-clear-all"
        @click="innerState.resetFilters()"
      >
        {{ t("UI_CLEAR_ALL") }}
      </button>
    </div>
    <!-- One window-table chrome for every picker: the dictionary state above or the
         parent's in-memory one, both in context. `"multi"` renders the checkbox
         column; `"single"` none — Enter or a double-click picks. -->
    <AsWindowTable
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
