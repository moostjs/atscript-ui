<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import type { ColumnDef } from "@atscript/ui";
import {
  arraysEqual,
  debounce,
  isFilled,
  isSimpleEq,
  columnFilterKind,
  isTemporalKind,
  parseColumnFilterInput,
  pickedConditions,
  pickedValues,
  type FilterCondition,
  textAround,
} from "@atscript/ui-table";
import {
  ComboboxRoot,
  ComboboxAnchor,
  ComboboxInput,
  ComboboxContent,
  ComboboxViewport,
} from "reka-ui";
import { useConditionFormat } from "../../composables/use-condition-format";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import { optionRows, valueColumn } from "@atscript/ui-core/table";
import { useDistinctPicker } from "../../composables/use-value-pickers";
import { useValueHelpTable } from "../../composables/use-value-help-table";
import { useDragScroll } from "../../composables/use-drag-scroll";
import AsTableBase from "../internal/as-table-base.vue";

const props = defineProps<{
  /** The column filtered: its chips word their values as the cells do. */
  column: ColumnDef;
}>();

const { state } = useTableContext();
// The column the picker works with (`state.valuePickers.boundColumn`).
const pickerColumn = () => state.valuePickers.boundColumn(props.column);
const { formatCondition } = useConditionFormat(state);
const { t } = useAsTexts();
const noMatchText = computed(() =>
  textAround(t, "UI_TABLE_NO_MATCH_SEARCH", "term", { term: searchTerm.value }),
);
const isTemporal = computed(() => isTemporalKind(columnFilterKind(props.column)));

const chipsScrollEl = ref<HTMLElement | null>(null);
useDragScroll(chipsScrollEl);

// ── The picker (`state.valuePickers.mode`) ─────────────────
// One per mount: `<AsFilterField>` rebuilds this body when the picker changes (a
// declined dictionary, a dictionary's values loaded as options) or the app's
// locale does, so the dictionary and distinct pickers ask in the new one.
const mode = state.valuePickers.mode(props.column);
const hasDropdown = !!mode;
const hasOptions = mode === "options";
const info = mode === "dictionary" ? pickerColumn().valueHelpInfo : undefined;

// The dictionary's picker table: its first page goes out as the dropdown first opens.
const dictionary = info ? useValueHelpTable(info, { limit: 10, provideContext: false }) : undefined;
const innerState = dictionary?.state;

// ── Distinct values (server-searched flat list) ─────────────
// One window-sized first page (shared with the dialog), the first 10 shown.
const DISTINCT_SHOWN = 10;
const distinctPicker = mode === "distinct" ? useDistinctPicker(pickerColumn()) : undefined;

// A 4xx (not readable for this caller) declines the picker: free text.
function kickoffResolve() {
  void dictionary?.resolve();
}

// ── Options (static data for dropdown) ─────────────────────
const enumRows = hasOptions ? computed(() => optionRows(pickerColumn())) : undefined;

const enumColumns: ColumnDef[] | undefined =
  hasOptions || distinctPicker ? [valueColumn(false, t)] : undefined;

// ── Dropdown rows & columns (unified) ──────────────────────
const dropdownRows = computed(() => {
  if (innerState) return innerState.results.value;
  if (distinctPicker) return distinctPicker.results.value.slice(0, DISTINCT_SHOWN);
  if (enumRows) return enumRows.value;
  return [];
});

const dropdownColumns = computed(() => {
  if (dictionary) return dictionary.columns.value;
  if (enumColumns) return enumColumns;
  return [];
});

const dropdownQuerying = computed(() => {
  if (innerState) return innerState.querying.value;
  return distinctPicker?.querying.value ?? false;
});

const dropdownQueryError = computed<Error | null>(() => {
  if (innerState) return innerState.queryError.value;
  return distinctPicker?.queryError.value ?? null;
});

const dropdownLoadingMetadata = computed(() => {
  if (innerState) return innerState.loadingMetadata.value;
  return false;
});

