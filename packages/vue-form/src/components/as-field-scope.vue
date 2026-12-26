<script setup lang="ts">
import { provideFieldPosition, type AsFieldScopeProps } from "../composables/field-position";

/**
 * Puts what is inside it below a field: the paths of the fields there start with the path of
 * that one. It draws no element. `<AsField>` does the same for its component; you need it around
 * the fields of an object, an array, a tuple or a union drawn with `useAsField` alone.
 */
const props = defineProps<AsFieldScopeProps>();
provideFieldPosition(props);
</script>

<template>
  <slot />
</template>
