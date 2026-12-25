<script setup lang="ts">
import { createCopyText } from "@atscript/ui-core/aooth";
import { computed, onScopeDispose } from "vue";
import { AsFieldShell, selectOnFocus, type TAsComponentProps } from "@atscript/vue-form";
import { useAsTexts } from "@atscript/vue-form/locale";
import { shellProps } from "../shell-props";

const props = defineProps<
  TAsComponentProps<string | undefined> & {
    /** Default: the UI text `UI_AOOTH_COPIED` ("Copied"). */
    copiedLabel?: string;
    /** Default: the UI text `UI_AOOTH_COPY` ("Copy"). */
    copyLabel?: string;
    /** Shows the text line by line, in place of the one-line input. Default: `false`. */
    multiline?: boolean;
  }
>();
const { t } = useAsTexts();
const buttonLabel = computed(() =>
  copied.value
    ? (props.copiedLabel ?? t("UI_AOOTH_COPIED"))
    : (props.copyLabel ?? t("UI_AOOTH_COPY")),
);

// Phantom fields (ui.paragraph + @ui.form.fn.value) deliver the resolved value
// via props.value; data-bound fields use model.value.
const text = computed<string>(
  () => ((props.value as string | undefined) ?? props.model?.value ?? "") as string,
);

const copyText = createCopyText(() => text.value, t);
onScopeDispose(copyText.start());
const { copied, error, copy } = copyText;
</script>

<template>
  <AsFieldShell v-bind="shellProps($props)" field-class="as-copy" :error="error">
    <template v-if="multiline && label" #header>
      <span :id="`${inputId}-label`" class="as-field-label">{{ label }}</span>
    </template>
    <div :class="multiline ? 'as-copy-block' : 'as-copy-row'">
      <pre
        v-if="multiline"
        :id="inputId"
        class="as-copy-lines"
        role="group"
        :aria-labelledby="label ? `${inputId}-label` : undefined"
        :aria-describedby="ariaDescribedBy"
        >{{ text }}</pre>
      <input
        v-else
        :id="inputId"
        type="text"
        readonly
        :value="text"
        :name="name"
        class="as-copy-input"
        :aria-describedby="ariaDescribedBy"
        @focus="selectOnFocus"
      />
      <button
        type="button"
        class="as-copy-btn"
        :class="{ copied }"
        :disabled="!text"
        :aria-label="buttonLabel"
        @click="copy"
      >
        <span
          class="as-copy-icon"
          :class="copied ? 'i-as-check-circle' : 'i-as-copy'"
          aria-hidden="true"
        />
        <span class="as-copy-label" aria-live="polite">{{ buttonLabel }}</span>
      </button>
    </div>
  </AsFieldShell>
</template>
