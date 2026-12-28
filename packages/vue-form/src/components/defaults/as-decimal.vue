<script setup lang="ts">
import { computed } from "vue";
import type { TAsComponentProps, TAsInputmodeProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useAsDecimal } from "../../composables/use-as-decimal";
import { useAsDualInput } from "../../composables/use-as-dual-input";

/**
 * Default decimal renderer — the "bank UX": one bordered shell with an
 * optional prefix pill, an integer input, a decimal separator pill, a
 * decimal input, and an optional suffix pill. Keyboard arrows bridge
 * between the two halves so typing a long decimal feels like a single
 * field.
 *
 * Currency-agnostic — when `prefix` is set by AsField (either from
 * `@ui.form.prefix`, `@ui.form.prefix.ref`, or the currency narrow
 * symbol), it renders as the leading pill. When `suffix` is set
 * (`@ui.form.suffix`, `@ui.form.suffix.ref`, or `@db.unit*`), it
 * renders as the trailing pill.
 *
 * All value math goes through `useAsDecimal`; all keyboard glue goes
 * through `useAsDualInput`. The SFC owns only render decisions.
 */
const props = defineProps<
  TAsComponentProps<string | number | null | undefined> & TAsInputmodeProps
>();

const { scale, decimalSeparator, groupSigns, rawValue, parts, setFromInput, setFromParts } =
  useAsDecimal({
    modelValue: () => props.model.value,
    scale: () => props.scale,
    storageScale: () => props.precisionScale,
    currency: () => props.currencyCode,
    onCommit: (v) => {
      props.model.value = v === null ? (props.emptiedValue as null | undefined) : v;
    },
  });

// `integerInput` / `decimalInput` bind to the inputs in the template.
const dualInput = useAsDualInput({
  scale: () => scale.value,
  decimalSeparator: () => decimalSeparator.value,
  thousandsSeparator: () => groupSigns.value,
  prefix: () => props.prefix,
  suffix: () => props.suffix,
  readonly: () => props.readonly,
  parts: () => parts.value,
  rawValue: () => rawValue.value,
  setFromParts,
  setFromInput,
  onBlur: () => props.onBlur(),
});
const {
  integerDisplay,
  decimalDisplay,
  onIntegerFocus,
  onDecimalFocus,
  onBlurAll,
  onIntegerInput,
  onIntegerKeydown,
  onIntegerPaste,
  onDecimalInput,
  onDecimalKeydown,
  onDecimalPaste,
} = dualInput;

const isNegative = computed(() => parts.value.sign === "-");

// Title attribute prefers the currency code (so "USD" shows on hover) and
// falls back to the unit code. Adornment strings stay visible in the
// chrome pills, no need to repeat them in the tooltip.
const shellTitle = computed(() => props.currencyCode ?? props.unitCode ?? undefined);
const { t } = useAsTexts();
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <div
        class="as-decimal"
        :class="{ 'as-decimal-negative': isNegative, error: !!error, required }"
        :title="shellTitle"
      >
        <span v-if="prefixIcon" class="as-prefix-icon" :class="prefixIcon" aria-hidden="true" />
        <span v-if="prefix" class="as-prefix" aria-hidden="true">{{ prefix }}</span>
        <input
          :id="inputId"
          :ref="dualInput.integerInput"
          class="as-decimal-integer"
          type="text"
          :inputmode="inputmode ?? 'decimal'"
          autocomplete="off"
          :value="integerDisplay"
          @input="onIntegerInput"
          @keydown="onIntegerKeydown"
          @paste="onIntegerPaste"
          @focus="onIntegerFocus"
          @blur="onBlurAll"
          :placeholder="placeholder"
          :name="name"
          :disabled="disabled"
          :readonly="readonly"
          :aria-required="required || undefined"
          :aria-invalid="!!error || undefined"
          :aria-describedby="ariaDescribedBy"
          :aria-label="!label ? name : undefined"
        />
        <template v-if="scale > 0">
          <span class="as-decimal-sep" aria-hidden="true">{{ decimalSeparator }}</span>
          <input
            :ref="dualInput.decimalInput"
            class="as-decimal-decimal"
            type="text"
            :inputmode="inputmode ?? 'numeric'"
            autocomplete="off"
            :value="decimalDisplay"
            :size="scale"
            :style="{ '--as-decimal-scale': scale }"
            @input="onDecimalInput"
            @keydown="onDecimalKeydown"
            @paste="onDecimalPaste"
            @focus="onDecimalFocus"
            @blur="onBlurAll"
            :disabled="disabled"
            :readonly="readonly"
            :aria-label="t('UI_FORM_DECIMALS_OF', { field: label ?? name ?? '' })"
          />
        </template>
        <span v-if="suffix" class="as-suffix" aria-hidden="true">{{ suffix }}</span>
        <span v-if="suffixIcon" class="as-suffix-icon" :class="suffixIcon" aria-hidden="true" />
      </div>
    </template>
  </AsFieldShell>
</template>
