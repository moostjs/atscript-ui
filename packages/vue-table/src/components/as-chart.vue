<script setup lang="ts">
import type {
  ChartByChoice,
  ChartChoice,
  ChartPoint,
  ChartRef,
  ChartTotalChoice,
  ChartTrend,
  ChartType,
  TableChartOptions,
} from "@atscript/ui-core/table";
import type { GroupingField, GroupingTotal } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, useId, useTemplateRef, type Component } from "vue";
import { useAsChartShown } from "../composables/use-as-chart-shown";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { useKeptFocus } from "../composables/use-kept-focus";
import { useTableChart } from "../composables/use-table-chart";
import { useTableContext } from "../composables/use-table-state";
import type { AsChartDrawingProps } from "../types";
import AsChartBars from "./defaults/as-chart-bars.vue";
import AsChartColumns from "./defaults/as-chart-columns.vue";
import AsChartLine from "./defaults/as-chart-line.vue";
import AsChartPie from "./defaults/as-chart-pie.vue";
import AsChartTitle from "./internal/as-chart-title.vue";
import AsFailedText from "./internal/as-failed-text.vue";
import AsBusyNote from "./internal/as-busy-note.vue";
import AsOfflineNote from "./internal/as-offline-note.vue";
import AsSearchNote from "./internal/as-search-note.vue";

/**
 * One total by one field, over the rows of the table around it (`<AsTableRoot>` with a `grouping`):
 * columns or a line for periods, bars, a donut or a pie for values. A click filters the table by a
 * point, a second one takes that back. The drawing can be another one: the default slot, or for all charts `controls.chart`.
 */
const props = defineProps<{
  /**
   * The field with a point per value; `{ field, period }` for a timestamp, and for a text or a whole
   * number that is a period, such as the month `2026-11`. Needed without `byChoices`.
   */
  by?: string | GroupingField;
  /**
   * The fields the user can choose from: the title is a button with a menu then. The chart starts
   * with the first one, or with `by`. `type`, `trend`, `sort` and `limit` count for each field they
   * fit, and a choice can have its own: `{ by: "stars", sort: "group" }`.
   */
  byChoices?: readonly ChartByChoice[];
  /** Default: the first of `totalChoices`, else of the table's `grouping`. */
  total?: string | GroupingTotal;
  /**
   * The totals the user can choose from, in the same menu. A choice can have a name for the menu and
   * the title: `{ total: "total", label: "Revenue" }`.
   */
  totalChoices?: readonly ChartTotalChoice[];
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
  /**
   * Keeps what the user has chosen in the address and in saved views: `$chart.main=country`. One
   * name for each chart of a table.
   */
  name?: string;
  /** In place of the title. */
  label?: string;
}>();
const emit = defineEmits<{
  /** The user has chosen another field, as `byChoices` has it. */
  "update:by": [by: string | GroupingField];
  /** The user has chosen another total, as `totalChoices` has it. */
  "update:total": [total: string | GroupingTotal];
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
    /** What the user can choose from. */
    byChoices: ChartChoice[];
    totalChoices: ChartChoice[];
    /** Each takes the `key` of a choice. */
    setBy: (key: string) => void;
    setTotal: (key: string) => void;
  }) => unknown;
  /** No rows match. */
  empty?: () => unknown;
}>();

const { controls, state } = useTableContext();
const isByHeard = useHasEmitListener("onUpdate:by");
const isTotalHeard = useHasEmitListener("onUpdate:total");
const options = computed<TableChartOptions>(() => ({
  ...props,
  onByChange: isByHeard.value ? (by) => emit("update:by", by) : undefined,
  onTotalChange: isTotalHeard.value ? (total) => emit("update:total", total) : undefined,
}));
const chart = useTableChart(options);
const { type, points, pointCount, title, moreText, trend, refs, ref: currentRef, refLabel } = chart;
const { loading, outdated, error, isEmpty, hasNothing, searchNote, offlineNote, busyNote } = chart;
const { byChoices, totalChoices, setBy, setTotal } = chart;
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
/** Our bars take no more room than they need. With other fields to choose the height is always one. */
const rows = computed(() =>
  type.value === "bars" && !isOwn() && !props.byChoices?.length && pointCount.value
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
          byChoices,
          totalChoices,
          setBy,
          setTotal,
        }"
      >
        <AsChartTitle :id="id" :chart="chart" />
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
    <AsOfflineNote v-if="offlineNote" :note="offlineNote" />
    <AsBusyNote v-else-if="busyNote" :note="busyNote" />
    <div
      class="as-chart-body"
      :class="{ 'as-chart-busy': outdated }"
      :style="rows"
      :data-type="drawnType"
      :data-own="isOwn() ? '' : undefined"
    >
      <div v-if="error" class="as-chart-note" role="alert">
        <AsFailedText :error="error" :text="t('UI_CHART_FAILED')" @retry="chart.refresh" />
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
