<script setup lang="ts">
import type { FormArrayFieldDef, FormFieldDef } from "@atscript/ui";
import {
  clearKeepingFocus,
  ignoreHeldEnter,
  removeRowKeepingFocus,
  type RowFocusTargets,
} from "@atscript/ui-core/form";
import { computed, ref, useTemplateRef } from "vue";
import type { TAsComponentProps } from "../types";
import { useAsUnionVariant } from "../../composables/use-form-context";
import { useAsArray } from "../../composables/use-as-array";
import { useAsDropdown } from "../../composables/use-as-dropdown";
import { useAsOptionalAddFlow } from "../../composables/use-as-optional-add-flow";
import AsField from "../as-field.vue";
import AsCollapsible from "../as-collapsible.vue";
import AsItemsChip from "../internal/as-items-chip.vue";
import AsArrayClearBtn from "../internal/as-array-clear-btn.vue";
import AsRemoveBtn from "../internal/as-remove-btn.vue";
import AsVariantPicker from "../internal/as-variant-picker.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useAsModelTexts } from "../../composables/use-as-model-texts";
import { variantLabel } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();

const arrayField = props.field as FormArrayFieldDef;

// Cleared on consume so nested children don't re-render the picker.
const unionCtx = useAsUnionVariant();
const hasVariantPicker = computed(() => unionCtx !== undefined && unionCtx.variants.length > 1);

const optionalEnabled = computed(() => Array.isArray(props.model?.value));
// A read-only array is locked like a disabled one: no add, remove, clear or
// switch-on (its items inherit the lock from AsField and render read-only too).
// `useAsArray` reads the same lock itself; this one drives the controls.
const locked = computed(() => !!props.disabled || !!props.readonly);

const {
  arrayValue,
  itemKeys,
  isUnion,
  unionVariants,
  isOptional,
  isEmpty,
  getItemField,
  addItem,
  removeItem,
  clear,
  canAdd,
  canRemove,
  addLabel,
  removeLabel,
} = useAsArray(arrayField);

const level = computed(() => props.level ?? 0);

const { t } = useAsTexts();
const modelT = useAsModelTexts();

// `singularLabel` is pre-resolved upstream by AsField; fall back to "item"
// when the prop is missing (custom mounts that bypass AsField).
const singular = computed(() => props.singularLabel ?? t("UI_ITEM"));
const addText = computed(() => addLabel.value || t("UI_FORM_ADD", { item: singular.value }));

const defaultOpen = !isOptional;

const addDropdownRef = ref<HTMLElement | null>(null);
const { isOpen: addOpen, toggle: toggleAdd, select: selectAdd } = useAsDropdown(addDropdownRef);

const collapsibleRef = useTemplateRef<{
  $el: HTMLElement;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
}>("collapsibleRef");

const { composeAction } = useAsOptionalAddFlow({ path: () => props.path });

function fieldFor(idx: number): FormFieldDef {
  return getItemField(idx, singular.value);
}

const rowsRef = useTemplateRef<{ $el: Node }[]>("rowsRef");
const addBtnRef = useTemplateRef<HTMLElement>("addBtnRef");
const addButton = () => addBtnRef.value;
// The roots of AsFieldShell and AsCollapsible, which hold a row's remove button.
const CHROME = ".as-default-field, details";
const rowFocus: RowFocusTargets = {
  // In the order of the rows: new ones come last. A fragment (AsUnion's) starts with a text node.
  rows: () =>
    (rowsRef.value ?? []).map(({ $el }) =>
      $el instanceof Element ? $el : (($el as Text).nextElementSibling ?? undefined),
    ),
  removeButton: (row) =>
    [...row.querySelectorAll<HTMLElement>(".as-field-remove-btn")].find(
      (button) => button.closest(CHROME) === row,
    ),
  addButton,
};

// One stable remove callback per index: an inline closure would be a new prop
// on every render and re-render every item when one is added or removed.
const removers: Array<() => void> = [];
function removerFor(idx: number): () => void {
  return (removers[idx] ??= () => {
    void removeRowKeepingFocus(() => removeItem(idx), idx, rowFocus);
  });
}

function handleAdd(variantIndex = 0) {
  collapsibleRef.value?.runAndFocusNew(
    composeAction(() => addItem(variantIndex)),
    1,
  );
}

function handleEnableOptional() {
  // Enable + add the first item in one go so the user lands directly on
  // an editable row instead of the empty placeholder.
  collapsibleRef.value?.runAndFocusNew(
    composeAction(() => {
      props.onToggleOptional?.(true);
      addItem(0);
    }),
    2,
  );
}
</script>

<template>
  <AsCollapsible
    ref="collapsibleRef"
    :class="$props.class"
    :title="title"
    :array-index="arrayIndex"
    :description="description"
    :level="level"
    :optional="!!optional"
    :optional-enabled="optionalEnabled"
    :locked="locked"
    :on-add="handleEnableOptional"
    :path="path"
    :error="error"
    :error-id="errorId"
    :hidden="hidden"
    :is-dirty="isDirty"
    :default-open="defaultOpen"
  >
    <template #title-extras>
      <AsVariantPicker
        v-if="hasVariantPicker"
        :union-context="unionCtx!"
        :path="path"
        :disabled="locked"
      />
    </template>

    <template #badges>
      <AsItemsChip :count="arrayValue.length" />
    </template>

    <template #actions>
      <!-- Hide Clear only when required+empty: optional arrays keep it
           so the user can collapse back to undefined. -->
      <AsArrayClearBtn
        v-if="isOptional ? !locked : !isEmpty"
        :label="title"
        :optional="isOptional"
        :disabled="locked"
        @clear="clearKeepingFocus(clear, collapsibleRef?.$el, addButton)"
      />
      <AsRemoveBtn
        v-if="onRemove && !locked"
        :label="$props.removeLabel"
        :can-remove="$props.canRemove"
        @click.stop.prevent="onRemove"
      />
    </template>

    <template #body>
      <AsField
        v-for="(_item, idx) in arrayValue"
        ref="rowsRef"
        :key="itemKeys[idx]"
        :field="fieldFor(idx)"
        :array-index="idx"
        :on-remove="removerFor(idx)"
        :can-remove="canRemove"
        :remove-label="removeLabel"
      />

      <div class="as-array-add-row">
        <button
          v-if="!isUnion"
          ref="addBtnRef"
          type="button"
          class="as-array-add-btn"
          :disabled="!canAdd"
          @keydown="ignoreHeldEnter"
          @click="handleAdd(0)"
        >
          {{ addText }}
        </button>
        <div v-else ref="addDropdownRef" class="as-dropdown">
          <button
            ref="addBtnRef"
            type="button"
            class="as-array-add-btn"
            :disabled="!canAdd"
            @keydown="ignoreHeldEnter"
            :aria-expanded="addOpen"
            @click="toggleAdd"
          >
            {{ addText }}
          </button>
          <div v-if="addOpen" class="as-dropdown-menu">
            <button
              v-for="(v, vi) in unionVariants"
              :key="vi"
              type="button"
              class="as-dropdown-item"
              @click="selectAdd(() => handleAdd(vi))"
            >
              {{ variantLabel(v, t, modelT()) }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </AsCollapsible>
</template>
