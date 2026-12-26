<script setup lang="ts" generic="T extends string | number">
import {
  deepEqual,
  heldOptions,
  isArrayField,
  optKey,
  optLabel,
  optionValue,
  tagItem,
  tagItems,
  type TFormEntryOptions,
} from "@atscript/ui";
import {
  createControlUse,
  enterInOpenList,
  isQuietFocus,
  keepTabInDialog,
  pressKeepingFocus,
} from "@atscript/ui-core/form";
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxViewport,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
  TagsInputRoot,
} from "reka-ui";
import { computed, ref, watch } from "vue";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useOutsideTaps } from "../../composables/_outside-taps";

const props = defineProps<TAsComponentProps<T[] | undefined>>();
useOutsideTaps();

// Optional fields with an undefined model use AsFieldShell's AsNoData
// placeholder (same scalar-field behaviour as AsSelect/AsInput). Clicking
// it primes the model via `onToggleOptional`, revealing the combobox.
// The X clear button in the header takes the model back to undefined.

const locked = computed(() => !!props.disabled || !!props.readonly);
const listOpen = ref(false);
// A field that locks closes its list: a disabled combobox could not be closed any more.
const open = computed({
  get: () => listOpen.value && !locked.value,
  set: (next) => (listOpen.value = next && !locked.value),
});
watch(locked, (isLocked) => isLocked && (open.value = false));
const { onInputFocus, onInputBlur, onListOpen, onEdited } = createControlUse(() => props.onBlur());
watch(open, onListOpen);
function onFocus() {
  onInputFocus();
  if (!tags.value && !isQuietFocus()) open.value = true;
}
function write(value: T[]) {
  const edited = !deepEqual(props.model.value, value);
  props.model.value = value;
  if (edited) onEdited();
}

const selectedOptions = computed(() => heldOptions(props.options, props.model.value));

// A press that takes its button away, or disables it, leaves the focus in the field.
const anchorRef = ref<{ $el: HTMLElement } | null>(null);
const input = () => anchorRef.value?.$el.querySelector("input");
const chipButtons = () =>
  anchorRef.value?.$el.querySelectorAll<HTMLElement>(".as-multi-select-chip-remove");

function deselect(key: string, index: number) {
  const current = Array.isArray(props.model.value) ? props.model.value : [];
  const rest = current.filter((v) => String(v) !== key);
  void pressKeepingFocus(() => write(rest), input, { index, buttons: chipButtons });
}

/** After the press of a tag's "×", which removes the tag by itself. */
function onTagRemoved(index: number) {
  if (!locked.value) void pressKeepingFocus(() => {}, input, { index, buttons: chipButtons });
}

function clearAll() {
  void pressKeepingFocus(() => write([]), input);
}

// The cast: an option of a multiselect is one of its items.
const itemValue = (opt: TFormEntryOptions) => optionValue(opt) as T;

function selectAll() {
  void pressKeepingFocus(() => write((props.options ?? []).map(itemValue)), input);
}

// ── Free entry (`tags`) ──────────────────────────────────────
// `@ui.form.type 'tags'` (or a multiselect with nothing to pick from): the
// user types the values. Enter or "," adds, pasted text is split on ",",
// a value left in the input is added on blur, Backspace selects then removes
// the last chip. Duplicates are refused when the array is
// `@expect.array.uniqueItems`; typed numbers are converted — both read from
// the field's def (`FormArrayFieldDef.uniqueItems` / `numericItems`).
const tags = computed(() => props.field?.customType === "tags");
const arrayDef = computed(() =>
  props.field && isArrayField(props.field) ? props.field : undefined,
);

const toItem = (text: string) => tagItem(text, arrayDef.value) as T;

