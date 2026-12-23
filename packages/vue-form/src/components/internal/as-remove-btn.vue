<script setup lang="ts">
import { ignoreHeldEnter } from "@atscript/ui-core/form";
import { useAsTexts } from "../../composables/use-as-locale";

/** Removes a row of an array; `label`: its `@ui.array.remove.label`. */
defineProps<{ label?: string; canRemove?: boolean }>();
const { t } = useAsTexts();
</script>

<template>
  <button
    type="button"
    class="as-field-remove-btn"
    :disabled="!canRemove"
    :aria-label="label || t('UI_REMOVE')"
    :title="label || t('UI_REMOVE')"
    @keydown="ignoreHeldEnter"
  >
    <span class="as-field-remove-btn-icon" aria-hidden="true" />
  </button>
</template>
