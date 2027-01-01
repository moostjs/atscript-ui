<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { columnFilterKind, isTemporalKind, textAround } from "@atscript/ui-table";
import {
  ComboboxRoot,
  ComboboxAnchor,
  ComboboxInput,
  ComboboxContent,
  ComboboxViewport,
} from "reka-ui";
import { enterInOpenList, keepTabInDialog } from "@atscript/ui-core/form";
import { focusBesideChips } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsFilterField } from "../../composables/use-as-filter-field";
import { useAsFullNames } from "../../composables/use-as-full-names";
import { useDragScroll } from "../../composables/use-drag-scroll";
import AsTableBase from "../internal/as-table-base.vue";

const props = defineProps<{
  /** The column filtered: its chips word their values as the cells do. */
  column: ColumnDef;
}>();

const { t } = useAsTexts();
useAsFullNames();

// One per mount: `<AsFilterField>` rebuilds this body when the picker changes (a
// declined dictionary, a dictionary's values loaded as options) or the app's
// locale does, so the dictionary and distinct pickers ask in the new one.
const field = useAsFilterField(() => props.column);
const {
  hasPicker,
  matching,
  chips,
  search,
  setSearch,
  pending,
  commitTyped,
  hint,
  locked,
  removeChip,
  removeLast,
  clear,
  openDialog,
  open,
  openPicker,
  selected: selectedValues,
  columns,
  rows,
  rowValueFn,
  noMatches,
  loadingMetadata,
  querying,
  queryError,
  count,
  seeAllText,
  paste,
  pasteResult,
  undoPaste,
  pasteAsOne,
  onPasteKey,
  linkNote,
} = field;

// Searched here, unless the server does it, and not by Reka: its list would keep to the typed text
// after that became a condition.
const shown = computed(() => matching(rows.value));

const inputId = useId();
// Reka's popup is not the list box: it also holds the table's header and the footer.
const listId = `${inputId}-list`;
const isTemporal = computed(() => isTemporalKind(columnFilterKind(props.column)));
// Beside a chip there is no room for how a date is written, and one is there to be seen.
const placeholder = computed(
  () =>
    hint.value ??
    (isTemporal.value && chips.value.length === 0 ? t("UI_FILTER_DATE_PLACEHOLDER") : undefined),
);
const noMatchText = computed(() =>
  textAround(t, "UI_TABLE_NO_MATCH_SEARCH", "term", { term: search.value }),
);

const chipsScrollEl = ref<HTMLElement | null>(null);
useDragScroll(chipsScrollEl);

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

function onSearchInput(event: Event) {
  setSearch((event.target as HTMLInputElement).value);
}

// The focus that comes back from a button below the field asks for no values.
let isBack = false;
function onPickerFocus() {
  if (!isBack) openPicker();
  scrollChipsToEnd();
}

function onFieldClick(event: MouseEvent) {
  openPicker();
  focusBesideChips(event);
}

function onPaste(event: ClipboardEvent) {
  if (paste(event.clipboardData?.getData("text") ?? "")) event.preventDefault();
}

const boxEl = ref<HTMLElement | null>(null);
/** The buttons go with the message: the focus goes to the input. */
function backToInput(action: () => void) {
  isBack = true;
  boxEl.value?.querySelector<HTMLElement>(".as-filter-field-search")?.focus();
  isBack = false;
  action();
}

// Before Reka, which would pick a row of an earlier text: until the rows are those of the typed
// text, Enter takes the text itself.
function onKeydownFirst(event: KeyboardEvent) {
  if (onPasteKey(event)) return;
  const early = pending.value;
  if (enterInOpenList(event, { open: open.value, pending: early }) && early) commitTyped();
}

const dropdownBodyEl = ref<HTMLElement | null>(null);

// With a picker, Enter commits the highlighted row (Reka). Typed text the list does not
// show — an operator (`!=Active`, `<empty>`), a raw value (`true`) — is a condition instead.
function onPickerEnter(event: KeyboardEvent) {
  const highlighted = open.value && dropdownBodyEl.value?.querySelector("[data-highlighted]");
  if (highlighted) return;
  if (commitTyped()) event.preventDefault();
}

function onTab(event: KeyboardEvent) {
  open.value = false;
  keepTabInDialog(event);
}

// The option Reka marks. It keeps the last one when its rows are gone.
const combobox = ref<{ highlightedElement?: HTMLElement } | null>(null);
const markedId = ref<string>();
watch(
  [open, () => combobox.value?.highlightedElement, shown],
  ([isOpen, marked]) => {
    markedId.value = isOpen && marked?.isConnected ? marked.id : undefined;
  },
  { flush: "post" },
);

// F4 on the search input opens the same filter dialog the value-help
// button does. The button itself is `tabindex="-1"` so Tab moves cleanly
// from one filter input to the next (same pattern as SAP UI5 ValueHelp). So
// are the buttons of the dropdown: F4 is its "See all", Ctrl/Cmd+Backspace in
// the empty input its "Reset".
function onF4(event: KeyboardEvent) {
  event.preventDefault();
  openDialog();
}

function onBackspace(event: KeyboardEvent) {
  const all = event.ctrlKey || event.metaKey;
  // Held down to delete the typed words, it leaves the chips.
  if (!(all && event.repeat)) removeLast(all);
}
</script>

