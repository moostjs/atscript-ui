<!-- The lines of docs/forms/own-ui-vue.md, as they stand there. -->
<script setup lang="ts">
import { fieldOf } from "@atscript/ui";
import { nextTick, useTemplateRef } from "vue";
import { createAsFormDef, useAsForm } from "../../index";
import { SettingsForm } from "../fixtures/own-markup.as";
import OwnText from "./OwnText.vue";

const emit = defineEmits<{ save: [order: SettingsForm] }>();
const { def, formData } = createAsFormDef(SettingsForm);

const root = useTemplateRef<HTMLFormElement>("root");
const { onSubmit, formError, hiddenErrors, remountKey } = useAsForm({
  def: () => def,
  formData: () => formData,
  emits: { submit: (order) => emit("save", order), error: focusFirstError },
});

async function focusFirstError() {
  await nextTick(); // the errors are on the page now
  root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
</script>

<template>
  <form ref="root" :key="remountKey" @submit.prevent="onSubmit">
    <OwnText :field="fieldOf(def, 'first')" />
    <OwnText :field="fieldOf(def, 'second')" />
    <p v-if="formError || hiddenErrors.length" role="alert">{{ formError }}</p>
    <button type="submit">Save</button>
  </form>
</template>