const seeAllCount = computed(() => {
  if (innerState) return innerState.totalCount.value;
  // distinct: the first page — the dialog pages the rest
  if (distinctPicker) return distinctPicker.results.value.length;
  if (enumRows) return enumRows.value.length;
  return 0;
});
/** "100+" when a distinct picker has more values than its first page, or the total is unknown. */
const seeAllLabel = computed(() => {
  if (distinctPicker?.more.value) return `${seeAllCount.value}+`;
  if (innerState && !innerState.totalCountKnown.value) return `${seeAllCount.value - 1}+`;
  return String(seeAllCount.value);
});

// ── Chip model ───────────────────────────────────────────────
interface ChipItem {
  key: string;
  label: string;
  condition: FilterCondition;
}

// The picked values, as the picker's typed option values (an old `"true"` shows picked).
const picked = (conditions: FilterCondition[] | undefined) =>
  pickedValues(pickerColumn(), conditions);

const selectedValues = ref<unknown[]>(
  hasDropdown ? picked(state.filters.value[props.column.path]) : [],
);

if (hasDropdown) {
  watch(selectedValues, (values) => {
    const current = picked(state.filters.value[props.column.path]);
    if (arraysEqual(values, current)) return;

    const existing = state.filters.value[props.column.path] ?? [];
    const others = existing.filter((c) => !isSimpleEq(c));
    // `setFieldFilter` drops the field when nothing is filled.
    state.setFieldFilter(props.column.path, [...pickedConditions(values), ...others]);
  });

  watch(
    () => state.filters.value[props.column.path],
    (conditions) => {
      const newValues = picked(conditions);
      if (arraysEqual(newValues, selectedValues.value)) return;
      selectedValues.value = newValues;
    },
  );
}

const chips = computed<ChipItem[]>(() => {
  const conditions = state.filters.value[props.column.path] ?? [];
  return conditions.filter(isFilled).map((cond, i) => ({
    key: `${cond.type}:${i}:${String(cond.value[0] ?? "")}`,
    label: formatCondition(props.column, cond),
    condition: cond,
  }));
});

function scrollChipsToEnd() {
  void nextTick(() => {
    const el = chipsScrollEl.value;
    if (el) el.scrollLeft = el.scrollWidth;
  });
}

watch(
  () => chips.value.length,
  (len, prev) => {
    if (len > prev) scrollChipsToEnd();
  },
);

// ── Row value extraction ───────────────────────────────────
function rowValueFn(row: Record<string, unknown>): unknown {
  return info ? row[info.targetField] : row.__value;
}

const inputId = useId();
const searchTerm = ref("");
const dropdownOpen = ref(false);

if (dictionary) {
  watch(
    dropdownOpen,
    async (open) => {
      if (!open) return;
      // Its columns clamped to the ones it shows (the dialog's rule), then one fetch: the
      // columnNames watcher and query() coalesce (see use-table-state.ts scheduleQuery).
      if (await dictionary.open()) dictionary.state.query();
    },
    { once: true },
  );
}

const serverSearch = !!info || !!distinctPicker;
const debouncedSearch = serverSearch
  ? debounce(() => {
      void doSearch(searchTerm.value);
    }, 500)
  : undefined;

if (distinctPicker) {
  // Each open asks (the pager reuses its unsearched first page); typing re-queries.
  watch(dropdownOpen, (open) => {
    if (open) void distinctPicker.search(searchTerm.value);
  });
}

onBeforeUnmount(() => {
  debouncedSearch?.cancel();
});

function onSearchInput(event: Event) {
  searchTerm.value = (event.target as HTMLInputElement).value;
  if (serverSearch) {
    debouncedSearch!();
  }
}

function doSearch(text: string) {
  return distinctPicker ? distinctPicker.search(text) : dictionary?.search(text);
}

function filterFunction(val: unknown[]): unknown[] {
  if (!hasOptions || !searchTerm.value) return val;
  const term = searchTerm.value.toLowerCase();
  return val.filter((item) => {
    if (typeof item === "object" && item !== null) {
      const row = item as Record<string, unknown>;
      return (
        String(row.__key ?? "")
          .toLowerCase()
          .includes(term) ||
        String(row.__label ?? "")
          .toLowerCase()
          .includes(term)
      );
    }
    return String(item).toLowerCase().includes(term);
  });
}

