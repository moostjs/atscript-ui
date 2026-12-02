<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useCellText } from "../../composables/use-cell-text";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
// The table's one cell text (`useCellText`): option labels, a code with its text,
// anything else formatted by type.
const { cellText } = useCellText();
</script>

<template>
  <td :class="{ 'as-cell-number': props.column.type === 'number' }">
    {{ cellText(props.row, props.column) }}
  </td>
</template>
