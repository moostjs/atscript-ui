<script setup lang="ts">
import { computed } from "vue";
import { optKey, optLabel } from "@atscript/ui";
import type { TAsComponentProps } from "../types";
import { useAsTriStateCheckbox } from "../../composables/use-as-tri-state-checkbox";
import AsFieldShell from "./as-field-shell.vue";
import AsOptionalClear from "../internal/as-optional-clear.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { isTriState } from "../../composables/_shape";

const props = defineProps<TAsComponentProps<boolean | undefined>>();

const triState = computed(() => isTriState(props));
// A business optional checkbox is a plain one: unset reads unchecked, never indeterminate;
// a click writes `true` / `false`.
const { checked, indeterminate, inputRef, onChange } = useAsTriStateCheckbox({
  modelValue: () =>
    props.optional && !triState.value ? (props.model.value ?? false) : props.model.value,
  onCommit: (v) => {
    props.model.value = v;
  },
});

const { t } = useAsTexts();

// Read-only: the value reads as its label (`@ui.literalLabel`, Yes / No by default) —
// a native checkbox ignores `readonly` and would still toggle.
const valueLabel = computed(() => {
  const value = props.model.value;
  if (typeof value !== "boolean") return "";
  const key = value ? "true" : "false";
  const option = props.options?.find((o) => optKey(o) === key);
  return option === undefined ? t(value ? "UI_YES" : "UI_NO") : optLabel(option);
});
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="as-checkbox-field" :chromeless="true">
    <template #default="{ inputId }">
      <div class="as-checkbox-row">
        <template v-if="readonly">
          <span :id="`${inputId}-label`" class="as-field-label">{{ label }}</span>
          <span
            :id="inputId"
            class="as-checkbox-value"
            role="group"
            :aria-labelledby="`${inputId}-label`"
            :aria-describedby="ariaDescribedBy"
          >
            {{ valueLabel }}
          </span>
        </template>
        <label
          v-else
          :for="inputId"
          class="as-field-label"
          :class="{ 'as-checkbox-indeterminate': indeterminate }"
        >
          <input
            ref="inputRef"
            :id="inputId"
            type="checkbox"
            :checked="checked"
            @change="onChange"
            @blur="onBlur"
            :name="name"
            :disabled="disabled"
            :aria-invalid="!!error || undefined"
            :aria-describedby="ariaDescribedBy"
          />
          {{ label }}
        </label>
        <!-- Treat both undefined and null as 'unset' — DB-roundtripped null otherwise renders as "set". -->
        <AsOptionalClear
          v-if="triState && !readonly && !disabled && model.value != null"
          @clear="onToggleOptional?.(false)"
        />
      </div>
    </template>
    <template #after-input="{ descId }">
      <div v-if="description" :id="descId" class="as-field-description">{{ description }}</div>
    </template>
  </AsFieldShell>
</template>
