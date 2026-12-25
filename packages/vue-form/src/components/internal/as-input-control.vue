<script setup lang="ts">
import { numberStep } from "@atscript/ui";
import { isSecretInput, selectOnFocus, storesNumberText } from "@atscript/ui-core/form";
import { computed, inject, ssrContextKey } from "vue";
import type { TAsComponentProps, TAsInputmodeProps } from "../types";
import AsNumberText from "./as-number-text.vue";

// `inputId` is supplied per-mount by AsFieldShell's slot so the chrome and
// the input share the same id. Other a11y wiring (`ariaDescribedBy`, etc.)
// flows through `v-bind="$props"` from AsField — single source of truth.
const props = defineProps<
  TAsComponentProps &
    TAsInputmodeProps & {
      inputId: string;
    }
>();

/** Vue writes the value of a `v-model` into the HTML a server renders; the browser sets it as a property. */
const isServerRender = !!inject(ssrContextKey, undefined);
const isLeftOut = () => isServerRender && isSecretInput(props.type, props.autocomplete);

/**
 * The model as the input edits it. Emptied (text, or the native number input),
 * the input commits the field's `emptiedValue` (AsField resolves it: unset,
 * `""` or `null`).
 */
const inputModel = computed({
  // read-only: the value as text — with its text when it has one (`displayText`).
  // The cast: a text or number control edits a string or a number, else nothing.
  get: () => {
    if (isLeftOut()) return undefined;
    return props.readonly
      ? shownText.value
      : (props.model.value as string | number | null | undefined);
  },
  set: (v: unknown) => {
    props.model.value = v === "" ? props.emptiedValue : v;
  },
});

/** What a read-only input shows; never read while the field is edited (no dictionary read). */
const shownText = computed(() => (props.readonly ? props.displayText() : ""));
/** A read-only value shown with words (`Berlin (BER)`) needs a text input, not a number one. */
const inputType = computed(() => {
  if (!props.readonly || props.type !== "number") return props.type;
  const value = props.model.value;
  return shownText.value === (value === null || value === undefined ? "" : String(value))
    ? props.type
    : "text";
});

/**
 * UX polish — numeric inputs select-all on focus so the next keystroke
 * replaces the existing value. Skipped for text/password/textarea where
 * the cursor-at-position behaviour is expected (clicking inside a long
 * email or sentence to fix one character shouldn't wipe it).
 */
function onFocus(e: FocusEvent): void {
  if (props.type === "number") selectOnFocus(e);
}
</script>

<template>
  <textarea
    v-if="type === 'textarea'"
    :id="inputId"
    v-model="inputModel"
    @blur="onBlur"
    :placeholder="placeholder"
    :name="name"
    :inputmode="inputmode"
    :disabled="disabled"
    :readonly="readonly"
    :maxlength="maxLength"
    :aria-required="required || undefined"
    :aria-invalid="!!error || undefined"
    :aria-describedby="ariaDescribedBy"
    :aria-label="!label ? name : undefined"
  />
  <!-- The browser's number input would round the text of a decimal. -->
  <AsNumberText
    v-else-if="type === 'number' && storesNumberText(field?.prop)"
    v-bind="$props"
    input-class="as-exact-number"
  />
  <input
    v-else
    :id="inputId"
    v-model="inputModel"
    @focus="onFocus"
    @blur="onBlur"
    :placeholder="placeholder"
    :autocomplete="autocomplete"
    :name="name"
    :inputmode="inputmode"
    :type="inputType"
    :step="inputType === 'number' ? numberStep(field?.prop) : undefined"
    :disabled="disabled"
    :readonly="readonly"
    :aria-required="required || undefined"
    :aria-invalid="!!error || undefined"
    :aria-describedby="ariaDescribedBy"
    :aria-label="!label ? name : undefined"
  />
</template>
