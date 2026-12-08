<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import {
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  type ColumnMenuConfig,
  type ReactiveTableState,
} from "@atscript/vue-table";
import { PAGE_SIZE, TABLE_URL } from "../data";

// All `PAGE_SIZE` rows of a page render: no `virtual-row-height`.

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
      :limit="PAGE_SIZE"
      :row-value-fn="rowValueFn"
      class="flex flex-col min-h-0 min-w-0"
    >
      <div
        data-testid="table-wrap"
        class="relative flex flex-col min-h-0 min-w-0 border-1 rounded-r2 layer-0 overflow-hidden"
        style="height: 600px"
      >
        <AsTable select="multi" row-actions-column="last" :column-menu="columnMenu" sticky-header />
      </div>
    </AsTableRoot>
  </div>
</template>
