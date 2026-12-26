<script setup lang="ts">
import type { ChartPoint, ChartRef, ChartType } from "@atscript/ui-core/table";
import type { GroupingField, GroupingTotal } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, useId, useTemplateRef } from "vue";
import { useAsChartShown } from "../composables/use-as-chart-shown";
import { useKeptFocus } from "../composables/use-kept-focus";
import { useTableChart } from "../composables/use-table-chart";
import { useTableContext } from "../composables/use-table-state";
import type { AsChartDrawingProps } from "../types";
import AsChartBars from "./defaults/as-chart-bars.vue";
import AsChartColumns from "./defaults/as-chart-columns.vue";

/**
 * One total by one field, over the rows of the table around it (`<AsTableRoot>` with a `grouping`):
 * columns for periods, bars for values. A click filters the table by a point, a second one takes
 * that back. The drawing can be another one: the default slot, or for all charts `controls.chart`.
 */
const props = defineProps<{
  /** The field with a point per value; `{ field, period }` for a timestamp. */
  by: string | GroupingField;
  /** Default: the first total of the table's `grouping`. */
  total?: string | GroupingTotal;
  /** Default: columns for a period, else bars. */
  type?: ChartType;
  /** How many values before "Others": 10 by default. */
  limit?: number;
  /** In place of the title. */
  label?: string;
}>();

defineSlots<{
  /** Replaces the drawing. Title, currencies, loading, errors and "no data" stay. */
  default?: (props: AsChartDrawingProps) => unknown;
  /** Replaces the content of the head. The title in it needs `id`: it names the chart. */
  head?: (props: {
    title: string;
    /** The point under the pointer or with the focus, else the chosen one. */
    shown: ChartPoint | null;
    /** The currencies or units there are. */
    refs: ChartRef[];
    ref: string | undefined;
    setRef: (value: string) => void;
    id: string;
  }) => unknown;
  /** No rows match. */
  empty?: () => unknown;
}>();

const { controls } = useTableContext();
const chart = useTableChart(() => props);
const { points, title, refs, ref: currentRef, refLabel } = chart;
const { loading, outdated, error, isEmpty, hasNothing } = chart;
const { shown, show } = useAsChartShown(points);
const { t } = useAsTexts();
const id = useId();
useKeptFocus(useTemplateRef<HTMLElement>("root"));

const drawing = computed<AsChartDrawingProps>(() => ({
  chart,
  type: chart.type.value,
  labelledby: id,
  shown: shown.value,
  show,
}));
</script>

<template>
  <figure
    v-if="!hasNothing"
    ref="root"
    class="as-chart"
    :aria-labelledby="id"
    :aria-busy="(loading && !outdated) || undefined"
  >
    <figcaption class="as-chart-head">
      <slot name="head" v-bind="{ id, title, shown, refs, ref: currentRef, setRef: chart.setRef }">
        <span :id="id" class="as-chart-title">{{ title }}</span>
        <span class="as-chart-value" aria-hidden="true">
          <template v-if="shown">
            <span class="as-chart-value-name">{{ shown.text }}:</span>
            <span class="as-chart-value-amount">{{ shown.label }}</span>
          </template>
        </span>
        <span v-if="refs.length > 1" class="as-chart-refs" role="group" :aria-label="refLabel">
          <button
            v-for="{ value, text } of refs"
            :key="value"
            type="button"
            class="as-chart-ref"
            :aria-pressed="value === currentRef"
            @click="chart.setRef(value)"
          >
            {{ text }}
          </button>
        </span>
      </slot>
    </figcaption>
    <div class="as-chart-body" :class="{ 'as-chart-busy': outdated }">
      <div v-if="error" class="as-chart-note" role="alert">
        <span class="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
        <span class="as-analytical-table-note-text" :title="error.message">{{
          t("UI_CHART_FAILED")
        }}</span>
        <button type="button" class="as-analytical-table-note-btn" @click="chart.refresh">
          {{ t("UI_GROUP_TRY_AGAIN") }}
        </button>
      </div>
      <slot v-else-if="points.length > 0" v-bind="drawing">
        <component :is="controls.chart" v-if="controls.chart" v-bind="drawing" />
        <!-- Ours do not use `shown`, and are not rendered again for each point. -->
        <component
          :is="drawing.type === 'columns' ? AsChartColumns : AsChartBars"
          v-else
          v-bind="drawing"
          :shown="null"
        />
      </slot>
      <div v-else-if="loading" class="as-chart-loading" aria-hidden="true" />
      <slot v-else-if="isEmpty" name="empty">
        <div class="as-chart-note">{{ t("UI_TABLE_NO_MATCHING") }}</div>
      </slot>
    </div>
  </figure>
</template>
