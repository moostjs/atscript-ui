<script setup lang="ts">
import { groupOptions, optKey, type TFormEntryOptions } from "@atscript/ui";
import type { TAsComponentProps } from "../types";
import AsRadioOption from "../internal/as-radio-option.vue";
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

const optionProps = (option: TFormEntryOptions, id: string) => ({
  option,
  id,
  // The path: radios of one name are one group, also in two rows of an array.
  name: props.path,
  disabled: locked(option),
  onBlur: props.onBlur,
});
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
        <template v-for="(part, p) in groupOptions(options)" :key="p">
          <div
            v-if="part.group"
            class="as-radio-section"
            role="group"
            :aria-labelledby="`${inputId}-${p}-group`"
          >
            <span :id="`${inputId}-${p}-group`" class="as-radio-heading">{{ part.group }}</span>
            <AsRadioOption
              v-for="(opt, i) in part.options"
              :key="`${i}:${optKey(opt)}`"
              v-model="model.value"
              v-bind="optionProps(opt, `${inputId}-${p}-${i}`)"
            />
          </div>
          <template v-else>
            <AsRadioOption
              v-for="(opt, i) in part.options"
              :key="`${i}:${optKey(opt)}`"
              v-model="model.value"
              v-bind="optionProps(opt, `${inputId}-${p}-${i}`)"
            />
          </template>
        </template>
      </div>
    </template>
  </AsFieldShell>
</template>
