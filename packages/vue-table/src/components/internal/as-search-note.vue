<script setup lang="ts">
import type { SearchNote } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";

/** In place of totals while the rows are searched: the sentence and its button, or a dash. */
defineProps<{ note: SearchNote }>();
defineEmits<{ clear: [] }>();
const { t } = useAsTexts();
</script>

<template>
  <template v-if="note === 'says'">
    <span class="as-analytical-table-note-text">{{ t("UI_GROUP_NO_SEARCH") }}</span>
    <button type="button" class="as-analytical-table-note-btn" @click="$emit('clear')">
      {{ t("UI_GROUP_CLEAR_SEARCH") }}
    </button>
  </template>
  <span v-else class="as-no-totals" :title="t('UI_GROUP_NO_SEARCH')">
    <span aria-hidden="true">–</span>
    <span class="as-sr-only">{{ t("UI_GROUP_NO_SEARCH") }}</span>
  </span>
</template>
