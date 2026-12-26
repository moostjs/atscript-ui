<script setup lang="ts">
import { statusWords, type UiStatus } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";

/**
 * A word with the colour and the icon of a status: `<AsStatusBadge status="error">Overdue</AsStatusBadge>`.
 * Works anywhere on a page, with a table or without.
 */
defineProps<{
  status: UiStatus;
  /** Why it has this status: the tooltip, and what a screen reader says. */
  text?: string;
}>();

defineSlots<{
  /** The word. Default: `text`, else the name of the status. */
  default?: () => unknown;
}>();

const { t } = useAsTexts();
</script>

<template>
  <span class="as-status-badge" :data-as-status="status" :title="text">
    <span
      class="as-status-icon"
      :role="text && $slots.default ? 'img' : undefined"
      :aria-label="text && $slots.default ? text : undefined"
      :aria-hidden="text && $slots.default ? undefined : 'true'"
    /><slot>{{ statusWords({ status, text }, t) }}</slot>
  </span>
</template>
