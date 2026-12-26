<script setup lang="ts">
import type { ChartPoint } from "@atscript/ui-core/table";
import { chartSlices } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, shallowRef, useTemplateRef } from "vue";
import { useAsChartList } from "../../composables/use-as-chart-list";
import { useAsFullNames } from "../../composables/use-as-full-names";
import type { AsChartDrawingProps } from "../../types";

/**
 * The parts of a whole, as a pie or, with `type="donut"`, as a ring with the amount in its hole. The
 * legend beside it is the list box: a row per point, with its name, percent and amount.
 */
const props = defineProps<AsChartDrawingProps>();

/** Of the radius. */
const HOLE = 0.64;
/** The radius is 50. A real gap: nobody tells us the colour behind it. */
const GAP = 1.2;
/** The theme has so many. */
const COLORS = 8;

const { chart, show } = props;
const { points, whole, hasChoice } = chart;
const legend = useAsChartList({
  list: useTemplateRef("list"),
  // Also when an app draws a chart of another type with it.
  chart: { ...chart, type: shallowRef("pie") },
  show,
});
const { listProps, getOptionProps, onSliceClick, onSlicePointermove, onSlicePointerleave } = legend;
useAsFullNames();
const { t } = useAsTexts();

const slices = computed(() => {
  const byKey = new Map(points.value.map((point) => [point.key, point]));
  const all = chartSlices(points.value, props.type === "donut" ? HOLE : 0, GAP);
  return all.map(({ key, path }) => ({ key, path, point: byKey.get(key)! }));
});
const named = computed(() => points.value.filter((point) => !point.isRest));
/** The same on a slice and in its row. */
const colorOf = (point: ChartPoint) => ({
  "data-rest": point.isRest ? "" : undefined,
  "data-slot": point.isRest ? undefined : Math.min(COLORS, named.value.indexOf(point) + 1),
  "data-only": slices.value.length === 1 && !point.isRest ? "" : undefined,
});
const isShown = (point: ChartPoint) => point.key === props.shown?.key;
const hole = computed(() => {
  const { shown } = props;
  if (shown) return { name: shown.text, amount: shown.label };
  return { name: t("UI_GROUP_TOTAL"), amount: whole.value?.label ?? "" };
});
</script>

<template>
  <div
    class="as-chart-pie"
    :data-chosen="hasChoice ? '' : undefined"
    :data-many="named.length > 5 ? '' : undefined"
  >
    <div class="as-chart-ring">
      <svg
        class="as-chart-slices"
        viewBox="0 0 100 100"
        aria-hidden="true"
        @click="onSliceClick"
        @pointermove="onSlicePointermove"
        @pointerleave="onSlicePointerleave"
      >
        <path
          v-for="{ key, path, point } of slices"
          :key="key"
          class="as-chart-slice as-chart-color"
          v-bind="colorOf(point)"
          :data-key="key"
          :data-on="point.isChosen || isShown(point) ? '' : undefined"
          :data-fixed="point.canChoose ? undefined : ''"
          :d="path"
        />
      </svg>
      <div
        v-if="type === 'donut'"
        class="as-chart-hole"
        aria-hidden="true"
        :style="{ '--as-chart-chars': hole.amount.length }"
      >
        <span class="as-chart-hole-name">{{ hole.name }}</span>
        <span class="as-chart-hole-amount">{{ hole.amount }}</span>
      </div>
    </div>
    <div
      ref="list"
      class="as-chart-legend"
      v-bind="listProps"
      :aria-labelledby="labelledby"
      :data-chosen="hasChoice ? '' : undefined"
    >
      <button
        v-for="point of points"
        :key="point.key"
        class="as-chart-point as-chart-legend-row"
        v-bind="getOptionProps(point)"
        :data-rest="point.isRest ? '' : undefined"
        :data-on="isShown(point) && !point.isChosen ? '' : undefined"
      >
        <span class="as-chart-swatch as-chart-color" v-bind="colorOf(point)" />
        <span
          class="as-chart-legend-name"
          :class="{ 'as-chart-bar-name-empty': point.isEmptyGroup }"
          data-as-name
          >{{ point.text }}</span
        >
        <span class="as-chart-legend-part">{{ point.partText }}</span>
        <span class="as-chart-legend-amount">{{ point.label }}</span>
      </button>
    </div>
  </div>
</template>
