<script setup lang="ts">
import type { FormDef } from "@atscript/ui";
import { nextTick, useTemplateRef } from "vue";
import { useAsForm } from "../../index";
import OwnField from "./OwnField.vue";

const props = defineProps<{
  def: FormDef;
  formData: { value: unknown };
  errors?: Record<string, string>;
}>();
const emit = defineEmits<{ submit: [data: unknown]; error: [errors: unknown] }>();
const root = useTemplateRef<HTMLFormElement>("root");
const form = useAsForm({
  def: () => props.def,
  formData: () => props.formData,
  errors: () => props.errors,
  trackChanges: () => true,
  emits: {
    submit: (data) => emit("submit", data),
    async error(errors) {
      emit("error", errors);
      await nextTick();
      root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
  },
});
const { onSubmit, formError, hiddenErrors, remountKey } = form;
defineExpose({ form });
</script>

<template>
  <form ref="root" novalidate @submit.prevent="onSubmit">
    <div :key="remountKey">
      <OwnField v-for="field in def.fields" :key="field.path" :field="field" />
    </div>
    <p v-if="formError || hiddenErrors.length" class="message" role="alert">
      {{ formError }}
      <template v-for="error in hiddenErrors" :key="error.path">
        {{ error.label }}: {{ error.message }}
      </template>
    </p>
    <button type="submit">Save</button>
  </form>
</template>
