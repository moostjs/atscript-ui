<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { useAsTexts, useUiLocaleKey } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import AsFilterFieldBody from "../internal/as-filter-field-body.vue";

const props = defineProps<{
  column: ColumnDef;
}>();

// The body is rebuilt per UI locale (its key): its dictionary, distinct values
// and texts follow a switch — of `provideAsLocale` or of `setUiLocale`.
const locale = useUiLocaleKey(useAsTexts());
// ...and per picker: a declined dictionary turns it to the next one or to free text, a
// `select`-typed dictionary column to its values' checklist once they load.
const { state } = useTableContext();
const mode = computed(() => state.valuePickers.mode(props.column));
</script>

<template>
  <AsFilterFieldBody :key="`${locale ?? ''}|${mode ?? ''}`" :column="column" />
</template>
