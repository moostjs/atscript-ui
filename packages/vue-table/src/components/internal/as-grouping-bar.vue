<script setup lang="ts">
import { nextTick, useId, useTemplateRef } from "vue";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "reka-ui";
import type { PeriodUnit } from "@atscript/ui";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsGroupingBar } from "../../composables/use-as-grouping";
import { focusMenuButton } from "../../composables/use-lazy-overlay";
import type { UseTableGroupsReturn } from "../../composables/use-table-groups";
import { useTableContext } from "../../composables/use-table-state";
import AsGroupingMenu from "./as-grouping-menu.vue";
import AsTotalLabel from "./as-total-label.vue";

/** The bar above `<AsAnalyticalTable>`: it writes `state.grouping`, and opens and closes all groups. */
defineProps<{ groups: UseTableGroupsReturn }>();

const { state } = useTableContext();
const { t } = useAsTexts();
const { levels, totals } = useAsGroupingBar();
const { rows: chips, addable } = levels;
const labelId = useId();

const list = useTemplateRef("list");
/** The button of a chip, without one that of "Add group". */
async function focusChip(id: string | null | undefined) {
  await nextTick();
  const at = chips.value.findIndex((chip) => chip.id === id);
  const item = at < 0 ? list.value?.lastElementChild : list.value?.children[at];
  item?.querySelector("button")?.focus();
}
function add(field: string) {
  levels.add(field);
  // With nothing left to add, the button goes that would have the focus again.
  if (addable.value.length === 0) void focusChip(chips.value.at(-1)?.id);
}

/** The menu stays open. */
function onTotal(event: Event, change: () => unknown) {
  event.preventDefault();
  change();
}
function openSettings() {
  focusMenuButton();
  state.showConfigDialog("groups");
}
</script>

