<script setup lang="ts">
import { computed, onScopeDispose } from "vue";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import AsInputControl from "../internal/as-input-control.vue";
import { useLocaleOr } from "../../composables/use-as-locale";
import { createFieldNumberInput } from "@atscript/ui-core/form";

/**
 * Default number renderer — single input with optional leading prefix
 * pill and trailing suffix pill. Shares the merged-chrome family with
 * `AsDecimal`; numbers aren't precision-critical, so there's no integer/
 * decimal split.
 *
 * Picks up `prefix` (resolved at AsField from `@ui.form.prefix` /
 * `.ref` / currency) and `suffix` (`@ui.form.suffix` / `.ref` /
 * `@db.unit*`) as plain string props.
 *
 * **Plain-number fallback** — when neither prefix nor suffix is set
 * (and the dispatcher only landed on this renderer because the field
 * is design-type `number` without adornments), this SFC delegates to
 * `AsInputControl` with the standard input chrome instead of painting
 * the merged-chrome shell. This keeps plain `<input type="number">`
 * rendering visually unchanged from the pre-Phase-6 behaviour.
 */
const props = defineProps<TAsComponentProps>();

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
  prefix: () => props.prefix,
  suffix: () => props.suffix,
  readonly: () => props.readonly,
  scale: () => props.scale,
  storageScale: () => props.precisionScale,
  onBlur: () => props.onBlur(),
});
onScopeDispose(start());

const shellTitle = computed(() => props.currencyCode ?? props.unitCode ?? undefined);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <!-- Adornment path: bordered shell with prefix / suffix pills. The
           shell paints whenever AsField saw an adornment-driving
           annotation on the field — even when the resolved prefix/suffix
           is currently empty (sibling-ref source not selected yet),
           keeping the layout stable. -->
      <div
        v-if="hasAdornment"
        class="as-number"
        :class="{ error: !!error, required }"
        :title="shellTitle"
      >
        <span v-if="prefixIcon" class="as-prefix-icon" :class="prefixIcon" aria-hidden="true" />
        <span v-if="prefix" class="as-prefix" aria-hidden="true">{{ prefix }}</span>
        <input
          :id="inputId"
          class="as-number-input"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          :value="editValue"
          @input="onInput"
          @keydown="onKeydown"
          @focus="onFocus"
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
        <span v-if="suffix" class="as-suffix" aria-hidden="true">{{ suffix }}</span>
        <span v-if="suffixIcon" class="as-suffix-icon" :class="suffixIcon" aria-hidden="true" />
      </div>
      <!-- Plain-number fallback: defer to AsInputControl (visually unchanged
           from the pre-Phase-6 single <input type="number"> rendering). -->
      <AsInputControl v-else v-bind="$props" :input-id="inputId" />
    </template>
  </AsFieldShell>
</template>
