<script setup lang="ts">
import { chartMenu } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { DropdownMenuSeparator } from "reka-ui";
import { computed, h, ref } from "vue";
import type { UseTableChartReturn } from "../../composables/use-table-chart";
import AsGroupingMenu from "./as-grouping-menu.vue";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";

/** The title of a chart; with something to choose it is a button with the menu "By" and "Shows". */
const props = defineProps<{ chart: UseTableChartReturn; id: string }>();
const { title, moreText, byChoices, totalChoices, setBy, setTotal } = props.chart;
const { t } = useAsTexts();
const menu = computed(() =>
  chartMenu({ byChoices: byChoices.value, totalChoices: totalChoices.value, setBy, setTotal }, t),
);
/**
 * The title changes with the points, when the menu is closed for long: a screen reader hears of it
 * then. Here the title that a choice was made at.
 */
const before = ref<string>();
const said = computed(() =>
  before.value !== undefined && before.value !== title.value ? title.value : "",
);
function choose(set: (key: string) => void, key: string) {
  before.value = title.value;
  set(key);
}
/** The title, and "only the last 12". */
const Words = () => {
  if (!moreText.value) return title.value;
  const dot = h("span", { "aria-hidden": "true" }, "· ");
  const note = h("span", { class: "as-chart-title-note" }, [dot, moreText.value]);
  return h("span", { class: "as-chart-title-noted" }, [`${title.value} `, note]);
};
</script>

<template>
  <span :id="menu.length > 0 ? undefined : id" class="as-chart-title">
    <AsGroupingMenu v-if="menu.length > 0" :label="t('UI_CHART_MENU')">
      <template #button>
        <button type="button" class="as-chart-title-btn">
          <span :id="id" class="as-chart-title-text"><Words /></span>
          <span class="as-chart-title-chevron i-as-chevron-down" aria-hidden="true" />
        </button>
      </template>
      <template v-for="({ label, choices, set }, i) of menu" :key="label">
        <DropdownMenuSeparator v-if="i > 0" class="as-column-menu-separator" />
        <div role="group" :aria-label="label">
          <div v-if="menu.length > 1" class="as-column-menu-label" aria-hidden="true">
            {{ label }}
          </div>
          <AsGroupingMenuItem
            v-for="one of choices"
            :key="one.key"
            :label="one.label"
            :detail="one.period"
            :checked="one.isChosen"
            @select="choose(set, one.key)"
          />
        </div>
      </template>
    </AsGroupingMenu>
    <Words v-else />
    <span v-if="menu.length > 0" class="as-sr-only" role="status">{{ said }}</span>
  </span>
</template>
