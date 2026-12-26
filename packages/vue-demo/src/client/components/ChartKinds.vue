<script setup lang="ts" generic="T extends string">
/** Buttons to see a chart drawn in another way. */
defineProps<{ label: string; kinds: [value: T, text: string][] }>();
const kind = defineModel<T>({ required: true });
</script>

<template>
  <div class="as-sorter-segment" role="group" :aria-label="label">
    <button
      v-for="[value, text] of kinds"
      :key="value"
      type="button"
      class="as-chart-ref"
      :aria-pressed="kind === value"
      @click="kind = value"
    >
      {{ text }}
    </button>
  </div>
</template>
