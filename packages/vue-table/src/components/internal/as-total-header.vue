<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import type { TotalHeader } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import type { TVueTableActionInfo } from "../../types";
import AsActionReason from "./as-action-reason.vue";
import AsSortIcon from "./as-sort-icon.vue";

/**
 * The header of a total. Where the groups cannot be sorted by it, its button stays and a click tells
 * why, as that of an action which is not available. The classes of that menu:
 *   as-row-actions-menu
 *   as-row-actions-menu-item
 *   as-row-actions-menu-item-label
 *   as-row-actions-menu-item-reason
 */
const props = defineProps<{ total: TotalHeader }>();
const emit = defineEmits<{ sort: [] }>();
const { t } = useAsTexts();

const reason = useTemplateRef<InstanceType<typeof AsActionReason>>("reason");
const why = computed(() => {
  const { key, text, reason: disabledReason } = props.total;
  if (!disabledReason) return undefined;
  const label = t("UI_GROUP_SORT_BY", { field: text });
  return { name: key, label, disabledReason, processor: "custom" } as TVueTableActionInfo;
});
const reasonAttrs = computed(() => {
  if (!why.value) return undefined;
  const text = `${props.total.text}, ${why.value.disabledReason}`;
  return {
    "aria-disabled": true,
    "aria-label": text,
    title: text,
    "aria-haspopup": "menu" as const,
    "aria-expanded": reason.value?.open ?? false,
  };
});

function onClick(event: MouseEvent) {
  if (reason.value) reason.value.toggle(event);
  else emit("sort");
}
</script>

<template>
  <button
    type="button"
    class="as-th-btn as-th-btn-number"
    :class="{ 'as-th-btn-disabled': why }"
    v-bind="reasonAttrs"
    @click="onClick"
  >
    <span class="as-th-label"
      >{{ total.label }} <span v-if="total.fn" class="as-th-label-fn">{{ total.fn }}</span></span
    >
    <AsSortIcon :direction="total.direction" />
  </button>
  <AsActionReason v-if="why" ref="reason" :action="why" prefix="as-row-actions" />
</template>
