<!-- A number, a decimal, a date, a checkbox or a choice. -->
<script setup lang="ts">
import { optKey, optLabel, optionValue, type FormFieldDef } from "@atscript/ui";
import {
  useAsDate,
  useAsDecimalInput,
  useAsField,
  useAsNumber,
  useAsTriStateCheckbox,
} from "../../index";

const props = defineProps<{ field: FormFieldDef; index?: number }>();
const own = useAsField<any>(() => props.field);
const { model, emptiedValue, label, error, hidden, inputId, type, disabled, readonly } = own;
const { onBlur, options, prefix, hint, isDirty, path, scale, precisionScale } = own;
const modelValue = () => model.value;
const onCommit = (value: unknown) => (model.value = value ?? emptiedValue.value);

const number = useAsNumber({ modelValue, onCommit });
const { displayValue: numberText } = number;
const { inputProps } = useAsDecimalInput({
  modelValue,
  onCommit,
  scale: () => scale.value,
  storageScale: () => precisionScale.value,
  onBlur,
});
const date = useAsDate({ modelValue, onCommit, kind: "date", prop: props.field.prop });
const { displayValue: dateText } = date;
const checkbox = useAsTriStateCheckbox({ modelValue, onCommit });
const { checked, onChange } = checkbox;
const textOf = (event: Event) => (event.target as HTMLInputElement).value;
function choose(event: Event) {
  const option = options.value?.find((one) => optKey(one) === textOf(event));
  model.value = option ? optionValue(option) : emptiedValue.value;
}
</script>

<template>
  <p v-if="!hidden" :data-path="path" :data-dirty="isDirty" :data-error="error">
    <label :for="inputId">{{ label }} {{ index !== undefined ? index + 1 : "" }}</label>
    <span v-if="prefix">{{ prefix }}</span>
    <input
      v-if="type === 'number'"
      :id="inputId"
      :value="numberText"
      :disabled="disabled"
      :readonly="readonly"
      @input="number.setFromInput(textOf($event))"
      @blur="onBlur"
    />
    <input v-else-if="type === 'decimal'" :id="inputId" type="text" v-bind="inputProps" />
    <input
      v-else-if="type === 'date'"
      :id="inputId"
      type="date"
      :value="dateText"
      @input="date.setFromInput(textOf($event))"
      @blur="onBlur"
    />
    <input
      v-else-if="type === 'checkbox'"
      :id="inputId"
      :ref="checkbox.inputRef"
      type="checkbox"
      :checked="checked"
      @change="onChange"
      @blur="onBlur"
    />
    <select v-else :id="inputId" :value="model" @change="choose" @blur="onBlur">
      <option value=""></option>
      <option v-for="one in options" :key="optKey(one)" :value="optKey(one)">
        {{ optLabel(one) }}
      </option>
    </select>
    <em v-if="error" role="alert">{{ error }}</em>
    <small v-else-if="hint">{{ hint }}</small>
  </p>
</template>
