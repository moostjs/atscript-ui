<script setup lang="ts">
import { computed } from "vue";
import type { TAsComponentProps } from "../types";
import { formatIndexedLabelParts, isTriState } from "@atscript/ui";
import { useAsUnionVariant } from "../../composables/use-form-context";
import { useAsFocusFirstAfter } from "../../composables/focus-after-toggle";
import AsNoData from "../internal/as-no-data.vue";
import AsOptionalClear from "../internal/as-optional-clear.vue";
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

// Treat both undefined and null as "unset" — DB-roundtripped null (SQL NULL) renders empty placeholder.
const optionalEnabled = computed(() => props.model?.value != null);
// The tri-state chrome ("Not set" placeholder, unset ×) is the technical mode's:
// a business optional field renders like a required one.
const triState = computed(() => isTriState(props));

// ── Union context (optional — present when rendered inside as-union) ──
const unionCtx = useAsUnionVariant();
const hasVariantPicker = unionCtx !== undefined && unionCtx.variants.length > 1;

const labelParts = computed(() => formatIndexedLabelParts(props.label, props.arrayIndex));

const focusFirst = useAsFocusFirstAfter(props.onToggleOptional);
const { enableOptional } = focusFirst;

// An emptied input unsets a technical optional field (the default inputs commit
// `undefined`). While focus is in the input row the field is "held": the input
// stays, the clear button stays, and the dirty marker does not turn off (typing
// through the empty state would flicker it) — until focus leaves the row.
const { editing, onFocusin, onFocusout } = useEditingHold();
const held = computed(() => triState.value && editing.value && !optionalEnabled.value);
// Whether the editor is shown (not the "Not set" placeholder).
const chromeEnabled = computed(() => !triState.value || optionalEnabled.value || held.value);
let dirtyWithValue = false;
const shownDirty = computed<boolean>(() => {
  const dirty = !!props.isDirty;
  if (!held.value) return (dirtyWithValue = dirty);
  return dirty || dirtyWithValue;
});

// A disabled or read-only field shows no unset / remove ×, no clickable "Not
// set" placeholder and no variant switch: it cannot be edited.
const editable = computed(() => !props.disabled && !props.readonly);
const showOptionalClear = computed(
  () =>
    triState.value &&
    chromeEnabled.value &&
    editable.value &&
    !props.chromeless &&
    !props.hideOptionalClear,
);
const showRemove = computed(() => !!props.onRemove && editable.value);
// AsField always supplies `statusId`; the fallback keeps the shell usable when
// a consumer mounts it standalone (the ids are derived from `inputId` there
// too, so the pattern stays predictable).
const statusId = computed(() => props.statusId || `${props.inputId}-status`);

const showEmptyPlaceholder = computed(
  () => triState.value && !chromeEnabled.value && !props.chromeless && !props.hideEmptyPlaceholder,
);
// The placeholder stands for the input: without one there is no hint (help for typing) and
// no action link; an error and the "Modified" node show for an unset field too.
const shownHint = computed(() => (showEmptyPlaceholder.value ? undefined : props.hint));
const placeholderDescribedBy = computed(
  () =>
    [props.error && props.errorId, shownDirty.value && statusId.value].filter(Boolean).join(" ") ||
    undefined,
);
const { t } = useAsTexts();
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
        $slots.header ||
        (labelParts && !chromeless) ||
        showRemove ||
        showOptionalClear ||
        hasVariantPicker
      "
      class="as-field-header-row"
    >
      <div class="as-field-header-content">
        <template v-if="$slots.header">
          <slot
            name="header"
            :input-id="inputId"
            :desc-id="descId"
            :optional-enabled="chromeEnabled"
            :is-dirty="shownDirty"
            :status-id="statusId"
          />
        </template>
        <template v-else-if="!chromeless">
          <label v-if="labelParts" :for="inputId" class="as-field-label">
            {{ labelParts.base
            }}<span v-if="labelParts.suffix" class="as-field-label-index"
              >&nbsp;{{ labelParts.suffix }}</span
            >
          </label>
        </template>

        <!-- Union variant picker — inline next to label -->
        <AsVariantPicker v-if="hasVariantPicker" :union-context="unionCtx!" :disabled="!editable" />
      </div>

      <div v-if="showOptionalClear || showRemove" class="as-field-header-actions">
        <AsOptionalClear v-if="showOptionalClear" @clear="onToggleOptional?.(false)" />
        <button
          v-else-if="showRemove"
          type="button"
          class="as-field-remove-btn"
          :disabled="!canRemove"
          :aria-label="t('UI_REMOVE')"
          :title="t('UI_REMOVE')"
          @click="onRemove"
        >
          <span class="as-field-remove-btn-icon" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div v-if="description && !chromeless" :id="descId" class="as-field-description">
      {{ description }}
    </div>

    <AsNoData
      v-if="showEmptyPlaceholder"
      :kind="type === 'textarea' ? 'textarea' : 'input'"
      :on-edit="editable ? enableOptional : undefined"
      :aria-describedby="placeholderDescribedBy"
    />
    <template v-else>
      <div class="as-field-input-row" @focusin="onFocusin" @focusout="onFocusout">
        <slot :input-id="inputId" :error-id="errorId" :desc-id="descId" />
      </div>
      <slot name="after-input" :desc-id="descId" />
    </template>
    <div
      v-if="error || shownDirty || (!showEmptyPlaceholder && (hint || formAction || $slots.status))"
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
        :status-id="statusId"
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
        <span v-if="shownDirty" :id="statusId" class="as-field-status">{{
          t("UI_FORM_MODIFIED")
        }}</span>
      </slot>
      <button
        v-if="formAction && !showEmptyPlaceholder"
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
