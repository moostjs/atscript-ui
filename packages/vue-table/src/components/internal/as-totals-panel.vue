<script setup lang="ts">
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import AsChosenList from "./as-chosen-list.vue";
import AsGroupingPanel from "./as-grouping-panel.vue";

/** The button "Totals" of the bar, and its panel. */
defineProps<{ lists: AsGroupingLists }>();
const { t } = useAsTexts();
</script>

<template>
  <AsGroupingPanel :label="t('UI_GROUP_TOTALS')" :list="lists.totals">
    <template #button>
      <button type="button" class="as-grouping-btn">
        <template v-if="lists.totals.rows.value.length > 0">
          <span class="as-grouping-btn-label">{{ t("UI_GROUP_TOTALS") }}</span>
          <span class="as-config-tab-count">{{ lists.totals.rows.value.length }}</span>
          <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
        </template>
        <template v-else>
          <span class="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
          <span class="as-grouping-btn-label">{{ t("UI_GROUP_ADD_TOTALS") }}</span>
        </template>
      </button>
    </template>
    <AsChosenList :lists="lists" of="totals" />
  </AsGroupingPanel>
</template>
