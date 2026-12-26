<script setup lang="ts">
import AsGroupingMenu from "./as-grouping-menu.vue";

/** The button in a header of a table with totals, and its menu. */
defineProps<{
  label: string;
  /** How the groups are sorted by it. */
  direction: "asc" | "desc" | undefined;
  /** Of a column of numbers: to the right, and a long name is cut. */
  isTotal?: boolean;
}>();
defineSlots<{
  label?: () => unknown;
  default: (props: { instead: (act: () => void) => void }) => unknown;
}>();
</script>

<template>
  <AsGroupingMenu :label="label">
    <template #button>
      <button type="button" class="as-th-btn" :class="{ 'as-th-btn-number': isTotal }">
        <span class="as-th-label" :class="{ 'as-th-label-total': isTotal }"
          ><slot name="label">{{ label }}</slot></span
        >
        <span class="as-th-indicators">
          <span
            v-if="direction"
            class="as-th-sort"
            :class="direction === 'asc' ? 'i-as-arrow-up' : 'i-as-arrow-down'"
            aria-hidden="true"
          />
          <span class="as-th-chevron i-as-chevron-down" aria-hidden="true" />
        </span>
      </button>
    </template>
    <template #default="{ instead }"><slot :instead="instead" /></template>
  </AsGroupingMenu>
</template>
