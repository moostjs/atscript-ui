<script setup lang="ts">
import type { TotalInfo } from "@atscript/ui-core/table";

/** The label of a total, which can be cut, and its function unless it is the usual one. */
defineProps<{ total: Pick<TotalInfo, "label" | "fn"> }>();
</script>

<template>
  <span class="as-th-label-name" data-as-name>{{ total.label }}</span
  ><template v-if="total.fn">{{ " " }}<span class="as-th-label-fn">{{ total.fn }}</span></template>
</template>