const noEnumMatches = computed(() => {
  if (!dropdownOpen.value) return false;
  if (distinctPicker) {
    return (
      !distinctPicker.querying.value &&
      !distinctPicker.queryError.value &&
      distinctPicker.results.value.length === 0
    );
  }
  if (!enumRows) return false;
  return filterFunction(enumRows.value).length === 0;
});

function removeChip(chip: ChipItem) {
  const existing = state.filters.value[props.column.path] ?? [];
  state.setFieldFilter(
    props.column.path,
    existing.filter((c) => c !== chip.condition),
  );
}

function clearAll() {
  state.removeFieldFilter(props.column.path);
}

function openFilterDialog() {
  dropdownOpen.value = false;
  state.openFilterDialog(props.column);
}

function onBackspace() {
  if (searchTerm.value !== "" || chips.value.length === 0) return;
  const existing = state.filters.value[props.column.path] ?? [];
  const filled = existing.filter(isFilled);
  if (filled.length === 0) return;
  const remaining = filled.slice(0, -1);
  if (remaining.length > 0) {
    state.setFieldFilter(props.column.path, remaining);
  } else {
    state.removeFieldFilter(props.column.path);
  }
}

function onAnchorClick() {
  dropdownOpen.value = true;
  kickoffResolve();
}

function onInputFocus() {
  dropdownOpen.value = true;
  kickoffResolve();
  scrollChipsToEnd();
}

/** Adds the typed text as a condition (`!=Active`, `<empty>`, `>5`…); `false` when it is none. */
function commitTyped(): boolean {
  const parsed = parseColumnFilterInput(searchTerm.value, pickerColumn());
  if (!parsed) return false;
  const existing = state.filters.value[props.column.path] ?? [];
  const filled = existing.filter(isFilled);
  // a value already picked stays one chip
  const duplicate = isSimpleEq(parsed) && picked(filled).includes(parsed.value[0]);
  if (!duplicate) state.setFieldFilter(props.column.path, [...filled, parsed]);
  searchTerm.value = "";
  return true;
}

const dropdownBodyEl = ref<HTMLElement | null>(null);

// With a picker, Enter commits the highlighted row (Reka). Typed text the list does not
// show — an operator (`!=Active`, `<empty>`), a raw value (`true`) — is a condition instead.
function onPickerEnter(event: KeyboardEvent) {
  const highlighted =
    dropdownOpen.value && dropdownBodyEl.value?.querySelector("[data-highlighted]");
  if (highlighted) return;
  if (commitTyped()) {
    event.preventDefault();
    (event.target as HTMLInputElement).value = "";
  }
}

// F4 on the search input opens the same filter dialog the value-help
// button does. The button itself is `tabindex="-1"` so Tab moves cleanly
// from one filter input to the next (same pattern as SAP UI5 ValueHelp).
function onF4(event: KeyboardEvent) {
  event.preventDefault();
  openFilterDialog();
}
</script>

