<script setup lang="ts">
import { onScopeDispose } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import type { ClientLike } from "@atscript/db-client";
import { createFilterValueHelp } from "@atscript/ui-core/table";
import {
  provideTableContext,
  useTableContext,
  useTableEnv,
} from "../../composables/use-table-state";
import AsValueHelpTable from "./as-value-help-table.vue";

const props = defineProps<{
  column: ColumnDef;
}>();

const model = defineModel<FilterCondition[]>({ default: () => [] });

// The table this dialog belongs to — read before the inner state is provided below.
const outer = useTableContext().state;
// A dictionary's picker is a full inner table, built by `AsValueHelpTable` (its host references
// apply in forms only); options and distinct values are one value column.
const picker = createFilterValueHelp(props.column, model, outer, useTableEnv());
onScopeDispose(picker.start());
const { info, paste, pasteNote } = picker;
// Handed to the dictionary table as the ref itself (a template unwraps a top-level ref).
const selection = { ref: picker.selection };
const innerState = picker.table?.state;
if (innerState) provideTableContext({ state: innerState, client: {} as ClientLike, controls: {} });
</script>

<template>
  <AsValueHelpTable
    v-if="info"
    select="multi"
    :info="info"
    :selection="selection.ref"
    :paste="paste"
    :note="pasteNote"
  />
  <AsValueHelpTable v-else-if="innerState" select="multi" :paste="paste" :note="pasteNote" />
</template>
