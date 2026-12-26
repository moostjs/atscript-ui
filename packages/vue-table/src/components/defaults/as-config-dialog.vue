<script setup lang="ts">
import { computed, onScopeDispose } from "vue";
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "reka-ui";
import { textAround } from "@atscript/ui-table";
import { createConfigDraft } from "@atscript/ui-core/table";
import type { ConfigTab } from "../../types";
import { useTableContext } from "../../composables/use-table-state";
import { useTableComponent } from "../../composables/use-table-component";
import { useDialogTabKeyboard } from "../../composables/use-dialog-tab-keyboard";
import { useNotLoaded } from "../../composables/use-not-loaded";
import AsFieldsSelector from "../internal/as-fields-selector.vue";
import AsSortersConfig from "../internal/as-sorters-config.vue";
import { lazyPart } from "../internal/lazy-part";
import { useAsTexts } from "@atscript/vue-form/locale";

// Only a table with a grouping needs it.
const AsGroupingConfig = lazyPart(() => import("../internal/as-grouping-config.vue"));

const table = useTableContext();
const { state, controls } = table;
const { t } = useAsTexts();
// Static skin-slot resolution — `controls.fieldsSelector` / `controls.sortersConfig`
// replace the internal defaults without them ever being public exports.
const FieldsSelector = useTableComponent("fieldsSelector", AsFieldsSelector);
const SortersConfig = useTableComponent("sortersConfig", AsSortersConfig);

const draft = createConfigDraft(state);
onScopeDispose(draft.start());
const {
  columns: columnsModel,
  filters: filtersModel,
  sorters: sortersModel,
  grouping: groupingModel,
  filterableColumns,
  summary: tabSummary,
  apply,
  cancel,
} = draft;

const tellNotLoaded = useNotLoaded(table);
/** The next opening asks for the code of the tab again. */
function onNotLoaded(error: Error) {
  cancel();
  tellNotLoaded(error);
}

const isOpen = computed({
  get: () => state.configDialogOpen.value,
  set: (val: boolean) => {
    state.configDialogOpen.value = val;
  },
});

const tabs = state.configTabs;
const activeTab = computed({
  get: () => state.configTab.value,
  set: (val: string) => {
    state.configTab.value = val as ConfigTab;
  },
});

// The summary under the tabs: "3 of 10 columns visible" (the count in a badge) and a hint.
const summary = computed(() => {
  if (!tabSummary.value) return undefined;
  const { text, hint, count, total } = tabSummary.value;
  return { text: textAround(t, text, "count", { count, total }), hint: t(hint) };
});

function filterCount(path: string): number {
  return state.filters.value[path]?.length ?? 0;
}

// Focus the active tab's orderable-list search input. The composable wraps
// this in `nextTick` + `requestAnimationFrame` so Reka's `<Presence>` has a
// frame to mount the new TabsContent before we query.
function focusActiveTabSearch() {
  const search = document.querySelector<HTMLElement>(
    ".as-config-dialog-content [role='tabpanel']:not([hidden]) .as-orderable-list-search",
  );
  search?.focus();
}

const { onDialogKeydown, focusActiveTabAfterMount } = useDialogTabKeyboard<ConfigTab>({
  activeTab,
  tabOrder: () => tabs.value,
  focusActiveTab: focusActiveTabSearch,
});

