<script setup lang="ts">
import { kpiPointAt, type Kpi, type KpiLinePoint } from "@atscript/ui-core/table";
import { computed, shallowRef } from "vue";
import AsStatusBadge from "../as-status-badge.vue";

/**
 * The content of one tile: name, number, change and line. It is a component of its own so that the
 * pointer on a line renders this tile alone.
 */
const props = defineProps<{
  kpi: Kpi;
  /** There is a line, or a place for it. */
  hasLine: boolean;
}>();

/** The month under the pointer, by its key: new numbers come meanwhile. */
const month = shallowRef<string>();
const point = computed<KpiLinePoint | undefined>(() =>
  month.value === undefined
    ? undefined
    : props.kpi.line?.points.find(({ key }) => key === month.value),
);
const dot = computed(() => point.value ?? props.kpi.line?.end);
const change = computed(() => props.kpi.change);
</script>

<template>
  <span class="as-kpi-label">
    <span class="as-kpi-name">
      <template v-if="kpi.label">{{ kpi.label }}</template>
      <span v-else class="as-kpi-bone" />
    </span>
    <span v-if="kpi.refText" class="as-kpi-ref">{{ kpi.refText }}</span>
  </span>
  <span class="as-kpi-amount" :style="{ '--as-kpi-chars': kpi.text.length || undefined }">
    <span v-if="kpi.loading.number" class="as-kpi-bone" />
    <span v-else class="as-kpi-amount-text">{{ kpi.text }}</span>
  </span>
  <span class="as-kpi-change">
    <span v-if="point" class="as-kpi-note">{{ point.text }}</span>
    <template v-else-if="change">
      <AsStatusBadge
        v-if="change.status"
        :status="change.status.status"
        :text="change.status.text"
        >{{ change.text }}</AsStatusBadge
      >
      <span v-else-if="change.text" class="as-status-badge" data-as-status="neutral">{{
        change.text
      }}</span>
      <span class="as-kpi-note">{{ change.note }}</span>
    </template>
    <span v-else-if="kpi.loading.number" class="as-kpi-bone" />
  </span>
  <span
    v-if="hasLine"
    class="as-kpi-line"
    aria-hidden="true"
    @pointermove="month = kpiPointAt(kpi.line, $event)?.key"
    @pointerleave="month = undefined"
  >
    <span v-if="kpi.loading.number" class="as-kpi-bone" />
    <template v-else-if="kpi.line && dot">
      <svg class="as-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path class="as-kpi-area" :d="kpi.line.area" />
        <path class="as-chart-line" :d="kpi.line.path" />
      </svg>
      <span class="as-chart-dot" :style="{ left: `${dot.x}%`, '--as-chart-y': `${dot.y}%` }" />
    </template>
  </span>
</template>
