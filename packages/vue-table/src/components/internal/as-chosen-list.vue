<script setup lang="ts">
import { nextTick, onBeforeUnmount, shallowRef, useTemplateRef } from "vue";
import type { LevelRow, TotalRow } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { AsGroupingLists } from "../../composables/use-as-grouping";
import AsAddList from "./as-add-list.vue";
import AsChoiceItems from "./as-choice-items.vue";
import AsGroupingMenu from "./as-grouping-menu.vue";
import AsGroupingMenuItem from "./as-grouping-menu-item.vue";
import AsStepper from "./as-stepper.vue";

/**
 * The levels or the totals of a table: what is chosen, in its order, and below it what can be added.
 * The settings show both over their copy, the panels of the bar over the grouping itself.
 */
const props = defineProps<{ lists: AsGroupingLists; of: "levels" | "totals" }>();

const { t } = useAsTexts();
const { levels, totals } = props.lists;
const [list, texts] =
  props.of === "levels"
    ? [levels, { name: "UI_GROUP_BY", none: "UI_GROUP_NO_LEVELS", add: "UI_GROUP_ADD_LEVEL" }]
    : [totals, { name: "UI_GROUP_TOTALS", none: "UI_GROUP_NO_TOTALS", add: "UI_GROUP_ADD_TOTAL" }];

const nameOf = (row: LevelRow | TotalRow) => ("fns" in row ? row.text : row.label);

// ── Focus ───────────────────────────────────────────────────
const box = useTemplateRef("box");
function rowOf(id: string | null): Element | undefined {
  const at = list.rows.value.findIndex((row) => row.id === id);
  return box.value!.querySelectorAll("[data-as-row]")[at];
}
/** "Remove" of a row; without one the first field that can be added. */
function focusRow(id: string | null) {
  const button =
    rowOf(id)?.querySelector<HTMLElement>(":scope > .as-chosen-list-btn") ??
    box.value!.querySelector<HTMLElement>(".as-add-list-btn");
  button?.focus();
}
/** A button that is moved in the page loses the focus. */
async function keepFocus(button: HTMLElement) {
  if (document.activeElement !== button) return;
  await nextTick();
  if (button.isConnected) button.focus({ preventScroll: true });
}

/** The arrow keys move the row, and do not open the menu of its grip as they do elsewhere. */
function gripProps(row: LevelRow | TotalRow) {
  const { onKeydown, ...grip } = "fns" in row ? totals.getGripProps(row) : levels.getGripProps(row);
  return {
    ...grip,
    onKeydownCapture(event: KeyboardEvent) {
      onKeydown(event);
      if (!event.defaultPrevented) return;
      event.stopPropagation();
      void keepFocus(event.currentTarget as HTMLElement);
    },
  };
}

// ── Adding and removing ─────────────────────────────────────
/** As long as the color of a new row fades. */
const NEW_MS = 1100;
const added = shallowRef<string | null>(null);
let fading: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(fading));

async function add(field: string, button: HTMLElement) {
  const id = list.add(field);
  if (id === null) return;
  added.value = id;
  clearTimeout(fading);
  fading = setTimeout(() => (added.value = null), NEW_MS);
  const hadFocus = document.activeElement === button;
  await nextTick();
  if (hadFocus && button.isConnected) button.focus({ preventScroll: true });
  else if (hadFocus) focusRow(id);
  rowOf(id)?.scrollIntoView({ block: "nearest" });
}
async function remove(id: string) {
  const next = list.remove(id);
  await nextTick();
  focusRow(next);
}
async function showUsual() {
  totals.addUsual();
  await nextTick();
  focusRow(totals.rows.value[0]?.id ?? null);
}
</script>

<template>
  <div ref="box" class="as-chosen-list-box">
    <ol
      v-if="list.rows.value.length > 0"
      class="as-chosen-list"
      role="list"
      :aria-label="t(texts.name)"
    >
      <li
        v-for="row of list.rows.value"
        :key="row.id"
        class="as-chosen-list-item"
        :class="{
          'as-orderable-list-item-dragging': row.dragging,
          'as-chosen-list-item-new': row.id === added,
        }"
        :data-as-row="row.id"
        data-as-name-box
      >
        <AsGroupingMenu :label="t('UI_GROUP_REORDER', { name: nameOf(row) })">
          <template #button>
            <button
              type="button"
              class="as-chosen-list-grip"
              :aria-label="t('UI_GROUP_REORDER', { name: nameOf(row) })"
              v-bind="gripProps(row)"
            >
              <span class="i-as-grip" aria-hidden="true" />
            </button>
          </template>
          <AsGroupingMenuItem
            :label="t('UI_TABLE_MOVE_UP')"
            icon="i-as-chevron-up"
            :disabled="!row.canMoveUp"
            stay
            @select="list.move(row.id, -1)"
          />
          <AsGroupingMenuItem
            :label="t('UI_TABLE_MOVE_DOWN')"
            icon="i-as-chevron-down"
            :disabled="!row.canMoveDown"
            stay
            @select="list.move(row.id, 1)"
          />
        </AsGroupingMenu>
        <!-- The list itself says "1 of 3". -->
        <span v-if="of === 'levels'" class="as-sorter-index" aria-hidden="true">{{
          row.index
        }}</span>
        <span class="as-chosen-list-name" data-as-name>{{ row.label }}</span>
        <AsStepper v-if="'fns' in row" :row="row" :totals="totals" />
        <AsGroupingMenu v-else-if="row.period" :label="t('UI_GROUP_PERIOD')">
          <template #button>
            <button
              type="button"
              class="as-grouping-btn"
              :aria-label="`${row.label}, ${t('UI_GROUP_PERIOD')}: ${row.periodText}`"
            >
              <span class="as-grouping-btn-label">{{ row.periodText }}</span>
              <span class="as-grouping-chip-chevron i-as-chevron-down" aria-hidden="true" />
            </button>
          </template>
          <AsChoiceItems
            :choices="row.periods"
            :chosen="row.period"
            @select="levels.setPeriod(row.id, $event)"
          />
        </AsGroupingMenu>
        <button
          type="button"
          class="as-chosen-list-btn"
          :aria-label="`${t('UI_REMOVE')} ${nameOf(row)}`"
          @click="remove(row.id)"
        >
          <span class="i-as-close" aria-hidden="true" />
        </button>
        <div
          v-if="row.drop === 'before'"
          class="as-orderable-list-drop-indicator"
          aria-hidden="true"
        />
        <div v-else-if="row.drop" class="as-orderable-list-drop-indicator-end" aria-hidden="true" />
      </li>
    </ol>
    <div v-else class="as-chosen-list-empty">
      <p class="as-chosen-list-empty-text">{{ t(texts.none) }}</p>
      <button
        v-if="of === 'totals' && list.canAdd.value"
        type="button"
        class="as-grouping-btn"
        @click="showUsual"
      >
        <span class="as-grouping-btn-label">{{ t("UI_GROUP_USUAL_TOTALS") }}</span>
      </button>
    </div>
    <AsAddList v-if="list.canAdd.value" :list="list" :label="t(texts.add)" titled @add="add" />
  </div>
</template>
