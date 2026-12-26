<script setup lang="ts">
import { computed, useSlots } from "vue";
import type { TAsComponentProps } from "../types";
import { clearKeepingFocus, createFieldShell } from "@atscript/ui-core/form";
import { useAsUnionVariant } from "../../composables/use-form-context";
import { useAsFocusFirstAfter } from "../../composables/focus-after-toggle";
import AsNoData from "../internal/as-no-data.vue";
import AsOptionalClear from "../internal/as-optional-clear.vue";
import AsRemoveBtn from "../internal/as-remove-btn.vue";
import AsVariantPicker from "../internal/as-variant-picker.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useEditingHold } from "../../composables/_editing-hold";

// AsFieldShell is a Tier-2 default — public, importable by consumers,
// but not auto-resolved. It is normally mounted by an AsField default,
// which populates `inputId`, `errorId`, `descId` (see as-field.vue
// § "Stable a11y ids"); a standalone mount passes them. No fallbacks needed.
const props = defineProps<
  Omit<TAsComponentProps, "displayText"> & {
    /**
     * Not read by the shell; optional so a standalone mount needs none.
     * Declared, not omitted: a control's `v-bind="$props"` must not
     * turn it into a DOM attribute.
     */
    displayText?: TAsComponentProps["displayText"];
    fieldClass?: string;
    /** Suppress all default chrome (label/description/clear/placeholder) — for fields with inline headers (e.g. checkbox). */
    chromeless?: boolean;
    /** Skip the empty-state placeholder; render the input slot directly (e.g. radio group, where unchecked = empty). */
    hideEmptyPlaceholder?: boolean;
    /** Skip the label-row unset ×: the control unsets the field itself (e.g. the reference field's own ×). */
    hideOptionalClear?: boolean;
  }
>();

const emit = defineEmits<{
  (e: "action", name: string): void;
}>();

// ── Union context (optional — present when rendered inside as-union) ──
const unionCtx = useAsUnionVariant();
const hasVariantPicker = unionCtx !== undefined && unionCtx.variants.length > 1;

const focusFirst = useAsFocusFirstAfter(props.onToggleOptional);
const { enableOptional } = focusFirst;

const { editing, onFocusin, onFocusout } = useEditingHold();
const {
  labelParts,
  editable,
  showEditor,
  showPlaceholder,
  showOptionalClear,
  showRemove,
  dirty: shownDirty,
  hint: shownHint,
  statusId: shownStatusId,
  placeholderDescribedBy,
} = createFieldShell(props, editing);
const { t } = useAsTexts();

// A variant with one fixed value (`'not_yet'`): nothing to type, so the picker is the control of
// the field. It can always be unset: there is no input to empty.
const slots = useSlots();
const isFixed = computed(
  () => !slots.default && unionCtx?.variants[unionCtx.currentIndex.value]?.fixedValue !== undefined,
);
const showClear = computed(
  () =>
    showOptionalClear.value ||
    (isFixed.value && !!props.optional && editable.value && !props.hideOptionalClear),
);
const labelId = computed(() => `${props.inputId}-label`);
const pickerControl = computed(() =>
  isFixed.value
    ? {
        id: props.inputId,
        "aria-labelledby": labelParts.value ? `${labelId.value} ${props.inputId}` : undefined,
        "aria-invalid": !!props.error || undefined,
        "aria-describedby": props.ariaDescribedBy,
      }
    : undefined,
);
</script>

<template>
  <div
    :ref="focusFirst.rootRef"
    class="as-default-field"
    :class="[fieldClass, $props.class]"
    :style="$props.style"
    :data-dirty="shownDirty ? '' : undefined"
    v-show="!hidden"
  >
    <!-- Header row: label/header on left, action buttons on right -->
    <div
      v-if="
        $slots.header || (labelParts && !chromeless) || showRemove || showClear || hasVariantPicker
      "
      class="as-field-header-row"
    >
      <div class="as-field-header-content">
        <template v-if="$slots.header">
          <slot
            name="header"
            :input-id="inputId"
            :desc-id="descId"
            :optional-enabled="showEditor"
            :is-dirty="shownDirty"
            :status-id="shownStatusId"
          />
        </template>
        <template v-else-if="!chromeless">
          <component
            :is="isFixed ? 'span' : 'label'"
            v-if="labelParts"
            :id="isFixed ? labelId : undefined"
            :for="isFixed ? undefined : inputId"
            class="as-field-label"
          >
            {{ labelParts.base
            }}<span v-if="labelParts.suffix" class="as-field-label-index"
              >&nbsp;{{ labelParts.suffix }}</span
            >
          </component>
        </template>

        <!-- Union variant picker — inline next to label -->
        <AsVariantPicker
          v-if="hasVariantPicker"
          :union-context="unionCtx!"
          :path="path"
          :disabled="!editable"
          :control="pickerControl"
        />
      </div>

      <div v-if="showClear || showRemove" class="as-field-header-actions">
        <AsOptionalClear
          v-if="showClear"
          @clear="clearKeepingFocus(() => onToggleOptional?.(false), focusFirst.rootRef.value)"
        />
        <AsRemoveBtn
          v-else-if="showRemove"
          :label="removeLabel"
          :can-remove="canRemove"
          @click="onRemove"
        />
      </div>
    </div>

    <div v-if="description && !chromeless" :id="descId" class="as-field-description">
      {{ description }}
    </div>

    <AsNoData
      v-if="showPlaceholder"
      :kind="type === 'textarea' ? 'textarea' : 'input'"
      :on-edit="editable ? enableOptional : undefined"
      :aria-describedby="placeholderDescribedBy"
    />
    <template v-else>
      <div v-if="!isFixed" class="as-field-input-row" @focusin="onFocusin" @focusout="onFocusout">
        <slot :input-id="inputId" :error-id="errorId" :desc-id="descId" />
      </div>
      <slot name="after-input" :desc-id="descId" />
    </template>
    <div
      v-if="error || shownDirty || (!showPlaceholder && (hint || formAction || $slots.status))"
      class="as-field-footer-row"
    >
      <!-- `status` owns the whole error/hint/announcement area: overriding it
           replaces the default markup wholesale (keep `statusId` on your own
           node so `aria-describedby` still resolves). -->
      <slot
        name="status"
        :is-dirty="shownDirty"
        :error="error"
        :hint="shownHint"
        :status-id="shownStatusId"
        :input-id="inputId"
      >
        <div
          v-if="error || shownHint"
          :id="errorId"
          class="as-error-slot"
          :role="error ? 'alert' : undefined"
        >
          {{ error || shownHint }}
        </div>
        <span v-else class="as-error-slot" aria-hidden="true" />
        <!-- Visually hidden: the `data-dirty` rail is the sighted cue, this
             is its AT counterpart. `role="status"` would make it a live
             region and re-announce on every keystroke — it is referenced
             through `aria-describedby` instead, which AsField (and the
             "Not set" placeholder) appends on exactly this `isDirty` condition,
             so a clean field never points at a missing node. -->
        <span v-if="shownDirty" :id="shownStatusId" class="as-field-status">{{
          t("UI_FORM_MODIFIED")
        }}</span>
      </slot>
      <button
        v-if="formAction && !showPlaceholder"
        type="button"
        class="as-field-action-link"
        :disabled="disabled"
        @click="emit('action', formAction.id)"
      >
        {{ formAction.label }}
      </button>
    </div>
  </div>
</template>
