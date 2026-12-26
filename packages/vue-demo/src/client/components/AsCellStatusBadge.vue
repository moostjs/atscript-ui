<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { AsStatusBadge, getCellValue, useCellText } from "@atscript/vue-table";
import { STATUSES } from "../domain/tables";

// Registered under both `status` (cell-type) and `status-badge` (named
// component): the two ways to a cell of the app's own. Orders do without it:
// their page has `cell-status`.
defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const { cellText } = useCellText();
const statusOf = (value: unknown) => STATUSES[String(value)] ?? "neutral";
</script>

<template>
  <td>
    <AsStatusBadge
      v-if="getCellValue(row, column.path)"
      :status="statusOf(getCellValue(row, column.path))"
    >
      {{ cellText(row, column) }}
    </AsStatusBadge>
  </td>
</template>
