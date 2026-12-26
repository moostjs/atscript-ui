<script setup lang="ts">
import type { TotalInfo } from "@atscript/ui-core/table";

/** The label of a total, with its function unless it is the usual one. */
defineProps<{ total: Pick<TotalInfo, "label" | "fn"> }>();
</script>

<template>
  {{ total.label }} <span v-if="total.fn" class="as-th-label-fn">{{ total.fn }}</span>
</template>
