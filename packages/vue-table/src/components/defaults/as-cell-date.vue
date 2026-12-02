<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { cellDate, getCellValue } from "@atscript/ui-table";
import { useCellText } from "../../composables/use-cell-text";

// The text is the table's one cell text (`useCellText`: the cell locale and the table's
// zone); `title` always carries the absolute ISO so e2e tests can grep the canonical
// timestamp regardless of locale/timezone-dependent rendered text.
const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
const { cellText } = useCellText();

const title = computed(() => cellDate(getCellValue(props.row, props.column.path))?.toISOString());
</script>

<template>
  <td :title="title ?? ''">{{ cellText(props.row, props.column) }}</td>
</template>
