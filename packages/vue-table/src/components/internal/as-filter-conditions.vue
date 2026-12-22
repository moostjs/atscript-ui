<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { conditionLabel, type FilterCondition, type FilterConditionType } from "@atscript/ui-table";
import { useTableComponent } from "../../composables/use-table-component";
import type { TableFilterModel } from "../../composables/use-table-filter";
import { useAsTexts } from "@atscript/vue-form/locale";
import AsFilterInput from "../defaults/as-filter-input.vue";

const props = defineProps<{
  column: ColumnDef;
  /** The column's filter draft (`useTableFilter`): its typed conditions are edited here. */
  filter: TableFilterModel;
}>();

// Static skin-slot resolution — `controls.filterInput ?? AsFilterInput`.
const FilterInput = useTableComponent("filterInput", AsFilterInput);

const {
  conditions,
  availableConditions,
  filterType,
  shortcuts,
  addCondition,
  removeCondition,
  updateCondition,
  applyShortcut,
} = props.filter;
const { t } = useAsTexts();

// A key per condition: an input keeps its state (the time toggle) with its condition
// when one above it is removed.
let nextKey = 0;
let keys: number[] = [];
function keyOf(index: number): number {
  return (keys[index] ??= nextKey++);
}
function remove(index: number) {
  keys.splice(index, 1);
  removeCondition(index);
}
function applyQuick(shortcut: (typeof shortcuts.value)[number]) {
  keys = [];
  applyShortcut(shortcut);
}
</script>

<template>
  <div v-for="(cond, index) in conditions" :key="keyOf(index)" class="as-filter-condition-row">
    <select
      class="as-filter-condition-select"
      :value="cond.type"
      @change="
        updateCondition(index, {
          type: ($event.target as HTMLSelectElement).value as FilterConditionType,
          value: [],
        })
      "
    >
      <option v-for="ct in availableConditions" :key="ct" :value="ct">
        {{ conditionLabel(ct, filterType!, t) }}
      </option>
    </select>

    <component
      :is="FilterInput"
      :column="column"
      :condition="cond"
      :filter-type="filterType!"
      @update:condition="(c: Partial<FilterCondition>) => updateCondition(index, c)"
    />

    <button
      type="button"
      class="as-filter-condition-remove"
      :disabled="conditions.length <= 1"
      :style="conditions.length <= 1 ? 'visibility:hidden' : ''"
      :aria-label="t('UI_FILTER_REMOVE_CONDITION')"
      @click="remove(index)"
    >
      <span class="i-as-close" aria-hidden="true" />
    </button>
  </div>

  <button type="button" class="as-filter-add-condition" @click="addCondition">
    {{ t("UI_FILTER_ADD_CONDITION") }}
  </button>

  <div v-if="shortcuts.length > 0" class="as-filter-shortcuts">
    <span class="as-filter-shortcuts-label">{{ t("UI_FILTER_QUICK") }}</span>
    <button
      v-for="sc in shortcuts"
      :key="sc.id"
      type="button"
      class="as-filter-shortcut-btn"
      @click="applyQuick(sc)"
    >
      {{ sc.label }}
    </button>
  </div>
</template>
