<script setup lang="ts">
import type { TotalRow } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import AsChoiceItems from "./as-choice-items.vue";
import AsGroupingMenu from "./as-grouping-menu.vue";
import AsStepperWord from "./as-stepper-word.vue";

/** `< Sum >`: the function of a total. An arrow or a swipe steps, a press on the word lists all. */
defineProps<{ row: TotalRow; totals: AsGroupingLists["totals"] }>();
const { t } = useAsTexts();
</script>

<template>
  <span class="as-stepper" v-bind="totals.getStepperProps(row)">
    <button
      v-if="row.previous"
      type="button"
      class="as-stepper-arrow"
      tabindex="-1"
      :aria-label="`${row.label}, ${t('UI_GROUP_FN_PREVIOUS')}: ${row.previous.label}`"
      @click="totals.step(row.id, -1)"
    >
      <span class="as-stepper-arrow-icon i-as-chevron-left" aria-hidden="true" />
    </button>
    <!-- Without another function it keeps the words below each other. -->
    <span v-else class="as-stepper-arrow" />
    <AsGroupingMenu v-if="row.next" :label="row.text">
      <template #button><AsStepperWord :row="row" :totals="totals" /></template>
      <AsChoiceItems
        :choices="row.fns"
        :chosen="row.total.fn"
        @select="totals.setFn(row.id, $event)"
      />
    </AsGroupingMenu>
    <AsStepperWord v-else :row="row" :totals="totals" />
    <button
      v-if="row.next"
      type="button"
      class="as-stepper-arrow"
      tabindex="-1"
      :aria-label="`${row.label}, ${t('UI_GROUP_FN_NEXT')}: ${row.next.label}`"
      @click="totals.step(row.id, 1)"
    >
      <span class="as-stepper-arrow-icon i-as-chevron-right" aria-hidden="true" />
    </button>
    <span v-else class="as-stepper-arrow" />
  </span>
</template>
