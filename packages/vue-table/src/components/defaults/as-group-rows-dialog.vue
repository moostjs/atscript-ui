<script setup lang="ts">
import { computed, shallowRef, toValue, useTemplateRef, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import type { GroupRow } from "@atscript/ui-core/table";
import { rowsLabel, type SelectionQuery } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import AsTableRoot from "../as-table-root.vue";
import AsWindowTable from "../as-window-table.vue";

/**
 * The rows of a group of a table with totals, in a table of their own over the same endpoint, with
 * the columns and the order the table around it has. It has no address and no saved views.
 */
const props = defineProps<{
  /** The group; its path is the title. */
  row: GroupRow;
  /** What finds its rows: `filterOf(row)` of `useTableGroups`. */
  filter: SelectionQuery;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{
  /** The dialog is closing and about to give the focus back; `preventDefault()` to place it yourself. */
  closeAutoFocus: [event: Event];
}>();

const { t } = useAsTexts();
// Read before the table in here provides its own.
const { state, source, controls, types, components, formTypes, formComponents } = useTableContext();
if (!source) {
  throw new Error("[atscript-ui] <AsGroupRowsDialog> needs a table over a URL around it.");
}

/** What the table in here starts with, as the one around it is at each opening. */
const tableProps = () => ({
  url: source.url,
  metaKey: source.metaKey,
  clientFactory: state.clientFactory,
  displayColumns: source.displayColumns ? [...source.displayColumns] : undefined,
  alwaysSelected: toValue(source.alwaysSelected),
  weekStart: toValue(source.weekStart),
  forceSorters: state.forceSorters.value,
  columnNames: [...state.columnNames.value],
  columnWidths: { ...state.columnWidths.value },
  sorters: [...state.sorters.value],
  controls,
  types,
  components,
  formTypes,
  formComponents,
});
const table = shallowRef(tableProps());
watch(open, (isOpen) => {
  if (isOpen) table.value = tableProps();
});

const inner = useTemplateRef("inner");
const count = computed(() => {
  const rows = inner.value?.state;
  return rows && !rows.loading.value && rows.totalCountKnown.value && !rows.queryError.value
    ? rowsLabel(rows.totalCount.value, t)
    : "\u00A0";
});

// "Clear filters" clears the search of a table too; here it is a part of what the group is.
watch(
  () => inner.value?.state.searchTerm.value,
  (term) => {
    const { search = "" } = props.filter;
    if (term !== undefined && term !== search) inner.value!.state.searchTerm.value = search;
  },
  { flush: "sync" },
);
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="as-group-rows-dialog-overlay" />
      <DialogContent
        class="as-group-rows-dialog-content"
        @close-auto-focus="emit('closeAutoFocus', $event)"
      >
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
          <AsTableRoot
            ref="inner"
            :key="row.key"
            v-bind="table"
            :force-filters="filter.filter"
            :search-term="filter.search"
          >
            <AsWindowTable />
          </AsTableRoot>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
