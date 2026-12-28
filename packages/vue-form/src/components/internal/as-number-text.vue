<script setup lang="ts">
import { codeOf } from "@atscript/ui";
import { createFieldNumberInput, selectOnFocus } from "@atscript/ui-core/form";
import { computed, onScopeDispose } from "vue";
import { useLocaleOr } from "../../composables/use-as-locale";
import type { TAsComponentProps, TAsInputmodeProps } from "../types";

/**
 * A number in one text input, written as the locale does: a JS number, or the
 * exact text of a `decimal` or a `long`, by what the field stores.
 */
const props = defineProps<
  TAsComponentProps &
    TAsInputmodeProps & {
      inputId: string;
      /** `class` is the field's own. */
      inputClass: string;
    }
>();

const {
  editValue,
  onFocus,
  onInput,
  onKeydown,
  onBlur: onBlurField,
  start,
} = createFieldNumberInput(props.field?.prop, {
  modelValue: () => props.model.value as string | number | null | undefined,
  onCommit: (v) => {
    props.model.value = v === null ? props.emptiedValue : v;
  },
  locale: useLocaleOr(),
  currency: () => props.currencyCode,
  prefix: () => props.prefix,
  suffix: () => props.suffix,
  readonly: () => props.readonly,
  scale: () => props.scale,
  storageScale: () => props.precisionScale,
  onBlur: () => props.onBlur(),
});
onScopeDispose(start());

/** A read-only value shown with words (`Berlin (BER)`); between adornments it is a number. */
const words = computed(() => {
  if (!props.readonly || props.hasAdornment) return undefined;
  const text = props.displayText();
  return text === (codeOf(props.model.value) ?? "") ? undefined : text;
});
</script>

<template>
  <input
    :id="inputId"
    :class="inputClass"
    type="text"
    :inputmode="inputmode ?? 'decimal'"
    :autocomplete="autocomplete ?? 'off'"
    :value="words ?? editValue"
    @input="onInput"
    @keydown="onKeydown"
    @focus="words === undefined ? onFocus($event) : selectOnFocus($event)"
    @blur="onBlurField"
    :placeholder="placeholder"
    :name="name"
    :disabled="disabled"
    :readonly="readonly"
    :aria-required="required || undefined"
    :aria-invalid="!!error || undefined"
    :aria-describedby="ariaDescribedBy"
    :aria-label="!label ? name : undefined"
  />
</template>
