<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import { computed } from "vue";
import { useAsField } from "../../index";

type Text = string | null | undefined;
const props = defineProps<{ field: FormFieldDef; index?: number }>();
const own = useAsField<Text>(() => props.field);
const { model, emptiedValue, label, description, hint, error, required, hidden, inputId } = own;
const { type, attrs, placeholder, disabled, readonly, ariaDescribedBy, errorId, descId } = own;
const { onBlur, isDirty, path } = own;
const text = computed({
  get: () => model.value ?? "",
  set: (typed) => (model.value = typed || (emptiedValue.value as Text)),
});
</script>

<template>
  <p v-if="!hidden" :data-path="path" :data-dirty="isDirty" :data-error="error">
    <label :for="inputId">
      {{ label }} {{ index !== undefined ? index + 1 : "" }} {{ required ? "*" : "" }}
    </label>
    <input
      v-bind="attrs"
      :id="inputId"
      v-model="text"
      :type="type"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :aria-required="required || undefined"
      :aria-invalid="!!error || undefined"
      :aria-describedby="ariaDescribedBy"
      @blur="onBlur"
    />
    <em v-if="error" :id="errorId" role="alert">{{ error }}</em>
    <small v-else-if="hint" :id="errorId">{{ hint }}</small>
    <small v-else-if="description" :id="descId">{{ description }}</small>
  </p>
</template>
