<script setup lang="ts">
import type { TotalRow } from "@atscript/ui-core/table";
import type { AsGroupingLists } from "../../composables/use-as-grouping";

/** The function in `<AsStepper>`, between the two a swipe brings. */
defineProps<{ row: TotalRow; totals: AsGroupingLists["totals"] }>();
</script>

<template>
  <button
    type="button"
    class="as-stepper-word"
    :disabled="!row.next"
    v-bind="totals.getWordProps(row)"
  >
    <!-- All words unseen on one another: every control is as wide as the longest. -->
    <span class="as-stepper-size" aria-hidden="true"
      ><span v-for="word of totals.words.value" :key="word">{{ word }}</span></span
    >
    <span class="as-stepper-track" data-as-track aria-hidden="true">
      <span class="as-stepper-face">{{ row.previous?.word }}</span>
      <span class="as-stepper-face">{{ row.word }}</span>
      <span class="as-stepper-face">{{ row.next?.word }}</span>
    </span>
  </button>
</template>
