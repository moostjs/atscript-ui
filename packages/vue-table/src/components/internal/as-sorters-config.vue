<script setup lang="ts">
import type { ColumnDef, SortControl } from "@atscript/ui";
import { createSorterList } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import AsOrderableList from "./as-orderable-list.vue";

const props = defineProps<{
  columns: ColumnDef[];
  forceSorters?: SortControl[];
}>();

const externalModel = defineModel<SortControl[]>({ default: () => [] });
const { t } = useAsTexts();

const { selected, setSelected, forced, isForced, directionOf, setDirection, priorityOf } =
  createSorterList({ model: externalModel, forceSorters: () => props.forceSorters });

const getLabel = (col: ColumnDef) => col.label;
const getValue = (col: ColumnDef) => col.path;
</script>

<template>
  <AsOrderableList
    :items="columns"
    :model-value="selected"
    :disabled="forced"
    :get-label="getLabel"
    :get-value="getValue"
    @update:model-value="setSelected"
  >
    <template #label="{ label, value }">
      <div class="as-sorter-label">
        <span
          v-if="priorityOf(value) !== null"
          class="as-sorter-index"
          :title="t('UI_TABLE_SORT_PRIORITY', { n: priorityOf(value) })"
        >
          {{ priorityOf(value) }}
        </span>
        <span class="as-orderable-list-item-label" :title="label">{{ label }}</span>
        <span
          v-if="selected.includes(value)"
          class="as-sorter-segment"
          :class="{ 'as-sorter-direction-disabled': isForced(value) }"
          role="group"
          :aria-label="t('UI_TABLE_SORT_DIRECTION')"
        >
          <button
            type="button"
            class="as-sorter-segment-btn"
            :class="{
              'as-sorter-segment-btn-active': directionOf(value) === 'asc',
            }"
            :disabled="isForced(value)"
            :title="t('UI_TABLE_ASCENDING')"
            @click.stop="setDirection(value, 'asc')"
          >
            {{ t("UI_TABLE_ASC") }}
          </button>
          <button
            type="button"
            class="as-sorter-segment-btn"
            :class="{
              'as-sorter-segment-btn-active': directionOf(value) === 'desc',
            }"
            :disabled="isForced(value)"
            :title="t('UI_TABLE_DESCENDING')"
            @click.stop="setDirection(value, 'desc')"
          >
            {{ t("UI_TABLE_DESC") }}
          </button>
        </span>
      </div>
    </template>
    <template #item-extra="{ value }">
      <span v-if="isForced(value)" class="as-sorter-lock">
        <span aria-hidden="true">&#x1F512;</span>
        {{ t("UI_TABLE_LOCKED") }}
      </span>
    </template>
  </AsOrderableList>
</template>
