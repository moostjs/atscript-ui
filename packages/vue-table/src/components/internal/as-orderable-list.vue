<script setup lang="ts" generic="T extends object">
import { computed, onScopeDispose } from "vue";
import { createOrderableList } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import {
  ListboxRoot,
  ListboxFilter,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
} from "reka-ui";

const props = defineProps<{
  items: T[];
  disabled?: string[];
  getLabel: (item: T) => string;
  getValue: (item: T) => string;
  /** Those not chosen stand as `items` has them, not by their labels. */
  keepOrder?: boolean;
}>();

// `aria-label` names the list.
defineOptions({ inheritAttrs: false });
const modelValue = defineModel<string[]>({ default: () => [] });
const { t } = useAsTexts();
/** The per-item move buttons' titles, worded once per list (it re-renders as a row is dragged). */
const moveTitles = computed(() => ({
  top: t("UI_TABLE_MOVE_TOP"),
  up: t("UI_TABLE_MOVE_UP"),
  down: t("UI_TABLE_MOVE_DOWN"),
  bottom: t("UI_TABLE_MOVE_BOTTOM"),
}));

const list = createOrderableList<T>({
  items: () => props.items,
  valueOf: (item) => props.getValue(item),
  labelOf: (item) => props.getLabel(item),
  model: modelValue,
  disabled: () => props.disabled,
  keepOrder: () => props.keepOrder,
});
onScopeDispose(list.start());
const { search, shown, selected, isDisabled, dragIndex, dropIndex } = list;
</script>

<template>
  <ListboxRoot
    multiple
    v-model="selected"
    v-bind="{ ...$attrs, 'aria-label': undefined }"
    class="as-orderable-list-box"
    @update:model-value="list.commit"
  >
    <div class="as-orderable-list-toolbar">
      <div class="as-orderable-list-search-wrap">
        <span class="as-orderable-list-search-icon i-as-search" aria-hidden="true" />
        <ListboxFilter
          v-model="search"
          class="as-orderable-list-search"
          :placeholder="t('UI_SEARCH_PLACEHOLDER')"
        />
      </div>
      <div class="as-orderable-list-toolbar-actions">
        <button type="button" class="as-orderable-list-toolbar-btn" @click="list.selectAll">
          {{ t("UI_SELECT_ALL") }}
        </button>
        <button type="button" class="as-orderable-list-toolbar-btn" @click="list.deselectAll">
          {{ t("UI_TABLE_NONE") }}
        </button>
      </div>
    </div>
    <ListboxContent
      class="as-orderable-list-items"
      :aria-label="$attrs['aria-label'] as string | undefined"
    >
      <ListboxItem
        v-for="(item, at) of shown"
        :key="item.value"
        :value="item.value"
        class="as-orderable-list-item group"
        :disabled="isDisabled(item.value)"
        :class="{
          'as-orderable-list-item-dragging': dragIndex === item.index,
          'as-orderable-list-item-disabled': dragIndex >= 0 && isDisabled(item.value),
        }"
      >
        <!-- drop indicator -->
        <div v-if="dropIndex === item.index" class="as-orderable-list-drop-indicator" />
        <div
          v-else-if="at === shown.length - 1 && dropIndex === item.index + 1"
          class="as-orderable-list-drop-indicator-end"
        />

        <div class="as-orderable-list-item-content">
          <!-- Without a click handler: WebKit gives a tap beside it to the nearest element with one. The
            click that ends a drag comes to no element. -->
          <span
            class="as-orderable-list-grip"
            :class="{ 'as-orderable-list-grip-disabled': isDisabled(item.value) }"
            aria-hidden="true"
            @pointerdown="list.onGripDown(item.index, $event)"
          >
            <span class="as-orderable-list-grip-icon" />
          </span>
          <div
            class="as-orderable-list-checkbox"
            :class="{ 'as-orderable-list-checkbox-disabled': isDisabled(item.value) }"
          >
            <ListboxItemIndicator class="as-orderable-list-check-icon" aria-hidden="true" />
          </div>

          <div class="as-orderable-list-item-body">
            <slot name="label" :item="item.data" :label="item.label" :value="item.value">
              <span class="as-orderable-list-item-label">{{ item.label }}</span>
            </slot>

            <slot
              name="item-extra"
              :item="item.data"
              :value="item.value"
              :selected="selected.includes(item.value)"
            />

            <div class="as-orderable-list-item-actions">
              <button
                type="button"
                :title="moveTitles.top"
                @click.stop="list.moveTo(item.index, 0)"
              >
                <span class="i-as-chevron-double-up" aria-hidden="true" />
              </button>
              <button
                type="button"
                :title="moveTitles.up"
                @click.stop="list.moveBy(item.index, -1)"
              >
                <span class="i-as-chevron-up" aria-hidden="true" />
              </button>
              <button
                type="button"
                :title="moveTitles.down"
                @click.stop="list.moveBy(item.index, 1)"
              >
                <span class="i-as-chevron-down" aria-hidden="true" />
              </button>
              <button
                type="button"
                :title="moveTitles.bottom"
                @click.stop="list.moveTo(item.index, items.length)"
              >
                <span class="i-as-chevron-double-down" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </ListboxItem>
    </ListboxContent>
  </ListboxRoot>
</template>
