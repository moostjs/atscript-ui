<!-- The lines of docs/forms/own-ui-vue.md, as they stand there. -->
<script setup lang="ts">
import type { FormFieldDef } from "@atscript/ui";
import { useAsField, useAsNumber } from "../../index";

const props = defineProps<{ field: FormFieldDef }>();

type Amount = number | null | undefined;
const { model, emptiedValue, onBlur } = useAsField<Amount>(() => props.field);
const { displayValue, setFromInput } = useAsNumber({
  modelValue: () => model.value,
  onCommit: (value) => (model.value = value ?? (emptiedValue.value as Amount)),
});
</script>

<template>
  <input
    :value="displayValue"
    @change="setFromInput(($event.target as HTMLInputElement).value)"
    @blur="onBlur"
  />
</template>
