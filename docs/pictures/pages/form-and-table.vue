<script setup lang="ts">
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

/** The form and the table of one type, side by side. */
const { type, url, values, columns } = defineProps<{
  type: TAtscriptAnnotatedType;
  url: string;
  values?: object;
  columns?: string[];
}>();

const types = createDefaultTypes();
const cellTypes = createDefaultCellTypes();
const { def, formData } = createAsFormDef(type);
Object.assign(formData.value as object, values);
</script>

<template>
  <main class="shop-split">
    <AsForm :def="def" :form-data="formData" :types="types" />
    <AsTableRoot
      :url="url"
      :types="cellTypes"
      :limit="6"
      :column-names="columns"
      :sorters="[{ field: 'due', direction: 'desc' }]"
    >
      <AsTable />
    </AsTableRoot>
  </main>
</template>
