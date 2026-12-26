<script setup lang="ts">
import { chartLine } from "@atscript/ui-table";
import { computed } from "vue";
import { trendPath } from "../internal/trend-path";
import type { AsChartDrawingProps } from "../../types";
import AsChartPlot from "../internal/as-chart-plot.vue";

/** A chart of a line through the periods, straight from one to the next, with an axis for the amounts. */
const props = defineProps<AsChartDrawingProps>();

const { points, trend, hasChoice } = props.chart;
const line = computed(() => chartLine(points.value));
const dots = computed(() => new Map(line.value.dots.map((dot) => [dot.key, dot])));
</script>

<template>
  <AsChartPlot :chart="chart" :labelledby="labelledby" :trend-id="trendId" :show="show">
    <template #behind>
      <svg
        class="as-chart-lines"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path v-if="trend" class="as-chart-trend-line" :d="trendPath(trend)" />
        <path
          v-if="line.path"
          class="as-chart-line"
          :d="line.path"
          :data-pale="hasChoice ? '' : undefined"
        />
      </svg>
    </template>
    <template #point="{ point }">
      <span
        v-if="dots.has(point.key)"
        class="as-chart-dot"
        :data-hidden="line.hasAllDots || dots.get(point.key)!.isSingle ? undefined : ''"
        :style="{ '--as-chart-y': `${dots.get(point.key)!.y}%` }"
      />
    </template>
  </AsChartPlot>
</template>