<template>
  <div ref="boxEl" class="as-filter-field-box">
    <div class="as-filter-field" :aria-disabled="loadingMetadata ? true : undefined">
      <label :for="inputId" class="as-filter-field-label" data-as-name>{{ column.label }}</label>
      <div class="as-filter-field-body">
        <div v-if="loadingMetadata" class="as-filter-field-loading">
          <span class="as-filter-field-loading-icon" aria-hidden="true" />
        </div>
        <ComboboxRoot
          v-else-if="hasPicker"
          ref="combobox"
          v-model="selectedValues"
          v-model:open="open"
          :multiple="true"
          :reset-search-term-on-blur="false"
          :reset-search-term-on-select="false"
          :ignore-filter="true"
          as-child
        >
          <ComboboxAnchor as-child>
            <div
              class="as-filter-field-input"
              @click="onFieldClick"
              @keydown.capture="onKeydownFirst"
            >
              <div ref="chipsScrollEl" class="as-filter-field-chips">
                <span
                  v-for="chip in chips"
                  :key="chip.key"
                  class="as-filter-field-chip"
                  data-as-name-box
                >
                  <button
                    v-if="chip.count"
                    type="button"
                    tabindex="-1"
                    class="as-filter-field-chip-open"
                    data-as-name
                    @click.stop="openDialog"
                  >
                    {{ chip.label }}
                  </button>
                  <span v-else class="as-filter-field-chip-text" data-as-name>{{
                    chip.label
                  }}</span>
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

              <ComboboxInput as-child :model-value="search" @update:model-value="setSearch">
                <input
                  :id="inputId"
                  class="as-filter-field-search"
                  :aria-controls="open ? listId : undefined"
                  :aria-activedescendant="markedId"
                  @keydown.enter="onPickerEnter"
                  @keydown.backspace="onBackspace"
                  @keydown.f4="onF4"
                  @keydown.tab="onTab"
                  @paste="onPaste"
                  @focus="onPickerFocus"
                />
              </ComboboxInput>
            </div>
          </ComboboxAnchor>

          <ComboboxContent
            class="as-filter-field-dropdown"
            :side-offset="4"
            align="start"
            position="popper"
            :role="undefined"
            :aria-multiselectable="undefined"
            :aria-orientation="undefined"
            @open-auto-focus.prevent
          >
            <!-- Chromium makes a scrolling box a tab stop: Tab would land in the open dropdown. -->
            <ComboboxViewport tabindex="-1">
              <div ref="dropdownBodyEl" class="as-filter-field-dropdown-body">
                <AsTableBase
                  render-mode="combobox"
                  :listbox="{ id: listId, 'aria-label': column.label }"
                  :row-value-fn="rowValueFn"
                  :columns="columns"
                  :rows="shown"
                  :sorters="[]"
                  :querying="querying"
                  :query-error="queryError"
                  :search-term="search"
                  :sticky-header="true"
                  :column-menu="{ sort: false, filters: false, hide: false }"
                />
                <div v-if="querying" class="as-table-query-overlay">
                  <span class="as-table-query-overlay-icon" aria-hidden="true" />
                </div>
              </div>
              <div v-if="noMatches" class="as-vh-empty">
                <span class="as-vh-empty-icon i-as-search" aria-hidden="true" />
                <p class="as-vh-empty-title">{{ t("UI_TABLE_NO_MATCHING") }}</p>
                <p v-if="search" class="as-vh-empty-body">
                  {{ noMatchText[0]
                  }}<span v-if="noMatchText[1]" class="as-vh-empty-code"
                    >"{{ noMatchText[1] }}"</span
                  >{{ noMatchText[2] }}
                </p>
                <p v-else class="as-vh-empty-body">{{ t("UI_TABLE_NO_ENTRIES") }}</p>
              </div>
            </ComboboxViewport>

            <!-- A press leaves the focus in the input, also when it removes its button. -->
            <div
              v-if="chips.length > 0 || count > 10"
              class="as-filter-field-dropdown-footer"
              @mousedown.prevent
            >
              <button v-if="chips.length > 0" type="button" tabindex="-1" @click="clear">
                <span>{{ t("UI_RESET") }}</span>
              </button>
              <button v-if="count > 10" type="button" tabindex="-1" @click="openDialog">
                <span>{{ seeAllText }}</span>
                <span class="as-kbd">F4</span>
              </button>
            </div>
          </ComboboxContent>
        </ComboboxRoot>

        <!-- Plain input (no dropdown) -->
        <div v-else class="as-filter-field-input" @click="focusBesideChips">
          <div ref="chipsScrollEl" class="as-filter-field-chips">
            <span
              v-for="chip in chips"
              :key="chip.key"
              class="as-filter-field-chip"
              data-as-name-box
            >
              <button
                v-if="chip.count"
                type="button"
                tabindex="-1"
                class="as-filter-field-chip-open"
                data-as-name
                @click="openDialog"
              >
                {{ chip.label }}
              </button>
              <span v-else class="as-filter-field-chip-text" data-as-name>{{ chip.label }}</span>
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
          <input
            :id="inputId"
            class="as-filter-field-search"
            :value="search"
            :placeholder="placeholder"
            :title="hint"
            :readonly="locked"
            @input="onSearchInput"
            @keydown.backspace="onBackspace"
            @keydown="onPasteKey"
            @keydown.enter.prevent="commitTyped"
            @keydown.f4="onF4"
            @keydown.tab="onTab"
            @paste="onPaste"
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
          @click="openDialog"
        >
          <span class="i-as-value-help" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div class="as-filter-field-note">
      <span role="status" class="as-filter-note">{{ pasteResult?.message }}</span>
      <button
        v-if="pasteResult?.canUndo"
        type="button"
        class="as-filter-note-btn"
        @click="backToInput(undoPaste)"
      >
        {{ t("UI_FILTER_PASTE_UNDO") }}
      </button>
      <button
        v-if="pasteResult?.canUseAsOne"
        type="button"
        class="as-filter-note-btn"
        @click="backToInput(pasteAsOne)"
      >
        {{ t("UI_FILTER_PASTE_WHOLE") }}
      </button>
      <span role="status" class="as-filter-note">{{ linkNote }}</span>
    </div>
  </div>
</template>
