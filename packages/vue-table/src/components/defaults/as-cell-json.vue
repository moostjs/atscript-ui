<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { getCellValue } from "@atscript/ui-table";
import AsCellUnion from "./as-cell-union.vue";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

// The value may be a list all the same: the union cell shows each shape its way.
const value = computed(() => getCellValue(props.row, props.column.path));
</script>

<template>
  <AsCellUnion v-if="value && typeof value === 'object'" :row="row" :column="column" />
  <td v-else />
</template>
