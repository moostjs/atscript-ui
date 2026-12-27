<script setup lang="ts" generic="T extends TAtscriptAnnotatedType">
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";

/** A form of a type of the shop, filled with `values`. */
const props = defineProps<{ type: T; values: object }>();

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(props.type);
Object.assign(formData, { value: props.values });
</script>

<template>
  <main class="shop-page">
    <AsForm :def="def" :form-data="formData" :types="types" hide-submit />
  </main>
</template>
