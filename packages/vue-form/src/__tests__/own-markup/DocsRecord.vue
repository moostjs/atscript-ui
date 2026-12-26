<!-- The lines of docs/forms/own-ui-vue.md, as they stand there. -->
<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import { useAsField, useAsValueHelp } from "../../index";

const props = defineProps<{ field: FormFieldDef }>();

const { model, valueHelp, onBlur, position } = useAsField(() => props.field);
const { results, searchText, selectItem } = useAsValueHelp({
  info: valueHelp.value!,
  model,
  onBlur,
  position,
});
</script>

<template>
  <input v-model="searchText" type="search" />
  <button v-for="row in results" :key="String(row.code)" type="button" @click="selectItem(row)">
    {{ row.name }}
  </button>
</template>