function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  // It has the focus until the list is there, whose code may still be loading.
  (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  focusActiveTabAfterMount();
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogPortal>
      <DialogOverlay class="as-config-dialog-overlay" />
      <DialogContent
        class="as-config-dialog-content"
        @open-auto-focus="onOpenAutoFocus"
        @keydown="onDialogKeydown"
      >
        <div class="as-config-dialog-header">
          <DialogTitle class="as-config-dialog-title">{{ t("UI_TABLE_SETTINGS") }}</DialogTitle>
          <!-- Reka requires a description on every DialogContent — without it
               it logs a warning and leaves `aria-describedby="undefined"` on
               the surface. The dialog has no visible sub-heading, so the copy
               is screen-reader-only. -->
          <DialogDescription class="as-sr-only">
            {{ t("UI_TABLE_SETTINGS_DESCRIPTION") }}
          </DialogDescription>
          <DialogClose class="as-config-dialog-close" :aria-label="t('UI_CLOSE')">
            <span class="i-as-close" aria-hidden="true" />
          </DialogClose>
        </div>
        <TabsRoot v-model="activeTab" class="as-config-dialog-tabs">
          <TabsList class="as-config-tabs-list">
            <TabsTrigger
              v-if="groupingModel && tabs.includes('groups')"
              value="groups"
              class="as-config-tab-trigger"
            >
              <span class="as-config-tab-icon i-as-grouping" aria-hidden="true" />
              {{ t("UI_TABLE_GROUPS") }}
              <span
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'groups' }"
              >
                {{ groupingModel.by.length }}
              </span>
            </TabsTrigger>
            <TabsTrigger
              v-if="tabs.includes('columns')"
              value="columns"
              class="as-config-tab-trigger"
            >
              <span class="as-config-tab-icon i-as-columns" aria-hidden="true" />
              {{ t("UI_TABLE_COLUMNS") }}
              <span
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'columns' }"
              >
                {{ columnsModel.length }}
              </span>
            </TabsTrigger>
            <TabsTrigger
              v-if="tabs.includes('filters')"
              value="filters"
              class="as-config-tab-trigger"
            >
              <span class="as-config-tab-icon i-as-filter" aria-hidden="true" />
              {{ t("UI_TABLE_FILTERS") }}
              <span
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'filters' }"
              >
                {{ filtersModel.length }}
              </span>
            </TabsTrigger>
            <TabsTrigger
              v-if="tabs.includes('sorters')"
              value="sorters"
              class="as-config-tab-trigger"
            >
              <span class="as-config-tab-icon i-as-sorters" aria-hidden="true" />
              {{ t("UI_TABLE_SORTERS") }}
              <span
                class="as-config-tab-count"
                :class="{ 'as-config-tab-count-active': activeTab === 'sorters' }"
              >
                {{ sortersModel.length }}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent v-if="groupingModel" value="groups" class="as-config-tab-content">
            <component
              :is="controls.groupingConfig"
              v-if="controls.groupingConfig"
              v-model="groupingModel"
            />
            <AsGroupingConfig v-else v-model="groupingModel" @failed="onNotLoaded" />
          </TabsContent>

          <TabsContent value="columns" class="as-config-tab-content">
            <component
              :is="FieldsSelector"
              :columns="state.allColumns.value"
              :aria-label="t('UI_TABLE_COLUMNS')"
              v-model="columnsModel"
            >
              <template #label="{ label, value }">
                <span class="as-config-field-label-wrap">
                  <span class="as-config-field-label-text">{{ label }}</span>
                  <!-- Client-owned (`:display-columns`) columns are rendered by
                       the app, not fetched — say so, so nobody hunts for a
                       missing field on the server. -->
                  <span
                    v-if="state.localColumnPaths.value.has(value)"
                    class="as-config-field-hint"
                    >{{ t("UI_TABLE_CLIENT_SORTER") }}</span
                  >
                </span>
              </template>
            </component>
          </TabsContent>

          <TabsContent value="filters" class="as-config-tab-content">
            <component
              :is="FieldsSelector"
              :columns="filterableColumns"
              :aria-label="t('UI_TABLE_FILTERS')"
              v-model="filtersModel"
            >
              <template #label="{ label, value }">
                <span class="as-config-field-label-wrap">
                  <span class="as-config-field-label-text">{{ label }}</span>
                  <span v-if="filterCount(value) > 0" class="as-config-field-count">
                    {{ filterCount(value) }}
                  </span>
                </span>
              </template>
            </component>
          </TabsContent>

          <TabsContent value="sorters" class="as-config-tab-content">
            <component
              :is="SortersConfig"
              :columns="state.sortableColumns.value"
              :force-sorters="state.forceSorters.value"
              :aria-label="t('UI_TABLE_SORTERS')"
              v-model="sortersModel"
            />
          </TabsContent>
        </TabsRoot>

        <div v-if="summary" class="as-config-tab-summary">
          <span class="as-config-tab-summary-count">
            {{ summary.text[0]
            }}<span v-if="summary.text[1]" class="as-config-tab-summary-count-num">{{
              summary.text[1]
            }}</span
            >{{ summary.text[2] }}
          </span>
          <span class="as-config-tab-summary-hint">
            {{ summary.hint }}
          </span>
        </div>

        <div class="as-config-dialog-footer">
          <button
            v-if="activeTab === 'sorters' && sortersModel.length > 0"
            type="button"
            class="as-filter-btn-ghost"
            @click="sortersModel = []"
          >
            {{ t("UI_CLEAR_ALL") }}
          </button>
          <div class="as-filter-dialog-footer-right">
            <button type="button" class="as-filter-btn" @click="cancel">
              {{ t("UI_CANCEL") }}
            </button>
            <button type="button" class="as-filter-btn-apply" @click="apply">
              {{ t("UI_APPLY") }}
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
