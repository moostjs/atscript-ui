<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import type { TAsComponentProps } from "../types";
import { useAsTriStateCheckbox } from "../../composables/use-as-tri-state-checkbox";
import AsFieldShell from "./as-field-shell.vue";
import AsOptionalClear from "../internal/as-optional-clear.vue";
import { isTriState } from "@atscript/ui";
import { clearKeepingFocus } from "@atscript/ui-core/form";

const props = defineProps<TAsComponentProps<boolean | undefined>>();

const triState = computed(() => isTriState(props));
// A business optional checkbox is a plain one: unset reads unchecked, never indeterminate;
// a click writes `true` / `false`. Its `inputRef` binds to the `<input>` in the template.
const checkbox = useAsTriStateCheckbox({
  modelValue: () =>
    props.optional && !triState.value ? (props.model.value ?? false) : props.model.value,
  onCommit: (v) => {
    props.model.value = v;
  },
});
const { checked, indeterminate, onChange } = checkbox;
const rowRef = useTemplateRef<HTMLElement>("rowRef");

// Read-only: the value reads as its label (`displayText`: `@ui.literalLabel`, Yes / No by
// default) — a native checkbox ignores `readonly` and would still toggle.
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="as-checkbox-field" :chromeless="true">
    <template #default="{ inputId }">
      <div ref="rowRef" class="as-checkbox-row">
        <template v-if="readonly">
          <span :id="`${inputId}-label`" class="as-field-label">{{ label }}</span>
          <span
            :id="inputId"
            class="as-checkbox-value"
            role="group"
            :aria-labelledby="`${inputId}-label`"
            :aria-describedby="ariaDescribedBy"
          >
            {{ displayText() }}
          </span>
        </template>
        <label
          v-else
          :for="inputId"
          class="as-field-label"
          :class="{ 'as-checkbox-indeterminate': indeterminate }"
        >
          <input
            :ref="checkbox.inputRef"
            :id="inputId"
            type="checkbox"
            :checked="checked"
            @change="onChange"
            @blur="onBlur"
            :name="name"
            :disabled="disabled"
            :aria-required="required || undefined"
            :aria-invalid="!!error || undefined"
            :aria-describedby="ariaDescribedBy"
          />
          {{ label }}
        </label>
        <!-- Treat both undefined and null as 'unset' — DB-roundtripped null otherwise renders as "set". -->
        <AsOptionalClear
          v-if="triState && !readonly && !disabled && model.value != null"
          @clear="clearKeepingFocus(() => onToggleOptional?.(false), rowRef)"
        />
      </div>
    </template>
    <template #after-input="{ descId }">
      <div v-if="description" :id="descId" class="as-field-description">{{ description }}</div>
    </template>
  </AsFieldShell>
</template>
