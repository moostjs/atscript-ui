<script setup lang="ts">
import { computed, useId } from "vue";
import type { TableGrouping } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsFullNames } from "../../composables/use-as-full-names";
import { useAsGroupingConfig } from "../../composables/use-as-grouping";
import AsChosenList from "./as-chosen-list.vue";

/** The tab "Groups and totals" of the settings: both lists over a copy of the grouping. */
const model = defineModel<TableGrouping | null>({ default: null });

const { t } = useAsTexts();
const lists = useAsGroupingConfig(model);
const { levels, sort, message } = lists;
const isUp = computed(() => sort.direction.value === "asc");
const directionText = computed(() => t(isUp.value ? "UI_TABLE_ASCENDING" : "UI_TABLE_DESCENDING"));
const id = useId();
useAsFullNames();
</script>

<template>
  <div class="as-grouping-config">
    <section class="as-grouping-config-half" :aria-labelledby="`${id}-levels`">
      <h3 :id="`${id}-levels`" class="as-grouping-config-title">{{ t("UI_GROUP_BY") }}</h3>
      <AsChosenList :lists="lists" of="levels" />
      <div v-if="levels.rows.value.length > 0" class="as-grouping-config-sort">
        <label class="as-grouping-config-sort-label" :for="`${id}-sort`">{{
          t("UI_GROUP_SORT_GROUPS_BY")
        }}</label>
        <span class="as-grouping-config-sort-choice">
          <span class="as-select-wrap">
            <select
              :id="`${id}-sort`"
              class="as-grouping-config-sort-select"
              :value="sort.by.value"
              @change="sort.set(($event.target as HTMLSelectElement).value)"
            >
              <option
                v-for="{ value, label, reason } of sort.choices.value"
                :key="value"
                :value="value"
                :disabled="!!reason"
                :title="reason"
              >
                {{ label }}
              </option>
            </select>
            <span class="as-select-caret i-as-chevron-down" aria-hidden="true" />
          </span>
          <button
            type="button"
            class="as-chosen-list-btn"
            :aria-label="directionText"
            :title="directionText"
            @click="sort.set(sort.by.value, isUp ? 'desc' : 'asc')"
          >
            <span :class="isUp ? 'i-as-arrow-up' : 'i-as-arrow-down'" aria-hidden="true" />
          </button>
        </span>
      </div>
    </section>
    <section class="as-grouping-config-half" :aria-labelledby="`${id}-totals`">
      <h3 :id="`${id}-totals`" class="as-grouping-config-title">{{ t("UI_GROUP_TOTALS") }}</h3>
      <AsChosenList :lists="lists" of="totals" />
    </section>
    <div class="as-sr-only" role="status">{{ message }}</div>
  </div>
</template>
