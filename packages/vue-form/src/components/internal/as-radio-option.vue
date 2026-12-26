<script setup lang="ts">
import { optDescription, optLabel, optionValue, type TFormEntryOptions } from "@atscript/ui";

/**
 * One choice of `AsRadio`; `id` is what the ids of its texts begin with. The sentence is inside
 * the label, so a click on it chooses the option; the name of the radio is the label's text alone.
 */
defineProps<{
  option: TFormEntryOptions;
  id: string;
  name: string;
  disabled: boolean;
  onBlur: () => void;
}>();
const model = defineModel<unknown>({ required: true });
</script>

<template>
  <label>
    <input
      type="radio"
      :value="optionValue(option)"
      v-model="model"
      @change="onBlur"
      @blur="onBlur"
      :name="name"
      :disabled="disabled"
      :aria-labelledby="optDescription(option) && `${id}-label`"
      :aria-describedby="optDescription(option) && `${id}-desc`"
    />
    <template v-if="optDescription(option)">
      <span :id="`${id}-label`">{{ optLabel(option) }}</span>
      <span :id="`${id}-desc`" class="as-radio-description">{{ optDescription(option) }}</span>
    </template>
    <template v-else>{{ optLabel(option) }}</template>
  </label>
</template>