function onTags(values: T[]) {
  write(tagItems(values));
}
const { t } = useAsTexts();
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="as-multi-select-field">
    <template #header="{ inputId }">
      <label :for="inputId" class="as-field-label">{{ label }}</label>
    </template>
    <template #default="{ inputId }">
      <TagsInputRoot
        v-if="tags"
        ref="anchorRef"
        :model-value="model.value ?? []"
        :disabled="locked"
        :duplicate="!arrayDef?.uniqueItems"
        :convert-value="toItem"
        add-on-blur
        add-on-paste
        class="as-multi-select-anchor"
        @update:model-value="onTags($event as T[])"
      >
        <TagsInputItem
          v-for="(item, i) in model.value ?? []"
          :key="i"
          :value="item"
          class="as-multi-select-chip"
        >
          <TagsInputItemText class="as-multi-select-chip-label" />
          <TagsInputItemDelete
            class="as-multi-select-chip-remove"
            :aria-label="t('UI_FORM_REMOVE_VALUE', { value: item })"
            @click="onTagRemoved(i)"
          >
            <span class="i-as-close" aria-hidden="true" />
          </TagsInputItemDelete>
        </TagsInputItem>
        <TagsInputInput
          :id="inputId"
          :placeholder="model.value?.length ? '' : placeholder"
          :readonly="readonly"
          :aria-required="required || undefined"
          :aria-invalid="!!error || undefined"
          :aria-describedby="ariaDescribedBy"
          :aria-label="!label ? name : undefined"
          class="as-multi-select-input"
          @focus="onFocus"
          @blur="onInputBlur"
        />
      </TagsInputRoot>
      <ComboboxRoot
        v-else
        :model-value="model.value"
        @update:model-value="write($event as unknown as T[])"
        v-model:open="open"
        :multiple="true"
        :disabled="locked"
        :name="name"
        class="as-multi-select-root"
      >
        <ComboboxAnchor
          ref="anchorRef"
          class="as-multi-select-anchor"
          @click="open = true"
          @keydown.capture="enterInOpenList($event, { open })"
        >
          <span v-for="(opt, i) in selectedOptions" :key="optKey(opt)" class="as-multi-select-chip">
            <span class="as-multi-select-chip-label">{{ optLabel(opt) }}</span>
            <!-- Not a stop of Tab, as those of tags: the list, which Tab opens, takes an option back. -->
            <button
              type="button"
              tabindex="-1"
              class="as-multi-select-chip-remove"
              :disabled="locked"
              :aria-label="t('UI_FORM_REMOVE_VALUE', { value: optLabel(opt) })"
              @click.stop="deselect(optKey(opt), i)"
            >
              <span class="i-as-close" aria-hidden="true" />
            </button>
          </span>
          <ComboboxInput
            :id="inputId"
            :placeholder="selectedOptions.length ? '' : (placeholder ?? t('UI_SELECT_PLACEHOLDER'))"
            :disabled="disabled"
            :readonly="readonly"
            :aria-required="required || undefined"
            :aria-invalid="!!error || undefined"
            :aria-describedby="ariaDescribedBy"
            :aria-label="!label ? name : undefined"
            class="as-multi-select-input"
            @keydown.tab="keepTabInDialog"
            @focus="onFocus"
            @blur="onInputBlur"
          />
          <button
            v-if="selectedOptions.length > 0 && !locked"
            type="button"
            class="as-multi-select-clear"
            :aria-label="t('UI_CLEAR_SELECTION')"
            @click.stop.prevent="clearAll"
          >
            <span class="i-as-close" aria-hidden="true" />
          </button>
          <span class="as-multi-select-caret i-as-chevron-down" aria-hidden="true" />
        </ComboboxAnchor>
        <ComboboxPortal>
          <ComboboxContent
            position="popper"
            side="bottom"
            :side-offset="4"
            class="as-multi-select-content"
          >
            <ComboboxViewport class="as-multi-select-viewport" tabindex="-1">
              <ComboboxItem
                v-for="opt in options"
                :key="optKey(opt)"
                :value="itemValue(opt)"
                class="as-multi-select-item"
              >
                <span class="as-multi-select-item-label">{{ optLabel(opt) }}</span>
              </ComboboxItem>
              <ComboboxEmpty class="as-multi-select-empty">{{
                t("UI_FORM_NO_MATCHES")
              }}</ComboboxEmpty>
            </ComboboxViewport>
            <div v-if="(options?.length ?? 0) > 2" class="as-multi-select-footer">
              <button
                type="button"
                class="as-multi-select-footer-action"
                :disabled="selectedOptions.length === (options?.length ?? 0)"
                @click.stop.prevent="selectAll"
              >
                {{ t("UI_SELECT_ALL") }}
              </button>
              <button
                type="button"
                class="as-multi-select-footer-action"
                :disabled="selectedOptions.length === 0"
                @click.stop.prevent="clearAll"
              >
                {{ t("UI_CLEAR") }}
              </button>
            </div>
          </ComboboxContent>
        </ComboboxPortal>
      </ComboboxRoot>
    </template>
  </AsFieldShell>
</template>
