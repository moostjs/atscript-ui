<script setup lang="ts">
import type { TAsComponentProps } from "@atscript/vue-form";

// The Vue compiler reads the type's file through the exports map, to know the props.
const props = defineProps<TAsComponentProps<number>>();
</script>

<template>
  <p>{{ "*".repeat(props.model?.value ?? 0) }}</p>
</template>
