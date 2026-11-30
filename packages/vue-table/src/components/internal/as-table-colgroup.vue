<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import type { ColumnWidthsMap } from "@atscript/ui-table";
import { columnWidthStyle } from "../../composables/use-column-header-drag-resize";

defineProps<{
  columns: ColumnDef[];
  columnWidths: ColumnWidthsMap;
  /** Whether the leading select placeholder `<col>` renders. */
  hasSelect: boolean;
  /** Whether the trailing filler `<col>` renders. */
  withFiller: boolean;
  /** The `@ui.table.fill` column — its `<col>` gets no width (see `useFillColumn`). */
  fillPath?: string;
}>();
</script>

<template>
  <!--
    `<colgroup>` carries column widths independently of the header so widths
    survive when `<thead>` is omitted (`headless`). Col order MUST match the
    body `<td>` order exactly: select col (when `hasSelect`), data columns,
    then the filler col (when `withFiller`).
  -->
  <colgroup>
    <!-- Placeholder for the leading select column. No width — `as-td-select`
         self-sizes (`w-[4em]`); the col exists only for positional alignment. -->
    <col v-if="hasSelect" class="as-col-select" />
    <col
      v-for="col in columns"
      :key="col.path"
      :data-column-path="col.path"
      :style="columnWidthStyle(columnWidths, col, fillPath)"
    />
    <!-- Trailing filler col; absorbs leftover space, no width. Not rendered
         when a fill column takes that space. -->
    <col v-if="withFiller" class="as-col-filler" />
  </colgroup>
</template>
