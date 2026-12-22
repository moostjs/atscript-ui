<script setup lang="ts">
import { ref, watch } from "vue";
import type { ColumnDef } from "@atscript/ui";
import {
  pickedConditions,
  pickedValues,
  sameColumnSet,
  type FilterCondition,
} from "@atscript/ui-table";
import type { ClientLike } from "@atscript/db-client";
import type { ReactiveTableState } from "../../types";
import {
  createStaticTableState,
  provideTableContext,
  useTableContext,
} from "../../composables/use-table-state";
import { optionRows, valueColumn } from "../../composables/use-value-pickers";
import AsValueHelpTable from "./as-value-help-table.vue";
import { useAsTexts } from "@atscript/vue-form/locale";

const props = defineProps<{
  column: ColumnDef;
}>();
const { t } = useAsTexts();

const model = defineModel<FilterCondition[]>({ default: () => [] });

// The table this dialog belongs to — read before the inner state is provided below.
const outer = useTableContext().state;
// Its picker (`state.valuePickers.mode`): a dictionary's is a full inner table, built by
// `AsValueHelpTable` (its host references apply in forms only); options and distinct
// values are one value column — distinct values page and search on the server.
const mode = outer.valuePickers.mode(props.column);
const info = mode === "dictionary" ? props.column.valueHelpInfo : undefined;

// Single backing ref, handed to the table state —
// `state.selectedRows === selectionRef` for the dialog's lifetime, so user
// toggles flow into this ref directly. The dialog writes `model` too (a chip's
// remove, "Clear all"): the two are kept the same below.
const selectionRef = ref<unknown[]>(pickedValues(props.column, model.value));
// Handed to the dictionary table as the ref itself (a template unwraps a top-level ref).
const selection = { ref: selectionRef };
const valueSelection = {
  rowValueFn: (row: Record<string, unknown>) => row.__value,
  selectedRows: selectionRef,
};

let innerState: ReactiveTableState | undefined;
if (mode === "distinct") {
  const fetchPage = outer.valuePickers.distinctPager(props.column);
  innerState = createStaticTableState({
    rows: [],
    columns: [valueColumn(false, t)],
    searchPaths: ["__label"],
    // one page = one window block (100), so a follow-up block is the next page
    limit: 100,
    selection: valueSelection,
    remote: ({ searchTerm }, page, size) => fetchPage(searchTerm, page, size),
  }).state;
} else if (mode === "options") {
  innerState = createStaticTableState({
    rows: optionRows(props.column),
    columns: [valueColumn(true, t)],
    searchPaths: ["__label"],
    selection: valueSelection,
  }).state;
}
// The options and distinct pickers render their in-memory state through the same table.
if (innerState) provideTableContext({ state: innerState, client: {} as ClientLike, controls: {} });

const sameAsModel = () =>
  sameColumnSet(pickedValues(props.column, model.value), selectionRef.value);
watch(selectionRef, (v) => {
  if (!sameAsModel()) model.value = pickedConditions(v);
});
watch(model, (conditions) => {
  if (!sameAsModel()) selectionRef.value = pickedValues(props.column, conditions);
});
</script>

<template>
  <AsValueHelpTable v-if="info" select="multi" :info="info" :selection="selection.ref" />
  <AsValueHelpTable v-else-if="innerState" select="multi" />
</template>
