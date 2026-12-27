<script setup lang="ts">
import { nextTick } from "vue";
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from "reka-ui";
import type { GroupLink, GroupRow, RowActionsColumnPlacement } from "@atscript/ui-core/table";
import type { SelectionQuery } from "@atscript/ui-table";
import AsGroupRows from "../internal/as-group-rows.vue";

/**
 * The rows of a group of a table with totals, in a table of their own over the same endpoint, with
 * the columns and the order the table around it has. It has no address and no saved views.
 */
defineProps<{
  /** The group; its path is the title. */
  row: GroupRow;
  /** What finds its rows: `filterOf(row)` of `useTableGroups`. */
  filter: SelectionQuery;
  /** To the page of the app with these rows, when the table names one. */
  link?: GroupLink;
  /** Where the actions of a row stand; without it there is no column for them. */
  rowActionsColumn?: RowActionsColumnPlacement;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{
  /** The dialog is closing and about to give the focus back; `preventDefault()` to place it yourself. */
  closeAutoFocus: [event: Event];
}>();

/** The rows have the focus, for the arrow keys; the dialog itself until they are there. */
function onOpenAutoFocus(event: Event) {
  event.preventDefault();
  const content = event.currentTarget as HTMLElement;
  content.focus({ preventScroll: true });
  void nextTick(() =>
    requestAnimationFrame(() =>
      content.querySelector<HTMLElement>("tbody[tabindex='0']")?.focus({ preventScroll: true }),
    ),
  );
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="as-group-rows-dialog-overlay" />
      <DialogContent
        class="as-group-rows-dialog-content"
        @open-auto-focus="onOpenAutoFocus"
        @close-auto-focus="emit('closeAutoFocus', $event)"
      >
        <AsGroupRows
          :key="row.key"
          :row="row"
          :filter="filter"
          :link="link"
          :row-actions-column="rowActionsColumn"
        />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
