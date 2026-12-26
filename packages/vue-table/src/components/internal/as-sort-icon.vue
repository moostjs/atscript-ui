<script setup lang="ts">
/** How a column of a table with totals is sorted; also on one that is not, as each can be. */
defineProps<{ direction: "asc" | "desc" | undefined }>();
</script>

<template>
  <span class="as-th-indicators">
    <span
      :class="
        direction
          ? ['as-th-sort', direction === 'asc' ? 'i-as-arrow-up' : 'i-as-arrow-down']
          : 'as-th-sort-idle i-as-sort'
      "
      aria-hidden="true"
    />
  </span>
</template>
