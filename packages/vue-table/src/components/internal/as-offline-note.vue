<script setup lang="ts">
import {
  giveFocusBack,
  OFFLINE_RETRY_TEXTS,
  offlineRetry,
  retryNow,
} from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { computed, onBeforeUnmount, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";

/**
 * "Offline, data from 14:05", and a button that asks the server at once: above the first of the parts
 * of a page that show the same table.
 */
const props = defineProps<{ note: string }>();
const { t } = useAsTexts();

const retry = computed(offlineRetry);
const retryText = computed(() => t(OFFLINE_RETRY_TEXTS[retry.value]));

// A screen reader hears only of what changes in an element that is there.
const said = ref("");
onMounted(() => (said.value = props.note));
watch(
  () => props.note,
  (note) => (said.value = note),
);
watch(retry, (now) => {
  if (now !== "ready") said.value = retryText.value;
});

// The server is back: the note goes, and the focus is not to fall to the page.
const root = useTemplateRef<HTMLElement>("root");
let around: HTMLElement | null = null;
onBeforeUnmount(() => {
  if (root.value?.contains(document.activeElement)) around = root.value.parentElement;
});
onUnmounted(() => {
  if (around?.isConnected) giveFocusBack(around);
});
</script>

<template>
  <div ref="root" class="as-offline-note">
    <span class="as-offline-note-icon i-as-offline" aria-hidden="true" />
    <span aria-hidden="true">{{ note }}</span>
    <button
      type="button"
      class="as-offline-note-btn"
      :aria-disabled="retry !== 'ready' || undefined"
      @click="retryNow()"
    >
      {{ retryText }}
    </button>
    <span class="as-sr-only" role="status">{{ said }}</span>
  </div>
</template>
