<script setup lang="ts">
import { shallowRef, useTemplateRef } from "vue";
import { useAsChartList } from "../../composables/use-as-chart-list";
import { useAsFullNames } from "../../composables/use-as-full-names";
import type { AsChartDrawingProps } from "../../types";

/** A chart of horizontal bars, each with its name and amount beside it. */
const props = defineProps<AsChartDrawingProps>();

const { chart, show } = props;
const { points, zero, hasChoice } = chart;
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  // Also when an app draws a chart of the other type with it.
  chart: { ...chart, type: shallowRef("bars") },
  show,
});
useAsFullNames();
</script>

<template>
  <div
    ref="list"
    class="as-chart-bars"
    v-bind="listProps"
    :aria-labelledby="labelledby"
    :data-chosen="hasChoice ? '' : undefined"
    :style="{ '--as-chart-zero': `${zero}%` }"
  >
    <button
      v-for="point of points"
      :key="point.key"
      class="as-chart-point as-chart-bar"
      v-bind="getOptionProps(point)"
      :data-rest="point.isRest ? '' : undefined"
    >
      <span
        class="as-chart-bar-name"
        :class="{ 'as-chart-bar-name-empty': point.isEmptyGroup }"
        data-as-name
        >{{ point.text }}</span
      >
      <span class="as-chart-bar-track">
        <span
          v-if="point.size"
          class="as-chart-fill as-chart-bar-fill"
          :data-negative="point.size < 0 ? '' : undefined"
          :style="{ '--as-chart-start': `${point.start}%`, '--as-chart-share': `${point.share}%` }"
        />
      </span>
      <span class="as-chart-bar-amount">{{ point.label }}</span>
    </button>
  </div>
</template>
