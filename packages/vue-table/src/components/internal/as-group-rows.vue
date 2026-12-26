<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { DialogClose, DialogDescription, DialogTitle } from "reka-ui";
import type { GroupRow } from "@atscript/ui-core/table";
import { rowsLabel, type SelectionQuery } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useAsGroupRowsTable } from "../../composables/use-as-group-rows-table";
import AsTableRoot from "../as-table-root.vue";
import AsWindowTable from "../as-window-table.vue";

/** What is in `<AsGroupRowsDialog>` while it is open. */
const props = defineProps<{ row: GroupRow; filter: SelectionQuery }>();

const { t } = useAsTexts();
const table = useAsGroupRowsTable(() => props.filter);
const inner = useTemplateRef("inner");
/** How many rows there are; the line stays as high until that is known. */
const count = computed(() => {
  const rows = inner.value?.state;
  return rows && !rows.loading.value && rows.totalCountKnown.value && !rows.queryError.value
    ? rowsLabel(rows.totalCount.value, t)
    : "\u00A0";
});
</script>

<template>
  <div class="as-group-rows-dialog-header">
    <div class="as-group-rows-dialog-titles">
      <DialogTitle class="as-group-rows-dialog-title">{{ row.pathText }}</DialogTitle>
      <DialogDescription class="as-group-rows-dialog-sub">{{ count }}</DialogDescription>
    </div>
    <DialogClose class="as-group-rows-dialog-close" :aria-label="t('UI_CLOSE')">
      <span class="i-as-close" aria-hidden="true" />
    </DialogClose>
  </div>
  <div class="as-group-rows-dialog-body">
    <AsTableRoot ref="inner" v-bind="table">
      <AsWindowTable />
    </AsTableRoot>
  </div>
</template>
