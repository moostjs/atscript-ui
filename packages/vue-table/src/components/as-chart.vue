<script setup lang="ts">
import type { ChartPoint, ChartRef, ChartTrend, ChartType } from "@atscript/ui-core/table";
import type { GroupingField, GroupingTotal } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, useId, useTemplateRef, type Component } from "vue";
import { useAsChartShown } from "../composables/use-as-chart-shown";
import { useKeptFocus } from "../composables/use-kept-focus";
import { useTableChart } from "../composables/use-table-chart";
import { useTableContext } from "../composables/use-table-state";
import type { AsChartDrawingProps } from "../types";
import AsChartBars from "./defaults/as-chart-bars.vue";
import AsChartColumns from "./defaults/as-chart-columns.vue";
import AsChartLine from "./defaults/as-chart-line.vue";
import AsChartPie from "./defaults/as-chart-pie.vue";
import AsSearchNote from "./internal/as-search-note.vue";

/**
 * One total by one field, over the rows of the table around it (`<AsTableRoot>` with a `grouping`):
 * columns or a line for periods, bars, a donut or a pie for values. A click filters the table by a
 * point, a second one takes that back. The drawing can be another one: the default slot, or for all charts `controls.chart`.
 */
const props = defineProps<{
  /**
   * The field with a point per value; `{ field, period }` for a timestamp, and for a text or a whole
   * number that is a period, such as the month `2026-11`.
   */
  by: string | GroupingField;
  /** Default: the first total of the table's `grouping`. */
  total?: string | GroupingTotal;
  /**
   * Default: columns for a period, else bars. What cannot be drawn truly is drawn as one of these: a
   * line needs periods, a donut and a pie values with a sum or a number of rows, none below zero.
   */
  type?: ChartType;
  /** With columns or a line: the straight line nearest to them, and its change per period in words. */
  trend?: boolean;
  /**
   * The order of values: `"total"`, the largest first (the default), or `"group"`, by the values
   * themselves. Periods are always in the order of time.
   */
  sort?: "total" | "group";
  /**
   * How many values before "Others": 10 by default, in a donut and a pie 5, and there 8 at most. With
   * `sort="group"`, and by the period of a text, so many of the last ones.
   */
  limit?: number;
  /** In place of the title. */
  label?: string;
}>();

const slots = defineSlots<{
  /** Replaces the drawing. Title, currencies, loading, errors and "no data" stay. */
  default?: (props: AsChartDrawingProps) => unknown;
  /** Controls of your own in the head, beside the title and the currencies. */
  tools?: () => unknown;
  /** Replaces the content of the head. The title in it needs `id`: it names the chart. */
  head?: (props: {
    title: string;
    /** "only the last 12", when there are more: beside the title. */
    moreText: string | undefined;
    /** The point under the pointer or with the focus, else the chosen one. */
    shown: ChartPoint | null;
    /** The currencies or units there are. */
    refs: ChartRef[];
    ref: string | undefined;
    setRef: (value: string) => void;
    id: string;
    /** Its `label` needs `trendId`: it describes the chart. */
    trend: ChartTrend | undefined;
    trendId: string | undefined;
  }) => unknown;
  /** No rows match. */
  empty?: () => unknown;
}>();

const { controls, state } = useTableContext();
const chart = useTableChart(() => props);
const { type, points, pointCount, title, moreText, trend, refs, ref: currentRef, refLabel } = chart;
const { loading, outdated, error, isEmpty, hasNothing, searchNote } = chart;
const { shown, show } = useAsChartShown(points);
const { t } = useAsTexts();
const id = useId();
useKeptFocus(useTemplateRef<HTMLElement>("root"));

