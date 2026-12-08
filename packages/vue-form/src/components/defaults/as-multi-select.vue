<script setup lang="ts" generic="T extends string | number">
import { isArrayField, optKey, optLabel, optionValue, type TFormEntryOptions } from "@atscript/ui";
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
import { computed, ref } from "vue";
import type { TAsComponentProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import { useAsTexts } from "../../composables/use-as-locale";

const props = defineProps<TAsComponentProps<T[] | undefined>>();

// Optional fields with an undefined model use AsFieldShell's AsNoData
// placeholder (same scalar-field behaviour as AsSelect/AsInput). Clicking
// it primes the model via `onToggleOptional`, revealing the combobox.
// The X clear button in the header takes the model back to undefined.

const open = ref(false);

const selectedOptions = computed(() => {
  const v = props.model.value;
  if (!Array.isArray(v) || v.length === 0) return [];
  const set = new Set<string>(v.map((x) => String(x)));
  return (props.options ?? []).filter((o) => set.has(optKey(o)));
});

function deselect(key: string) {
  const current = Array.isArray(props.model.value) ? props.model.value : [];
  props.model.value = current.filter((v) => String(v) !== key) as T[];
}

function clearAll() {
  props.model.value = [] as T[];
}

// The cast: an option of a multiselect is one of its items.
const itemValue = (opt: TFormEntryOptions) => optionValue(opt) as T;

function selectAll() {
  props.model.value = (props.options ?? []).map(itemValue);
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

function toItem(text: string): T {
  const trimmed = text.trim();
  return (arrayDef.value?.numericItems && trimmed !== "" ? Number(trimmed) : trimmed) as T;
}

function onTags(values: T[]) {
  props.model.value = values.filter(
    (v) => v !== "" && !(typeof v === "number" && Number.isNaN(v)),
  ) as T[];
}
const { t } = useAsTexts();
</script>

<template>
  <AsFieldShell v-bind="$props" field-class="as-multi-select-field">
    <template #header="{ inputId }">
      <span :id="inputId" class="as-field-label">{{ label }}</span>
    </template>
    <template #default="{ inputId }">
      <TagsInputRoot
        v-if="tags"
        :model-value="model.value ?? []"
        :disabled="disabled || readonly"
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
          @blur="onBlur"
        />
      </TagsInputRoot>
      <ComboboxRoot
        v-else
        v-model="model.value"
        v-model:open="open"
        :multiple="true"
        :disabled="disabled || readonly"
        :name="name"
        class="as-multi-select-root"
      >
        <ComboboxAnchor class="as-multi-select-anchor" @click="open = true">
          <span v-for="opt in selectedOptions" :key="optKey(opt)" class="as-multi-select-chip">
            <span class="as-multi-select-chip-label">{{ optLabel(opt) }}</span>
            <button
              type="button"
              class="as-multi-select-chip-remove"
              :disabled="disabled || readonly"
              :aria-label="t('UI_FORM_REMOVE_VALUE', { value: optLabel(opt) })"
              @click.stop="deselect(optKey(opt))"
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
            @focus="open = true"
            @blur="onBlur"
          />
          <button
            v-if="selectedOptions.length > 0 && !disabled && !readonly"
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
            <ComboboxViewport class="as-multi-select-viewport">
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
