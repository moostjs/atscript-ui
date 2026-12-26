<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import type { PeriodUnit } from "@atscript/ui";
import { createGroupingLists, type LevelItem, type TotalItem } from "@atscript/ui-core/table";
import type { TableGrouping } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import AsOrderableList from "./as-orderable-list.vue";

/** The tab "Groups" of the settings: the levels or the totals of a copy of the grouping. */
const model = defineModel<TableGrouping | null>({ default: null });
const part = defineModel<"by" | "totals">("part", { default: "by" });

const { t } = useAsTexts();
const lists = createGroupingLists(useTableContext().state, model);
const { levels, selectedLevels, totals, selectedTotals } = lists;

const box = useTemplateRef("box");
// Loaded after the dialog was opened, or its tab chosen: that has the focus until there is
// something to give it to.
onMounted(() => {
  const el = box.value!;
  if (document.activeElement !== el.closest("[role=dialog]")) return;
  el.querySelector<HTMLElement>(".as-orderable-list-search")?.focus();
});

const PARTS = [
  { value: "by", text: "UI_GROUP_BY" },
  { value: "totals", text: "UI_GROUP_TOTALS" },
] as const;

const valueOf = (item: LevelItem | TotalItem) => item.value;
const levelLabel = (item: LevelItem) => item.label;
const totalLabel = (item: TotalItem) => `${item.label} ${item.fnName}`.trim();
const onPeriod = (value: string, event: Event) =>
  lists.setPeriod(value, (event.target as HTMLSelectElement).value as PeriodUnit);
</script>

<template>
  <div ref="box" class="as-grouping-config">
    <div class="as-grouping-config-switch" role="group" :aria-label="t('UI_TABLE_GROUPS')">
      <button
        v-for="{ value, text } of PARTS"
        :key="value"
        type="button"
        class="as-grouping-config-switch-btn"
        :aria-pressed="part === value"
        @click="part = value"
      >
        {{ t(text) }}
        <span
          class="as-config-tab-count"
          :class="{ 'as-config-tab-count-active': part === value }"
          >{{ model?.[value].length ?? 0 }}</span
        >
      </button>
    </div>
    <AsOrderableList
      v-if="part === 'by'"
      v-model="selectedLevels"
      :items="levels"
      :get-label="levelLabel"
      :get-value="valueOf"
      :aria-label="t('UI_GROUP_BY')"
    >
      <template #label="{ label, value }">
        <div class="as-sorter-label">
          <span
            v-if="lists.levelOf(value) !== null"
            class="as-sorter-index"
            :title="t('UI_GROUP_LEVEL', { n: lists.levelOf(value) })"
            >{{ lists.levelOf(value) }}</span
          >
          <span class="as-orderable-list-item-label" :title="label">{{ label }}</span>
          <select
            v-if="lists.periodsOf(value).length > 0"
            class="as-grouping-config-period"
            :aria-label="`${t('UI_GROUP_PERIOD')}: ${label}`"
            :value="lists.periodOf(value)"
            @change="onPeriod(value, $event)"
            @click.stop
            @pointerdown.stop
            @keydown.stop
          >
            <option v-for="unit of lists.periodsOf(value)" :key="unit.value" :value="unit.value">
              {{ unit.label }}
            </option>
          </select>
        </div>
      </template>
    </AsOrderableList>
    <AsOrderableList
      v-else
      v-model="selectedTotals"
      :items="totals"
      :get-label="totalLabel"
      :get-value="valueOf"
      keep-order
      :aria-label="t('UI_GROUP_TOTALS')"
    >
      <template #label="{ item }">
        <div class="as-sorter-label">
          <span class="as-orderable-list-item-label" :title="totalLabel(item)">{{
            item.label
          }}</span>
          <span v-if="item.fnName" class="as-grouping-config-fn">{{ item.fnName }}</span>
        </div>
      </template>
    </AsOrderableList>
  </div>
</template>