<template>
  <div class="as-grouping-bar" role="group" :aria-label="t('UI_TABLE_GROUPS')">
    <div class="as-grouping-bar-part">
      <span :id="labelId" class="as-grouping-bar-label">{{ t("UI_GROUP_BY") }}</span>
      <ul ref="list" class="as-grouping-chips" role="list" :aria-labelledby="labelId">
        <li
          v-for="chip of chips"
          :key="chip.id"
          class="as-grouping-chip as-th-reorderable"
          :class="{
            'as-th-dragging': chip.dragging,
            'as-th-drop-indicator-before': chip.drop === 'before',
            'as-th-drop-indicator-after': chip.drop === 'after',
          }"
          v-bind="levels.getDragProps(chip)"
        >
          <AsGroupingMenu v-if="chip.period || chips.length > 1">
            <template #button>
              <button type="button" class="as-grouping-chip-btn">
                <span class="as-grouping-chip-text">{{ chip.label }}</span>
                <span v-if="chip.period" class="as-grouping-chip-period">{{
                  chip.periodText
                }}</span>
                <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
              </button>
            </template>
            <template v-if="chip.periods.length > 0">
              <div class="as-column-menu-label">{{ t("UI_GROUP_PERIOD") }}</div>
              <DropdownMenuRadioGroup
                :model-value="chip.period"
                :aria-label="t('UI_GROUP_PERIOD')"
                @update:model-value="levels.setPeriod(chip.id, $event as PeriodUnit)"
              >
                <DropdownMenuRadioItem
                  v-for="{ value, label } of chip.periods"
                  :key="value"
                  :value="value"
                  class="as-column-menu-item"
                >
                  <span class="as-column-menu-item-check i-as-check" aria-hidden="true" />
                  <span class="as-column-menu-item-label">{{ label }}</span>
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator
                v-if="chip.canMoveUp || chip.canMoveDown"
                class="as-column-menu-separator"
              />
            </template>
            <DropdownMenuItem
              v-if="chip.canMoveUp"
              class="as-column-menu-item"
              @select="levels.move(chip.id, -1)"
            >
              <span class="as-column-menu-item-icon i-as-chevron-up" aria-hidden="true" />
              <span class="as-column-menu-item-label">{{ t("UI_GROUP_LEVEL_UP") }}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              v-if="chip.canMoveDown"
              class="as-column-menu-item"
              @select="levels.move(chip.id, 1)"
            >
              <span class="as-column-menu-item-icon i-as-chevron-down" aria-hidden="true" />
              <span class="as-column-menu-item-label">{{ t("UI_GROUP_LEVEL_DOWN") }}</span>
            </DropdownMenuItem>
          </AsGroupingMenu>
          <span v-else class="as-grouping-chip-btn">
            <span class="as-grouping-chip-text">{{ chip.label }}</span>
          </span>
          <button
            type="button"
            class="as-grouping-chip-remove"
            :aria-label="`${t('UI_REMOVE')} ${chip.label}`"
            @click="focusChip(levels.remove(chip.id))"
          >
            <span class="i-as-close" aria-hidden="true" />
          </button>
        </li>
        <li v-if="addable.length > 0">
          <AsGroupingMenu>
            <template #button>
              <button
                type="button"
                class="as-grouping-btn"
                :aria-label="t('UI_GROUP_ADD')"
                :title="t('UI_GROUP_ADD')"
              >
                <span class="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
              </button>
            </template>
            <DropdownMenuItem
              v-for="{ field, label } of addable"
              :key="field"
              class="as-column-menu-item"
              @select="add(field)"
            >
              <span class="as-column-menu-item-label">{{ label }}</span>
            </DropdownMenuItem>
          </AsGroupingMenu>
        </li>
      </ul>
    </div>

    <AsGroupingMenu>
      <template #button>
        <button type="button" class="as-grouping-btn">
          <span class="as-grouping-btn-label">{{ t("UI_GROUP_TOTALS") }}</span>
          <span class="as-config-tab-count">{{ totals.rows.value.length }}</span>
          <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
        </button>
      </template>
      <DropdownMenuCheckboxItem
        v-for="total of totals.rows.value"
        :key="total.id"
        :model-value="true"
        class="as-column-menu-item"
        @select="onTotal($event, () => totals.remove(total.id))"
      >
        <span class="as-column-menu-item-check i-as-check" aria-hidden="true" />
        <span class="as-column-menu-item-label"><AsTotalLabel :total="total" /></span>
      </DropdownMenuCheckboxItem>
      <DropdownMenuItem
        v-for="{ field, label, again } of totals.addable.value"
        :key="field"
        class="as-column-menu-item"
        @select="onTotal($event, () => totals.add(field))"
      >
        <span class="as-column-menu-item-icon i-as-plus" aria-hidden="true" />
        <span class="as-column-menu-item-label">{{
          again ? `${label} ${t("UI_GROUP_AGAIN")}` : label
        }}</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator class="as-column-menu-separator" />
      <DropdownMenuItem class="as-column-menu-item" @select="openSettings">
        <span class="as-column-menu-item-icon i-as-settings" aria-hidden="true" />
        <span class="as-column-menu-item-label">{{ t("UI_TABLE_SETTINGS") }}</span>
      </DropdownMenuItem>
    </AsGroupingMenu>

    <div v-if="groups.depth.value > 1" class="as-grouping-bar-end">
      <button
        type="button"
        class="as-grouping-btn"
        :aria-label="t('UI_GROUP_OPEN_ALL')"
        :title="t('UI_GROUP_OPEN_ALL')"
        @click="groups.openAll"
      >
        <span class="as-grouping-btn-icon i-as-expand-all" aria-hidden="true" />
        <span class="as-grouping-btn-label as-grouping-btn-label-wide">{{
          t("UI_GROUP_OPEN_ALL")
        }}</span>
      </button>
      <button
        type="button"
        class="as-grouping-btn"
        :aria-label="t('UI_GROUP_CLOSE_ALL')"
        :title="t('UI_GROUP_CLOSE_ALL')"
        @click="groups.closeAll"
      >
        <span class="as-grouping-btn-icon i-as-collapse-all" aria-hidden="true" />
        <span class="as-grouping-btn-label as-grouping-btn-label-wide">{{
          t("UI_GROUP_CLOSE_ALL")
        }}</span>
      </button>
    </div>
    <!-- A screen reader hears it from the status of the table. -->
    <p v-if="groups.note.value" class="as-grouping-bar-note" aria-hidden="true">
      {{ groups.note.value }}
    </p>
  </div>
</template>
