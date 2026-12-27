<script setup lang="ts">
import { nextTick, useId, useTemplateRef } from "vue";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import type { UseTableGroupsReturn } from "../../composables/use-table-groups";
import { useTableContext } from "../../composables/use-table-state";
import AsAddList from "./as-add-list.vue";
import AsChosenList from "./as-chosen-list.vue";
import AsGroupingChipMenu from "./as-grouping-chip-menu.vue";
import AsGroupingPanel from "./as-grouping-panel.vue";
import AsTotalsPanel from "./as-totals-panel.vue";

/**
 * The bar above `<AsAnalyticalTable>`: it writes `state.grouping`, and opens and closes all groups.
 * On a phone it is a line of three buttons; the page has both, and its CSS shows one.
 */
const props = defineProps<{ groups: Omit<UseTableGroupsReturn, "rows">; lists: AsGroupingLists }>();

const { state, controls } = useTableContext();
const { t } = useAsTexts();
const { levels, totals, pathText } = props.lists;
const labelId = useId();

const list = useTemplateRef("list");
/** The button of a chip, without one that of "Add group". */
async function focusChip(id: string | null) {
  await nextTick();
  const at = levels.rows.value.findIndex((row) => row.id === id);
  const item = list.value?.querySelectorAll("[data-as-row]")[at] ?? list.value?.lastElementChild;
  item?.querySelector("button")?.focus();
}
function add(field: string, close: () => void) {
  const id = levels.add(field);
  close();
  // With nothing left to add, the button goes that would have the focus again.
  if (!levels.canAdd.value) void focusChip(id);
}
const hasTotals = () => totals.rows.value.length > 0 || totals.canAdd.value;

const TOOLS = [
  { text: "UI_GROUP_OPEN_ALL", icon: "i-as-expand-all", act: () => void props.groups.openAll() },
  { text: "UI_GROUP_CLOSE_ALL", icon: "i-as-collapse-all", act: () => props.groups.closeAll() },
];
function openSettings({ currentTarget }: Event) {
  // Safari does not focus a button that is clicked, and the dialog gives the focus back.
  (currentTarget as HTMLElement).focus({ preventScroll: true });
  state.showConfigDialog("groups");
}
</script>

<template>
  <div
    class="as-grouping-bar as-grouping-bar-wide"
    role="group"
    :aria-label="t('UI_GROUP_SETTINGS')"
  >
    <div class="as-grouping-bar-part">
      <span :id="labelId" class="as-grouping-bar-label">{{ t("UI_GROUP_BY") }}</span>
      <ul ref="list" class="as-grouping-chips" role="list" :aria-labelledby="labelId">
        <template v-for="(row, i) of levels.rows.value" :key="row.id">
          <li v-if="i > 0" class="as-grouping-chip-into i-as-chevron-right" aria-hidden="true" />
          <li
            class="as-grouping-chip as-th-reorderable"
            :class="{
              'as-th-dragging': row.dragging,
              'as-th-drop-indicator-before': row.drop === 'before',
              'as-th-drop-indicator-after': row.drop === 'after',
            }"
            data-as-name-box
            v-bind="levels.getDragProps(row)"
          >
            <AsGroupingChipMenu
              :row="row"
              :levels="levels"
              @remove="focusChip(levels.remove(row.id))"
            />
            <button
              type="button"
              class="as-grouping-chip-remove"
              :aria-label="`${t('UI_REMOVE')} ${row.label}`"
              @click="focusChip(levels.remove(row.id))"
            >
              <span class="i-as-close" aria-hidden="true" />
            </button>
          </li>
        </template>
        <li v-if="levels.canAdd.value">
          <AsGroupingPanel :label="t('UI_GROUP_ADD')" :list="levels" is-add>
            <template #button>
              <button
                type="button"
                class="as-grouping-btn"
                :aria-label="levels.rows.value.length > 0 ? t('UI_GROUP_ADD') : undefined"
                :title="levels.rows.value.length > 0 ? t('UI_GROUP_ADD') : undefined"
              >
                <span class="as-grouping-btn-icon i-as-plus" aria-hidden="true" />
                <span v-if="levels.rows.value.length === 0" class="as-grouping-btn-label">{{
                  t("UI_GROUP_ADD_GROUPS")
                }}</span>
              </button>
            </template>
            <template #default="{ close }">
              <AsAddList :list="levels" :label="t('UI_GROUP_ADD')" @add="add($event, close)" />
            </template>
          </AsGroupingPanel>
        </li>
      </ul>
    </div>
    <AsTotalsPanel v-if="hasTotals()" :lists="lists" />
    <div class="as-grouping-bar-end">
      <template v-if="groups.depth.value > 1">
        <button
          v-for="{ text, icon, act } of TOOLS"
          :key="text"
          type="button"
          class="as-grouping-btn"
          :aria-label="t(text)"
          :title="t(text)"
          @click="act"
        >
          <span class="as-grouping-btn-icon" :class="icon" aria-hidden="true" />
        </button>
      </template>
      <button
        v-if="controls.configDialog !== null"
        type="button"
        class="as-grouping-btn"
        :aria-label="t('UI_TABLE_SETTINGS')"
        :title="t('UI_TABLE_SETTINGS')"
        @click="openSettings"
      >
        <span class="as-grouping-btn-icon i-as-settings" aria-hidden="true" />
      </button>
    </div>
  </div>
  <div class="as-grouping-bar-phone" role="group" :aria-label="t('UI_GROUP_SETTINGS')">
    <AsGroupingPanel
      v-if="levels.rows.value.length > 0 || levels.canAdd.value"
      :label="t('UI_GROUP_BY')"
      :list="levels"
    >
      <template #button>
        <button
          type="button"
          class="as-grouping-btn as-grouping-btn-path"
          :aria-label="pathText ? `${t('UI_GROUP_BY')}: ${pathText}` : undefined"
        >
          <span class="as-grouping-btn-icon i-as-grouping" aria-hidden="true" />
          <span class="as-grouping-btn-label">{{ pathText || t("UI_GROUP_ADD_GROUPS") }}</span>
          <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
        </button>
      </template>
      <AsChosenList :lists="lists" of="levels" />
    </AsGroupingPanel>
    <AsTotalsPanel v-if="hasTotals()" :lists="lists" />
    <button
      v-if="controls.configDialog !== null"
      type="button"
      class="as-grouping-btn"
      :aria-label="t('UI_TABLE_SETTINGS')"
      :title="t('UI_TABLE_SETTINGS')"
      @click="openSettings"
    >
      <span class="as-grouping-btn-icon i-as-settings" aria-hidden="true" />
    </button>
  </div>
  <!-- A screen reader hears it from the status of the table. -->
  <p v-if="groups.note.value" class="as-grouping-bar-note" aria-hidden="true">
    {{ groups.note.value }}
  </p>
</template>
