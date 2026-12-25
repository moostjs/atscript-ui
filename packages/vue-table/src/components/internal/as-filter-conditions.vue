<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { conditionLabel, type FilterCondition, type FilterConditionType } from "@atscript/ui-table";
import { createConditionKeys } from "@atscript/ui-core/table";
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
  column: typedColumn,
  conditions,
  availableConditions,
  filterType,
  hint,
  shortcuts,
  addCondition,
  updateCondition,
} = props.filter;
const { t } = useAsTexts();

const { keyOf, remove, applyShortcut } = createConditionKeys(props.filter);
</script>

<template>
  <p v-if="hint" class="as-filter-hint">{{ hint }}</p>
  <template v-if="availableConditions.length > 0">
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
        :column="typedColumn ?? column"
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
  </template>

  <div v-if="shortcuts.length > 0" class="as-filter-shortcuts">
    <span class="as-filter-shortcuts-label">{{ t("UI_FILTER_QUICK") }}</span>
    <button
      v-for="sc in shortcuts"
      :key="sc.id"
      type="button"
      class="as-filter-shortcut-btn"
      @click="applyShortcut(sc)"
    >
      {{ sc.label }}
    </button>
  </div>
</template>
