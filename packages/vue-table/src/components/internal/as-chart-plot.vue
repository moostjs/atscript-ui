<script setup lang="ts">
import { chartNames, type ChartPoint } from "@atscript/ui-core/table";
import { computed, shallowRef, useTemplateRef } from "vue";
import { useAsChartList } from "../../composables/use-as-chart-list";
import { useAsFullNames } from "../../composables/use-as-full-names";
import type { AsChartDrawingProps } from "../../types";

/** What columns and a line have in common: the axis, a button per point side by side, names below. */
const props = defineProps<Omit<AsChartDrawingProps, "type" | "shown">>();

defineSlots<{
  /** In the button of a point. */
  point: (props: { point: ChartPoint }) => unknown;
  /** Below and above of the points. */
  behind?: () => unknown;
  before?: () => unknown;
}>();

const { chart, show } = props;
const { points, ticks, hasChoice } = chart;
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  // Also when an app draws a chart of another type with it.
  chart: { ...chart, type: shallowRef("columns") },
  show,
});
useAsFullNames();
const below = computed(() => chartNames(points.value));
</script>

<template>
  <div class="as-chart-columns">
    <div class="as-chart-ticks" aria-hidden="true">
      <span
        v-for="tick of ticks"
        :key="tick.value"
        class="as-chart-tick-text"
        :style="{ '--as-chart-place': `${tick.place}%` }"
        >{{ tick.text }}</span
      >
    </div>
    <div class="as-chart-plot">
      <span
        v-for="tick of ticks"
        :key="tick.value"
        class="as-chart-tick-line"
        aria-hidden="true"
        :data-zero="tick.value === 0 ? '' : undefined"
        :style="{ '--as-chart-place': `${tick.place}%` }"
      />
      <slot name="behind" />
      <div
        ref="list"
        class="as-chart-points"
        v-bind="listProps"
        :aria-labelledby="labelledby"
        :aria-describedby="trendId"
        :data-chosen="hasChoice ? '' : undefined"
      >
        <button
          v-for="point of points"
          :key="point.key"
          class="as-chart-point as-chart-column"
          v-bind="getOptionProps(point)"
          :data-rest="point.isRest ? '' : undefined"
        >
          <slot name="point" :point="point" />
        </button>
      </div>
      <slot name="before" />
    </div>
    <div class="as-chart-names" aria-hidden="true" :data-long="below.isLong ? '' : undefined">
      <span
        v-for="name of below.names"
        :key="name.key"
        class="as-chart-name"
        data-as-name
        :data-rank="name.rank"
        :data-edge="name.edge"
        :style="{ '--as-chart-at': `${name.at}%` }"
        >{{ name.text }}</span
      >
    </div>
  </div>
</template>
