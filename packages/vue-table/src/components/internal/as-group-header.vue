<script setup lang="ts">
import { DropdownMenuSeparator } from "reka-ui";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { UseTableGroupsReturn } from "../../composables/use-table-groups";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";
import AsThMenu from "./as-th-menu.vue";

/** The header of the groups: their order, and all open or closed. */
defineProps<{ groups: Omit<UseTableGroupsReturn, "rows"> }>();
const { t } = useAsTexts();
</script>

<template>
  <AsThMenu :label="t('UI_GROUP_COLUMN')" :direction="groups.groupDirection.value">
    <AsGroupingMenuItem
      :label="t('UI_GROUP_FIRST_TO_LAST')"
      :checked="groups.groupDirection.value === 'asc'"
      @select="groups.sortBy('group', 'asc')"
    />
    <AsGroupingMenuItem
      :label="t('UI_GROUP_LAST_TO_FIRST')"
      :checked="groups.groupDirection.value === 'desc'"
      @select="groups.sortBy('group', 'desc')"
    />
    <template v-if="groups.depth.value > 1">
      <DropdownMenuSeparator class="as-column-menu-separator" />
      <AsGroupingMenuItem
        :label="t('UI_GROUP_OPEN_ALL')"
        icon="i-as-expand-all"
        @select="groups.openAll"
      />
      <AsGroupingMenuItem
        :label="t('UI_GROUP_CLOSE_ALL')"
        icon="i-as-collapse-all"
        @select="groups.closeAll"
      />
    </template>
  </AsThMenu>
</template>
