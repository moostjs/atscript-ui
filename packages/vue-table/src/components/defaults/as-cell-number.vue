<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useCellText } from "../../composables/use-cell-text";

// The text is the table's one cell text (`useCellText`): the number with the currency,
// unit and scale `resolveMeasurement` resolves, in the cell locale, and a code with its text.
const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
const { cellText } = useCellText();
</script>

<template>
  <td class="as-cell-number as-cell-decimal">{{ cellText(props.row, props.column) }}</td>
</template>
