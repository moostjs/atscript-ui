<script setup lang="ts">
import {
  optDescription,
  optKey,
  optLabel,
  optionValue,
  type TFormEntryOptions,
} from "@atscript/ui";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";

const props = defineProps<TAsComponentProps>();

// Read-only: a native radio ignores `readonly` — a click or an arrow key still checks
// another option. Every option but the checked one is disabled, so none can be checked;
// the checked radio stays focusable and is submitted with a native form.
function locked(opt: TFormEntryOptions): boolean {
  if (props.disabled) return true;
  if (!props.readonly) return false;
  const value = props.model.value;
  return value === undefined || value === null || optKey(opt) !== String(value);
}
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="as-radio-field" :hide-empty-placeholder="true">
    <template #header="{ inputId }">
      <span :id="inputId" class="as-field-label">{{ label }}</span>
    </template>
    <template #default="{ inputId }">
      <div
        class="as-radio-group"
        role="radiogroup"
        :aria-labelledby="inputId"
        :aria-required="required || undefined"
        :aria-readonly="readonly || undefined"
        :aria-invalid="!!error || undefined"
        :aria-describedby="ariaDescribedBy"
      >
        <label v-for="(opt, i) in options" :key="`${i}:${optKey(opt)}`">
          <input
            type="radio"
            :value="optionValue(opt)"
            v-model="model.value"
            @change="onBlur"
            @blur="onBlur"
            :name="path"
            :disabled="locked(opt)"
            :aria-labelledby="optDescription(opt) && `${inputId}-${i}-label`"
            :aria-describedby="optDescription(opt) && `${inputId}-${i}-desc`"
          />
          <!-- Inside the label, so a click on the sentence chooses the option; the name of the
               radio is the first span alone. -->
          <template v-if="optDescription(opt)">
            <span :id="`${inputId}-${i}-label`">{{ optLabel(opt) }}</span>
            <span :id="`${inputId}-${i}-desc`" class="as-radio-description">{{
              optDescription(opt)
            }}</span>
          </template>
          <template v-else>{{ optLabel(opt) }}</template>
        </label>
      </div>
    </template>
  </AsFieldShell>
</template>
