<script setup lang="ts">
import { computed, ref } from "vue";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import AsInputControl from "../internal/as-input-control.vue";
import { useAsNumber } from "../../composables/use-as-number";
import {
  readNumberText,
  readsAfterComposition,
  readTypedText,
  typedText,
  writeText,
} from "../../composables/_typed-number";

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

const { decimalSeparator, thousandsSeparator, displayValue, rawValue, setFromInput } = useAsNumber({
  modelValue: () => props.model.value as string | number | null | undefined,
  onCommit: (v) => {
    props.model.value = v === null ? props.emptiedValue : v;
  },
});

// The text as typed, while focused: the number it commits cannot hold it all (`10.` on the
// way to `10.7`, `1.0`, `1,234`, `-`). Shown while the value still is the one it committed, so an
// outside change shows instead.
const draft = ref<{ text: string; value: string }>();

const editValue = computed(() =>
  draft.value?.value === rawValue.value ? draft.value.text : displayValue.value,
);

function onFocus(e: FocusEvent): void {
  // UX polish: numeric inputs always select-all on focus so the next
  // keystroke replaces the existing value.
  const el = e.target as HTMLInputElement | null;
  if (el && typeof el.select === "function") el.select();
}

function onBlurField(): void {
  draft.value = undefined;
  props.onBlur();
}

function onInput(e: Event): void {
  if (readsAfterComposition(e, onInput)) return;
  const el = e.target as HTMLInputElement;
  const decimal = decimalSeparator.value;
  const format = {
    decimal,
    group: thousandsSeparator.value,
    prefix: props.prefix,
    suffix: props.suffix,
  };
  const text = readTypedText(el, (e as InputEvent).data, format);
  writeText(el, text);
  // no number (yet): the value stays
  const typed = readNumberText(text, format);
  if (typed) setFromInput(/\d/.test(text) ? typedText(typed, decimal) : "");
  draft.value = { text, value: rawValue.value };
}

/**
 * Arrow-key step support for the merged-chrome path. The single input
 * inside the `as-number` shell is `type="text"` (so we can paint
 * prefix/suffix pills) — that means the browser doesn't ship the
 * native `<input type="number">` arrow-key behaviour. Re-introduce a
 * minimal +/- 1 step here.
 */
function onKeyDown(e: KeyboardEvent): void {
  const delta = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
  if (!delta || props.readonly) return;
  e.preventDefault();
  const base = Number(rawValue.value);
  props.model.value = (Number.isFinite(base) ? base : 0) + delta;
}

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
          @keydown="onKeyDown"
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
