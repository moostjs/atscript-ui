<script setup lang="ts">
import type { TotalNumber } from "@atscript/ui-core/table";
import type { GroupingTotal } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTemplateRef } from "vue";
import { useKeptFocus } from "../composables/use-kept-focus";
import { useTableTotals } from "../composables/use-table-totals";
import AsTotalLabel from "./internal/as-total-label.vue";

/**
 * Totals over all rows of the table around it, as large numbers with their label: those of its
 * `grouping`, or the `totals` given here. An amount has a line per currency.
 */
const props = defineProps<{
  /** Default: the totals of the table's `grouping`. */
  totals?: readonly GroupingTotal[];
}>();

defineSlots<{
  /** Replaces the content of one number: its label and its lines. */
  default?: (
    props: Pick<
      TotalNumber,
      "total" | "column" | "label" | "fn" | "lines" | "lineCount" | "roomLines" | "loading"
    >,
  ) => unknown;
}>();

const { numbers, loading, outdated, error, refresh } = useTableTotals(() => ({
  totals: props.totals,
}));
const { t } = useAsTexts();
useKeptFocus(useTemplateRef<HTMLElement>("root"));
</script>

<template>
  <div v-if="error" ref="root" class="as-numbers-error as-card" role="alert">
    <span class="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
    <span class="as-analytical-table-note-text" :title="error.message">{{
      t("UI_GROUP_TOTALS_FAILED")
    }}</span>
    <button type="button" class="as-analytical-table-note-btn" @click="refresh">
      {{ t("UI_GROUP_TRY_AGAIN") }}
    </button>
  </div>
  <dl
    v-else-if="loading || numbers.length > 0"
    ref="root"
    class="as-numbers as-card"
    :class="{ 'as-numbers-busy': outdated }"
    :aria-busy="loading || undefined"
  >
    <div v-for="number of numbers" :key="number.key" class="as-numbers-item">
      <slot
        :total="number.total"
        :column="number.column"
        :label="number.label"
        :fn="number.fn"
        :lines="number.lines"
        :line-count="number.lineCount"
        :room-lines="number.roomLines"
        :loading="number.loading"
      >
        <dt class="as-numbers-label"><AsTotalLabel :total="number" /></dt>
        <dd
          class="as-numbers-value"
          :data-room="number.roomLines.join('\n')"
          :style="{ '--as-numbers-lines': number.lineCount }"
        >
          <span
            v-if="number.loading"
            class="as-numbers-line as-numbers-line-loading"
            aria-hidden="true"
          />
          <span v-for="line of number.lines" :key="line.key" class="as-numbers-line">{{
            line.text
          }}</span>
        </dd>
      </slot>
    </div>
  </dl>
</template>