<template>
  <div class="as-filter-field" :aria-disabled="dropdownLoadingMetadata ? true : undefined">
    <label :for="inputId" class="as-filter-field-label">{{ column.label }}</label>
    <div class="as-filter-field-body">
      <div v-if="dropdownLoadingMetadata" class="as-filter-field-loading">
        <span class="as-filter-field-loading-icon" aria-hidden="true" />
      </div>
      <ComboboxRoot
        v-else-if="hasDropdown"
        v-model="selectedValues"
        v-model:open="dropdownOpen"
        :multiple="true"
        :reset-search-term-on-blur="false"
        :ignore-filter="serverSearch"
        as-child
      >
        <ComboboxAnchor as-child>
          <div class="as-filter-field-input" @click="onAnchorClick">
            <div ref="chipsScrollEl" class="as-filter-field-chips">
              <span v-for="chip in chips" :key="chip.key" class="as-filter-field-chip">
                {{ chip.label }}
                <span
                  class="as-filter-field-chip-remove"
                  role="button"
                  tabindex="-1"
                  :aria-label="`${t('UI_REMOVE')} ${chip.label}`"
                  @click.stop.prevent="removeChip(chip)"
                >
                  <span class="i-as-close" aria-hidden="true" />
                </span>
              </span>
            </div>

            <ComboboxInput as-child>
              <input
                :id="inputId"
                class="as-filter-field-search"
                @input="onSearchInput"
                @keydown.enter="onPickerEnter"
                @keydown.backspace="onBackspace"
                @keydown.f4="onF4"
                @focus="onInputFocus"
              />
            </ComboboxInput>
          </div>
        </ComboboxAnchor>

        <ComboboxContent
          class="as-filter-field-dropdown"
          :side-offset="4"
          align="start"
          position="popper"
          @open-auto-focus.prevent
        >
          <ComboboxViewport>
            <div ref="dropdownBodyEl" class="as-filter-field-dropdown-body">
              <AsTableBase
                render-mode="combobox"
                :row-value-fn="rowValueFn"
                :columns="dropdownColumns"
                :rows="dropdownRows"
                :sorters="[]"
                :querying="dropdownQuerying"
                :query-error="dropdownQueryError"
                :search-term="searchTerm"
                :sticky-header="true"
                :column-menu="{ sort: false, filters: false, hide: false }"
              />
              <div v-if="dropdownQuerying" class="as-table-query-overlay">
                <span class="as-table-query-overlay-icon" aria-hidden="true" />
              </div>
            </div>
            <div v-if="noEnumMatches" class="as-vh-empty">
              <span class="as-vh-empty-icon i-as-search" aria-hidden="true" />
              <p class="as-vh-empty-title">{{ t("UI_TABLE_NO_MATCHING") }}</p>
              <p v-if="searchTerm" class="as-vh-empty-body">
                {{ noMatchText[0]
                }}<span v-if="noMatchText[1]" class="as-vh-empty-code">"{{ noMatchText[1] }}"</span
                >{{ noMatchText[2] }}
              </p>
              <p v-else class="as-vh-empty-body">{{ t("UI_TABLE_NO_ENTRIES") }}</p>
            </div>
          </ComboboxViewport>

          <div v-if="chips.length > 0 || seeAllCount > 10" class="as-filter-field-dropdown-footer">
            <button v-if="chips.length > 0" type="button" @click="clearAll">
              <span>{{ t("UI_RESET") }}</span>
            </button>
            <button v-if="seeAllCount > 10" type="button" @click="openFilterDialog">
              <span>{{ t("UI_FILTER_SEE_ALL", { count: seeAllLabel }) }}</span>
              <span class="as-kbd">F4</span>
            </button>
          </div>
        </ComboboxContent>
      </ComboboxRoot>

      <!-- Plain input (no dropdown) -->
      <div v-else class="as-filter-field-input">
        <div ref="chipsScrollEl" class="as-filter-field-chips">
          <span v-for="chip in chips" :key="chip.key" class="as-filter-field-chip">
            {{ chip.label }}
            <span
              class="as-filter-field-chip-remove"
              role="button"
              tabindex="-1"
              :aria-label="`${t('UI_REMOVE')} ${chip.label}`"
              @click.stop.prevent="removeChip(chip)"
            >
              &times;
            </span>
          </span>
        </div>
        <input
          :id="inputId"
          class="as-filter-field-search"
          :value="searchTerm"
          :placeholder="isTemporal ? t('UI_FILTER_DATE_PLACEHOLDER') : undefined"
          @input="searchTerm = ($event.target as HTMLInputElement).value"
          @keydown.backspace="onBackspace"
          @keydown.enter.prevent="commitTyped"
          @keydown.f4="onF4"
          @focus="scrollChipsToEnd()"
        />
      </div>

      <!-- `tabindex="-1"`: don't compete with the field's own input for tab
           order — Tab moves cleanly between filter fields, F4 on the input
           opens this dialog. Button stays click-target for mouse users. -->
      <button
        type="button"
        class="as-filter-field-f4"
        tabindex="-1"
        :aria-label="t('UI_FILTER_OPEN_DIALOG')"
        :title="t('UI_FILTER_OPEN_DIALOG')"
        @click="openFilterDialog"
      >
        <span class="i-as-value-help" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
