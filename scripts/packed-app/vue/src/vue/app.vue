<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";
import { Contact } from "../contact.as";
import { columns, contact, rows } from "../data";
import Stars from "./stars.vue";

const types = createDefaultTypes();
const cellTypes = createDefaultCellTypes();
const { def, formData } = createAsFormDef(Contact);
formData.value = contact();
const submitted = (data: { name: string }) => console.log(`submitted ${data.name}`);
</script>

<template>
  <main>
    <AsForm
      :def="def"
      :form-data="formData"
      :types="types"
      :components="{ stars: Stars }"
      @submit="submitted"
    />
    <AsTableRoot :rows="rows" :columns="columns" :types="cellTypes">
      <AsTable />
    </AsTableRoot>
  </main>
</template>
