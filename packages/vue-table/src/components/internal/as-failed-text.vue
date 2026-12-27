<script setup lang="ts">
import { isOfflineError } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed } from "vue";

/** Why there are no numbers, and a button that asks again. */
const props = defineProps<{
  error: Error;
  /** What it says unless there is no connection. */
  text: string;
  /** Nothing can ask again. */
  isFinal?: boolean;
}>();
defineEmits<{ retry: [event: MouseEvent] }>();
const { t } = useAsTexts();
const isOffline = computed(() => isOfflineError(props.error));
</script>

<template>
  <span
    :class="
      isOffline ? 'as-offline-note-icon i-as-offline' : 'as-analytical-table-note-icon i-as-warning'
    "
    aria-hidden="true"
  />
  <span v-if="isOffline" class="as-analytical-table-note-text">{{ error.message }}</span>
  <span v-else class="as-analytical-table-note-text" :title="error.message">{{ text }}</span>
  <button
    v-if="!isFinal"
    type="button"
    class="as-analytical-table-note-btn"
    @click="$emit('retry', $event)"
  >
    {{ t("UI_GROUP_TRY_AGAIN") }}
  </button>
</template>
