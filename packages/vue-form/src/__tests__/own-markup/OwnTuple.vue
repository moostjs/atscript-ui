<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import { AsFieldScope, useAsField, useAsTuple } from "../../index";
import OwnField from "./OwnField.vue";

const props = defineProps<{ field: FormFieldDef; index?: number }>();
const { title, hidden, error, position, path, isDirty } = useAsField(() => props.field);
const { itemFields } = useAsTuple(() => props.field, { position });
</script>

<template>
  <fieldset v-if="!hidden" :data-path="path" :data-dirty="isDirty" :data-error="error">
    <legend>{{ title }}</legend>
    <AsFieldScope :position="position">
      <OwnField v-for="(inner, at) in itemFields" :key="inner.path" :field="inner" :index="at" />
    </AsFieldScope>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
