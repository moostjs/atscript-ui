<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { DialogClose, DialogDescription, DialogTitle } from "reka-ui";
import {
  roomOf,
  type GroupLink,
  type GroupRow,
  type RowActionsColumnPlacement,
} from "@atscript/ui-core/table";
import { rowsLabel, type SelectionQuery } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import { useAsGroupRowsTable } from "../../composables/use-as-group-rows-table";
import AsTableRoot from "../as-table-root.vue";
import AsWindowTable from "../as-window-table.vue";

/** What is in `<AsGroupRowsDialog>` while it is open. */
const props = defineProps<{
  row: GroupRow;
  filter: SelectionQuery;
  link?: GroupLink;
  /** How many there will be, where that is known. */
  rowCount?: number;
  rowActionsColumn?: RowActionsColumnPlacement;
}>();

const { t, locale } = useAsTexts();
const { controls } = useTableContext();
const table = useAsGroupRowsTable(() => props.filter);
const inner = useTemplateRef("inner");
/** How many rows there are; the line stays as high until that is known. */
const count = computed(() => {
  const rows = inner.value?.state;
  return rows && !rows.loading.value && rows.totalCountKnown.value && !rows.queryError.value
    ? rowsLabel(rows.totalCount.value, t, locale())
    : "\u00A0";
});
const maxRows = computed(() => {
  const rows = inner.value?.state;
  const isMessage =
    !!rows && !rows.loading.value && (!!rows.queryError.value || rows.totalCount.value === 0);
  return roomOf(props.rowCount, isMessage);
});
function openSettings({ currentTarget }: Event) {
  // Safari does not focus a button that is clicked, and the dialog gives the focus back.
  (currentTarget as HTMLElement).focus({ preventScroll: true });
  inner.value?.state.showConfigDialog("columns", ["columns", "sorters"]);
}
</script>

<template>
  <div class="as-group-rows-dialog-header">
    <div class="as-group-rows-dialog-titles">
      <DialogTitle class="as-group-rows-dialog-title">{{ row.pathText }}</DialogTitle>
      <DialogDescription class="as-group-rows-dialog-sub">{{ count }}</DialogDescription>
    </div>
    <div class="as-group-rows-dialog-actions">
      <a v-if="link" class="as-group-rows-dialog-link" :href="link.href" @click="link.follow">{{
        t("UI_GROUP_ROWS_PAGE")
      }}</a>
      <button
        v-if="controls.configDialog !== null"
        type="button"
        class="as-grouping-btn"
        :aria-label="t('UI_GROUP_ROWS_COLUMNS')"
        :title="t('UI_GROUP_ROWS_COLUMNS')"
        @click="openSettings"
      >
        <span class="as-grouping-btn-icon i-as-columns" aria-hidden="true" />
        <span class="as-grouping-btn-label as-grouping-btn-label-wide">{{
          t("UI_TABLE_COLUMNS")
        }}</span>
      </button>
      <DialogClose class="as-group-rows-dialog-close" :aria-label="t('UI_CLOSE')">
        <span class="i-as-close" aria-hidden="true" />
      </DialogClose>
    </div>
  </div>
  <div class="as-group-rows-dialog-body">
    <AsTableRoot ref="inner" v-bind="table">
      <AsWindowTable :max-rows="maxRows" :row-actions-column="rowActionsColumn" />
    </AsTableRoot>
  </div>
</template>
