<script setup lang="ts">
import {
  groupOptions,
  isTriState,
  listsDictionary,
  optKey,
  optLabel,
  optionValue,
} from "@atscript/ui";
import { computed } from "vue";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";

const props = defineProps<TAsComponentProps>();

// A dropdown listing a dictionary's values offers an empty option: choosing
// it empties the field as the picker's "×" does. So does a business optional dropdown — it
// has no unset × of its own. Any other lists its options, with the placeholder as a disabled
// option.
const offersEmpty =
  (!!props.field && listsDictionary(props.field)) || (!!props.optional && !isTriState(props));
// The empty option holds the field's `emptiedValue`; an unset value (absent or `null`)
// selects it, whichever of the two it is (`v-model` matches `null` and `undefined` apart).
const selected = computed({
  get: () => (offersEmpty && props.model.value == null ? props.emptiedValue : props.model.value),
  set: (v: unknown) => {
    props.model.value = v;
  },
});

// Read-only: a native `<select>` ignores `readonly` — it still opens and changes on a click
// or a key. The value reads as text (`displayText`: its option's label, a code with its
// dictionary text) in a read-only input, as the other read-only fields do; a hidden input
// submits the value with a native form, as the select would.
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <template v-if="readonly">
        <input
          :id="inputId"
          type="text"
          readonly
          :value="displayText()"
          :placeholder="placeholder"
          :disabled="disabled"
          :aria-required="required || undefined"
          :aria-invalid="!!error || undefined"
          :aria-describedby="ariaDescribedBy"
          :aria-label="!label ? name : undefined"
          @blur="onBlur"
        />
        <input
          v-if="name"
          type="hidden"
          :name="name"
          :value="model.value ?? ''"
          :disabled="disabled"
        />
      </template>
      <span v-else class="as-select-wrap">
        <select
          :id="inputId"
          v-model="selected"
          @change="onBlur"
          @blur="onBlur"
          :name="name"
          :disabled="disabled"
          :aria-required="required || undefined"
          :aria-invalid="!!error || undefined"
          :aria-describedby="ariaDescribedBy"
          :aria-label="!label ? name : undefined"
        >
          <option v-if="offersEmpty" :value="emptiedValue">{{ placeholder }}</option>
          <option v-else-if="placeholder" value="" disabled>{{ placeholder }}</option>
          <template v-for="(part, p) in groupOptions(options)" :key="p">
            <optgroup v-if="part.group" :label="part.group">
              <option
                v-for="(opt, i) in part.options"
                :key="`${i}:${optKey(opt)}`"
                :value="optionValue(opt)"
              >
                {{ optLabel(opt) }}
              </option>
            </optgroup>
            <template v-else>
              <option
                v-for="(opt, i) in part.options"
                :key="`${i}:${optKey(opt)}`"
                :value="optionValue(opt)"
              >
                {{ optLabel(opt) }}
              </option>
            </template>
          </template>
        </select>
        <span class="as-select-caret i-as-chevron-down" aria-hidden="true" />
      </span>
    </template>
  </AsFieldShell>
</template>
