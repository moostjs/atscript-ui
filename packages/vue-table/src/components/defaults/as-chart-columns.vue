<script setup lang="ts">
import { chartNames } from "@atscript/ui-core/table";
import { computed, shallowRef, useTemplateRef } from "vue";
import { useAsChartList } from "../../composables/use-as-chart-list";
import type { AsChartDrawingProps } from "../../types";

/** A chart of columns, side by side in the order of time, with an axis for the amounts. */
const props = defineProps<AsChartDrawingProps>();

const { chart, show } = props;
const { points, ticks, hasChoice } = chart;
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  // Also when an app draws a chart of the other type with it.
  chart: { ...chart, type: shallowRef("columns") },
  show,
});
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
      <div
        ref="list"
        class="as-chart-points"
        v-bind="listProps"
        :aria-labelledby="labelledby"
        :data-chosen="hasChoice ? '' : undefined"
      >
        <button
          v-for="point of points"
          :key="point.key"
          class="as-chart-point as-chart-column"
          v-bind="getOptionProps(point)"
          :data-rest="point.isRest ? '' : undefined"
        >
          <span
            v-if="point.size"
            class="as-chart-fill as-chart-column-fill"
            :data-negative="point.size < 0 ? '' : undefined"
            :style="{
              '--as-chart-start': `${point.start}%`,
              '--as-chart-share': `${point.share}%`,
            }"
          />
        </button>
      </div>
    </div>
    <div class="as-chart-names" aria-hidden="true" :data-long="below.isLong ? '' : undefined">
      <span
        v-for="name of below.names"
        :key="name.key"
        class="as-chart-name"
        :data-rank="name.rank"
        :data-edge="name.edge"
        :style="{ '--as-chart-at': `${name.at}%` }"
        >{{ name.text }}</span
      >
    </div>
  </div>
</template>
