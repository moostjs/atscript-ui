<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { shimmerDelay } from "@atscript/ui-core/table";
import { computed } from "vue";
import { ROW_POOL_CELL_STYLE } from "../../utils/row-pool";

const props = defineProps<{
  columns: ColumnDef[];
  rowHeight: number;
  /** When the parent renders a select column, render a leading empty <td>. */
  hasSelect?: boolean;
  /** Whether the trailing filler `<td>` renders (off when a fill column takes the spare width). */
  withFiller?: boolean;
  /**
   * When the loadRange request for this row's block errored. Renders the
   * same `<tr>` structure (so the table-fixed column layout stays stable)
   * but drops the shimmer animation — failed rows shouldn't pretend to be
   * still loading.
   */
  errored?: boolean;
  /** Why, for the first of these rows. */
  note?: string;
}>();

// Re-evaluates when `errored` flips so a retry (errored→ok) moves with the others again.
const animationDelay = computed(() => (props.errored ? undefined : shimmerDelay()));
</script>

<template>
  <tr
    :class="errored ? 'as-window-empty-row' : 'as-window-skeleton-row'"
    :style="{ height: `${rowHeight}px`, animationDelay }"
  >
    <td v-if="hasSelect" class="as-window-skeleton-cell" :style="ROW_POOL_CELL_STYLE" />
    <td
      v-for="(col, i) in columns"
      :key="col.path"
      class="as-window-skeleton-cell"
      :style="ROW_POOL_CELL_STYLE"
    >
      <span v-if="note && i === 0" class="as-window-empty-note">{{ note }}</span>
    </td>
    <!-- Stretch filler cell — mirrors the data row's `<td class="as-td-filler" />`
         so the skeleton spans the full table width including the trailing
         expander column. Without this, table-fixed layout would leave the
         filler column blank on skeleton rows. -->
    <td v-if="withFiller" class="as-td-filler" :style="ROW_POOL_CELL_STYLE" />
  </tr>
</template>
