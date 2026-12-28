<script setup lang="ts">
import { onMounted, ref } from "vue";

/** "The server is busy, waiting…": in the first of the parts of a page that wait. */
const props = defineProps<{ note: string }>();

// A screen reader hears only of what changes in an element that is there.
const said = ref("");
onMounted(() => (said.value = props.note));
</script>

<template>
  <div class="as-busy-note">
    <span class="as-busy-note-icon i-as-clock" aria-hidden="true" />
    <span aria-hidden="true">{{ note }}</span>
    <span class="as-sr-only" role="status">{{ said }}</span>
  </div>
</template>
