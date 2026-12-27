<script setup lang="ts">
import { onMounted, ref } from "vue";

/** "Offline, data from 14:05": above the first of the parts of a page that show the same table. */
defineProps<{ note: string }>();

// A screen reader hears only of what changes in an element that is there.
const isThere = ref(false);
onMounted(() => (isThere.value = true));
</script>

<template>
  <div class="as-offline-note">
    <span class="as-offline-note-icon i-as-offline" aria-hidden="true" />
    <span aria-hidden="true">{{ note }}</span>
    <span class="as-sr-only" role="status">{{ isThere ? note : "" }}</span>
  </div>
</template>
