<script setup lang="ts">
import { isObjectField, type FormFieldDef } from "@atscript/ui";
import { AsFieldScope, useAsField, useAsFocusFirstAfter, useAsVisibleFields } from "../../index";
import OwnField from "./OwnField.vue";

const props = defineProps<{ field: FormFieldDef; index?: number }>();
const { title, hidden, error, position, model, optional, onToggleOptional, path, isDirty } =
  useAsField(() => props.field);
const fields = useAsVisibleFields(
  () => (isObjectField(props.field) ? props.field.objectDef.fields : []),
  { position },
);
const focus = useAsFocusFirstAfter();
function toggle() {
  const isOff = model.value == null;
  if (isOff) focus.runAndFocusNew(() => onToggleOptional.value?.(true));
  else onToggleOptional.value?.(false);
}
</script>

<template>
  <fieldset
    v-if="!hidden"
    :ref="focus.rootRef"
    :data-path="path"
    :data-dirty="isDirty"
    :data-error="error"
  >
    <legend>{{ title }} {{ index !== undefined ? index + 1 : "" }}</legend>
    <button v-if="optional" type="button" @click="toggle">
      {{ model == null ? "Add" : "Unset" }}
    </button>
    <AsFieldScope v-if="model != null" :position="position">
      <OwnField v-for="inner in fields" :key="inner.path" :field="inner" />
    </AsFieldScope>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
