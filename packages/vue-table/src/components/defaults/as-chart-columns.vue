<script setup lang="ts">
import { trendPath } from "../internal/trend-path";
import type { AsChartDrawingProps } from "../../types";
import AsChartPlot from "../internal/as-chart-plot.vue";

/** A chart of columns, side by side in the order of time, with an axis for the amounts. */
const props = defineProps<AsChartDrawingProps>();

const { trend } = props.chart;
</script>

<template>
  <AsChartPlot :chart="chart" :labelledby="labelledby" :trend-id="trendId" :show="show">
    <template #point="{ point }">
      <span
        v-if="point.size"
        class="as-chart-fill as-chart-column-fill"
        :data-negative="point.size < 0 ? '' : undefined"
        :style="{ '--as-chart-start': `${point.start}%`, '--as-chart-share': `${point.share}%` }"
      />
    </template>
    <template v-if="trend" #before>
      <svg
        class="as-chart-lines"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path class="as-chart-trend-edge" :d="trendPath(trend)" />
        <path class="as-chart-trend-line" :d="trendPath(trend)" />
      </svg>
    </template>
  </AsChartPlot>
</template>