const DRAWINGS: Record<ChartType, Component> = {
  bars: AsChartBars,
  columns: AsChartColumns,
  line: AsChartLine,
  donut: AsChartPie,
  pie: AsChartPie,
};
/** The point under the pointer: the others are not rendered again for each one. */
const usesShown = computed(() => DRAWINGS[type.value] === AsChartPie);
/** Before the table knows its fields the one asked for: the chart is as high as it will be. */
const drawnType = computed(() => (!state.grouping.value && props.type) || type.value);
/** The app draws it. */
const isOwn = () => !!slots.default || !!controls.chart;
/** Our donut has the value in its hole. */
const hasValue = computed(() => drawnType.value !== "donut" || isOwn());
/** Our bars take no more room than they need. */
const rows = computed(() =>
  type.value === "bars" && !isOwn() && pointCount.value
    ? { "--as-chart-rows": pointCount.value }
    : undefined,
);
const trendId = computed(() => (trend.value ? `${id}-trend` : undefined));

const drawing = computed<AsChartDrawingProps>(() => ({
  chart,
  type: type.value,
  labelledby: id,
  trendId: trendId.value,
  shown: shown.value,
  show,
}));
</script>

<template>
  <figure
    v-if="!hasNothing"
    ref="root"
    class="as-chart as-card"
    :aria-labelledby="id"
    :aria-busy="(loading && !outdated) || undefined"
  >
    <figcaption class="as-chart-head">
      <slot
        name="head"
        v-bind="{
          id,
          title,
          moreText,
          trend,
          trendId,
          shown,
          refs,
          ref: currentRef,
          setRef: chart.setRef,
        }"
      >
        <span :id="id" class="as-chart-title">
          <span v-if="moreText" class="as-chart-title-noted"
            >{{ title }}
            <span class="as-chart-title-note"
              ><span aria-hidden="true">· </span>{{ moreText }}</span
            ></span
          >
          <template v-else>{{ title }}</template>
        </span>
        <span v-if="refs.length > 1" class="as-segment" role="group" :aria-label="refLabel">
          <button
            v-for="{ value, text } of refs"
            :key="value"
            type="button"
            class="as-segment-btn"
            :aria-pressed="value === currentRef"
            @click="chart.setRef(value)"
          >
            {{ text }}
          </button>
        </span>
        <span v-if="slots.tools" class="as-chart-tools"><slot name="tools" /></span>
        <span class="as-chart-sub">
          <span v-if="trend" :id="trendId" class="as-chart-trend">
            <span class="as-chart-trend-key" aria-hidden="true" />{{ trend.label }}
          </span>
          <span v-if="hasValue" class="as-chart-value" aria-hidden="true">
            <template v-if="shown">
              <span class="as-chart-value-name">{{ shown.text }}:</span>
              <span class="as-chart-value-amount">{{ shown.label }}</span>
            </template>
          </span>
        </span>
      </slot>
    </figcaption>
    <div
      class="as-chart-body"
      :class="{ 'as-chart-busy': outdated }"
      :style="rows"
      :data-type="drawnType"
      :data-own="isOwn() ? '' : undefined"
    >
      <div v-if="error" class="as-chart-note" role="alert">
        <span class="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
        <span class="as-analytical-table-note-text" :title="error.message">{{
          t("UI_CHART_FAILED")
        }}</span>
        <button type="button" class="as-analytical-table-note-btn" @click="chart.refresh">
          {{ t("UI_GROUP_TRY_AGAIN") }}
        </button>
      </div>
      <div
        v-else-if="searchNote"
        class="as-chart-note"
        :role="searchNote === 'says' ? 'status' : undefined"
      >
        <AsSearchNote :note="searchNote" @clear="chart.clearSearch" />
      </div>
      <slot v-else-if="points.length > 0" v-bind="drawing">
        <component :is="controls.chart" v-if="controls.chart" v-bind="drawing" />
        <component :is="DRAWINGS[type]" v-else v-bind="drawing" :shown="usesShown ? shown : null" />
      </slot>
      <div v-else-if="loading" class="as-chart-loading" aria-hidden="true" />
      <slot v-else-if="isEmpty" name="empty">
        <div class="as-chart-note">{{ t("UI_TABLE_NO_MATCHING") }}</div>
      </slot>
    </div>
  </figure>
</template>
