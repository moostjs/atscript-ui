<script setup lang="ts">
import { computed, ref } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { conditionLabel, type FilterCondition, type FilterConditionType } from "@atscript/ui-table";
import { CONDITION_ROWS, createConditionKeys, MORE_ROWS } from "@atscript/ui-core/table";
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
  paste,
  pasteNote,
} = props.filter;
const { t } = useAsTexts();

const { keyOf, remove, applyShortcut } = createConditionKeys(props.filter);

const rowLimit = ref(CONDITION_ROWS);
const shown = computed(() => conditions.value.slice(0, rowLimit.value));
const hiddenCount = computed(() => conditions.value.length - shown.value.length);

function add() {
  // The new one is the last.
  rowLimit.value = Math.max(rowLimit.value, conditions.value.length + 1);
  addCondition();
}

function onPaste(index: number, event: ClipboardEvent) {
  if (paste(index, event.clipboardData?.getData("text") ?? "")) event.preventDefault();
}
</script>

<template>
  <p v-if="hint" class="as-filter-hint">{{ hint }}</p>
  <template v-if="availableConditions.length > 0">
    <div
      v-for="(cond, index) in shown"
      :key="keyOf(index)"
      class="as-filter-condition-row"
      @paste.capture="onPaste(index, $event)"
    >
      <span class="as-select-wrap">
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
        <span class="as-select-caret i-as-chevron-down" aria-hidden="true" />
      </span>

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

    <button
      v-if="hiddenCount > 0"
      type="button"
      class="as-filter-add-condition"
      @click="rowLimit += MORE_ROWS"
    >
      {{ t("UI_FILTER_SHOW_MORE", { count: Math.min(hiddenCount, MORE_ROWS) }) }}
    </button>
    <div>
      <button type="button" class="as-filter-add-condition" @click="add">
        {{ t("UI_FILTER_ADD_CONDITION") }}
      </button>
      <p role="status" class="as-filter-note">{{ pasteNote }}</p>
    </div>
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
