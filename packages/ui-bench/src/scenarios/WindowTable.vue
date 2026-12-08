<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import {
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  type ColumnMenuConfig,
  type ReactiveTableState,
} from "@atscript/vue-table";
import { TABLE_URL } from "../data";

// Same wiring as the demo's table page: default cell types, the full column
// menu, a row key, `select="multi"` and the row-actions column.
const emit = defineEmits<{ ready: [state: ReactiveTableState] }>();

const types = createDefaultCellTypes();
const columnMenu: ColumnMenuConfig = { sort: true, filters: true, hide: true, resetWidth: true };
const rowValueFn = (row: Record<string, unknown>) => row.id;

const root = useTemplateRef<{ state: ReactiveTableState }>("root");
onMounted(() => {
  if (root.value) emit("ready", root.value.state);
});
</script>

<template>
  <div class="bench-page">
    <AsTableRoot
      ref="root"
      :url="TABLE_URL"
      :types="types"
      :row-value-fn="rowValueFn"
      class="flex flex-col min-h-0 min-w-0"
    >
      <div
        data-testid="table-wrap"
        class="relative flex flex-col min-h-0 min-w-0 border-1 rounded-r2 layer-0 overflow-hidden"
        style="height: 600px"
      >
        <AsWindowTable select="multi" row-actions-column="last" :column-menu="columnMenu" />
      </div>
    </AsTableRoot>
  </div>
</template>
