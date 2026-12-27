<script setup lang="ts">
import type { Kpi, KpiTile } from "@atscript/ui-core/table";
import { DEV, type GroupingTotal, type PeriodCompare } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, getCurrentInstance, useTemplateRef, type Ref } from "vue";
import { useHasEmitListener } from "../composables/use-has-emit-listener";
import { useKeptFocus } from "../composables/use-kept-focus";
import { useTableKpis } from "../composables/use-table-kpis";
import { useTableContext } from "../composables/use-table-state";
import AsKpi from "./internal/as-kpi.vue";
import AsSearchNote from "./internal/as-search-note.vue";

/**
 * Key figures over the rows of the table around it (`<AsTableRoot>` with a `grouping`): tiles with one
 * large number each, whether that is better or worse than before, and the last twelve months. With
 * `v-model:total` a click chooses a tile, for the charts below: `<AsChart :total="total">`.
 */
const props = defineProps<{
  tiles: readonly KpiTile[];
  /** `"year"`: with the same days last year, `"before"`: with the period before, `false`: with nothing. */
  compare: PeriodCompare;
  /**
   * The date to compare by: a timestamp or a date as text (`string.day`, `string.isoDate`). Default:
   * the only timestamp, or the only one the table can be grouped by; without any the same of the others.
   */
  date?: string;
}>();
/** The total of the chosen tile, as `tiles` has it. */
const model = defineModel<string | GroupingTotal>("total", {
  // As without it, but the type of the event then has `undefined` too, which is never told.
  // `never`: since Vue 3.5.39 a default of `undefined` does not fit the type of the model.
  default: undefined as never,
});
const chosen: Ref<string | GroupingTotal | undefined> = model;

defineSlots<{
  /** Replaces the content of one tile. In a `<button>` it can have no block elements. */
  tile?: (props: { kpi: Kpi }) => unknown;
}>();

// Vue reads a missing `compare` as `false`, and the built component has no check for it.
if (DEV && !("compare" in (getCurrentInstance()!.vnode.props ?? {}))) {
  console.warn(
    '[atscript-ui] <AsKpis> needs `compare`: "year" (the same days last year), "before" (the period before) or :compare="false".',
  );
}

const kpis = useTableKpis(() => ({
  tiles: props.tiles,
  compare: props.compare ?? false,
  date: props.date,
  total: chosen.value,
}));
const { tiles, period, switches, hasLines, hasHead, loading, outdated, error, hasNothing } = kpis;
const { searchNote } = kpis;
const { state } = useTableContext();
const { t } = useAsTexts();
useKeptFocus(useTemplateRef<HTMLElement>("root"));

const said = computed(() => [period.value?.note, period.value?.lines].filter(Boolean).join(" "));
const isHeard = useHasEmitListener("onUpdate:total");
/** The page wants to know the chosen tile, or says which one it is. */
const isChoice = computed(() => isHeard.value || chosen.value !== undefined);
const attrsOf = (kpi: Kpi) =>
  isChoice.value
    ? ({
        type: "button",
        "aria-pressed": kpi.isChosen,
        onClick: () => kpi.isChosen || (chosen.value = kpi.asked),
      } as const)
    : undefined;
</script>

<template>
  <section
    v-if="!hasNothing"
    ref="root"
    class="as-kpis"
    :aria-label="t('UI_KPI_TITLE')"
    :aria-busy="(loading && !outdated) || undefined"
  >
    <div v-if="hasHead" class="as-kpis-head">
      <p class="as-kpis-period" role="status">
        <template v-if="period"> <b>{{ period.text }}</b> {{ said }} </template>
      </p>
      <template v-for="{ key, label, refs, ref: shown, isList, set } of switches" :key="key">
        <span v-if="isList" class="as-segment-select-wrap">
          <select
            class="as-segment-select"
            :aria-label="label"
            :value="shown"
            @change="set(($event.target as HTMLSelectElement).value)"
          >
            <option
              v-for="{ value, text, isDisabled } of refs"
              :key="value"
              :value="value"
              :disabled="isDisabled"
            >
              {{ text }}
            </option>
          </select>
          <span class="as-select-caret i-as-chevron-down" aria-hidden="true" />
        </span>
        <span v-else class="as-segment" role="group" :aria-label="label">
          <button
            v-for="{ value, text, isDisabled } of refs"
            :key="value"
            type="button"
            class="as-segment-btn"
            :aria-pressed="value === shown"
            :disabled="isDisabled"
            :title="isDisabled ? t('UI_KPI_NO_ROWS') : undefined"
            @click="set(value)"
          >
            {{ text }}
          </button>
        </span>
      </template>
    </div>
    <div class="as-kpis-body">
      <div class="as-kpis-tiles" :class="{ 'as-kpis-busy': outdated }">
        <component
          :is="isChoice ? 'button' : 'div'"
          v-for="kpi of tiles"
          :key="kpi.key"
          class="as-kpi as-card"
          :title="kpi.exact || (searchNote && t('UI_GROUP_NO_SEARCH')) || undefined"
          v-bind="attrsOf(kpi)"
        >
          <slot name="tile" :kpi="kpi"><AsKpi :kpi="kpi" :has-line="hasLines" /></slot>
        </component>
      </div>
      <div v-if="searchNote === 'says'" class="as-kpis-error as-card" role="status">
        <AsSearchNote :note="searchNote" @clear="kpis.clearSearch" />
      </div>
      <span v-else-if="searchNote" class="as-sr-only">{{ t("UI_GROUP_NO_SEARCH") }}</span>
      <div v-if="error" class="as-kpis-error as-card" role="alert">
        <span class="as-analytical-table-note-icon i-as-warning" aria-hidden="true" />
        <span class="as-analytical-table-note-text" :title="error.message">{{
          t("UI_KPI_FAILED")
        }}</span>
        <!-- Nothing asks for the definition of the table a second time. -->
        <button
          v-if="!state.metadataError.value"
          type="button"
          class="as-analytical-table-note-btn"
          @click="kpis.refresh"
        >
          {{ t("UI_GROUP_TRY_AGAIN") }}
        </button>
      </div>
    </div>
  </section>
</template>
