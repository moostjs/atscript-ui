<script setup lang="ts">
import { DropdownMenuSeparator } from "reka-ui";
import type { LevelRow } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import AsChoiceItems from "./as-choice-items.vue";
import AsGroupingMenu from "./as-grouping-menu.vue";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";

/** The button of a chip in the bar, and its menu: the period, the order, "Remove". */
defineProps<{ row: LevelRow; levels: AsGroupingLists["levels"] }>();
const emit = defineEmits<{ remove: [] }>();
const { t } = useAsTexts();
</script>

<template>
  <AsGroupingMenu :label="row.label">
    <template #button>
      <button type="button" class="as-grouping-chip-btn">
        <span class="as-grouping-chip-text" data-as-name>{{ row.label }}</span>
        <span v-if="row.period" class="as-grouping-chip-period">{{ row.periodText }}</span>
        <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
      </button>
    </template>
    <template #default="{ instead }">
      <template v-if="row.period">
        <div class="as-column-menu-label">{{ t("UI_GROUP_PERIOD") }}</div>
        <AsChoiceItems
          :choices="row.periods"
          :chosen="row.period"
          @select="levels.setPeriod(row.id, $event)"
        />
        <DropdownMenuSeparator class="as-column-menu-separator" />
      </template>
      <template v-if="row.canMoveUp || row.canMoveDown">
        <AsGroupingMenuItem
          v-if="row.canMoveUp"
          :label="t('UI_GROUP_LEVEL_UP')"
          icon="i-as-chevron-up"
          @select="levels.move(row.id, -1)"
        />
        <AsGroupingMenuItem
          v-if="row.canMoveDown"
          :label="t('UI_GROUP_LEVEL_DOWN')"
          icon="i-as-chevron-down"
          @select="levels.move(row.id, 1)"
        />
        <DropdownMenuSeparator class="as-column-menu-separator" />
      </template>
      <AsGroupingMenuItem
        :label="t('UI_REMOVE')"
        icon="i-as-close"
        @select="instead(() => emit('remove'))"
      />
    </template>
  </AsGroupingMenu>
</template>
