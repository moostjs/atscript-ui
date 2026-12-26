<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import OwnList from "./OwnList.vue";
import OwnObject from "./OwnObject.vue";
import OwnText from "./OwnText.vue";
import OwnTuple from "./OwnTuple.vue";
import OwnUnion from "./OwnUnion.vue";
import OwnValue from "./OwnValue.vue";

defineProps<{ field: FormFieldDef; index?: number }>();
const kinds: Record<string, unknown> = {
  text: OwnText,
  number: OwnValue,
  decimal: OwnValue,
  date: OwnValue,
  checkbox: OwnValue,
  select: OwnValue,
  object: OwnObject,
  array: OwnList,
  tuple: OwnTuple,
  union: OwnUnion,
};
</script>

<template>
  <component :is="kinds[field.type]" :field="field" :index="index" />
</template>
