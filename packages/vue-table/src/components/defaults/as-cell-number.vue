<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useCellText } from "../../composables/use-cell-text";

// The text is the table's one cell text (`useCellText`): money in its currency's
// fraction digits (CLDR, over a static `precisionScale`), else the scale and unit, in the
// cell locale — and a code with its text.
const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
const { cellText } = useCellText();
</script>

<template>
  <td class="as-cell-number as-cell-decimal">{{ cellText(props.row, props.column) }}</td>
</template>
