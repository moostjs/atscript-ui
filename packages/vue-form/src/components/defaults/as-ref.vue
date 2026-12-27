<script setup lang="ts">
import {
  ComboboxAnchor,
  ComboboxCancel,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from "reka-ui";
import { createRefPicker, focusQuietly, keepTabInDialog } from "@atscript/ui-core/form";
import { onScopeDispose, ref } from "vue";
import { useValueHelpEnvironment } from "../../composables/use-as-value-help";
import { useFieldScope, useFormHandle } from "../../composables/use-form-context";
import type { TAsComponentProps, TAsInputmodeProps, TAsRefSlotProps } from "../types";
import AsFieldShell from "./as-field-shell.vue";
import AsInputControl from "../internal/as-input-control.vue";
import AsListMark from "../internal/as-list-mark.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useOutsideTaps } from "../../composables/_outside-taps";

const props = defineProps<TAsComponentProps & TAsInputmodeProps>();
defineSlots<{
  /** After the input — a button opening another picker. */
  trailing?: (props: TAsRefSlotProps) => unknown;
  /** After the list — an entry such as "See all". */
  "list-end"?: (props: TAsRefSlotProps) => unknown;
}>();

useOutsideTaps();
const env = useValueHelpEnvironment();
const picker = createRefPicker(useFormHandle(), useFieldScope(), props, env);
onScopeDispose(picker.start());
const { help, open, fallback, ready, selectedKey, rowKey, rowCode, rowText, pickRow } = picker;
// `inputText` is bound so "×" can empty it: the cancel primitive only writes the element,
// which the next render of the input would undo.
const { inputText, valueText, showClear, clear } = picker;
const results = help?.results;
const searching = help?.searching;
const failed = help?.failed;
const isOffline = help?.isOffline;

const inputRef = ref<{ $el: HTMLElement } | null>(null);
function onSearchInput(e: Event) {
  picker.onType((e.target as HTMLInputElement).value);
}

// What the `trailing` / `list-end` slots get: another picker commits through
// the same pick path, in the same scope, with the form's client factory.
function slotProps(): TAsRefSlotProps {
  return {
    searchText: help?.searchText.value ?? "",
    selectItem: pickRow,
    scope: help!.scope.value,
    clientFactory: env.clientFactory,
    close: picker.close,
    focus: () => focusQuietly(inputRef.value?.$el),
  };
}

const { t } = useAsTexts();
</script>

<template>
  <AsFieldShell v-bind="$props" :hide-optional-clear="ready">
    <template #default="{ inputId }">
      <AsInputControl v-if="fallback" v-bind="$props" type="text" :input-id="inputId" />

      <div v-else-if="!ready" class="as-ref-loading" aria-busy="true">
        <span class="as-ref-spinner" aria-hidden="true" />
      </div>

      <!-- reka-ui Combobox for FK ref fields — its value is the selected row's key; a pick
           (a click or Enter: the item's `select`) hands over the row. -->
      <ComboboxRoot
        v-else
        :model-value="selectedKey"
        v-model:open="open"
        :disabled="disabled"
        ignore-filter
        open-on-click
        class="as-ref-root"
      >
        <ComboboxAnchor class="as-ref-anchor" @keydown.capture="picker.onKeydown">
          <ComboboxInput
            ref="inputRef"
            v-model="inputText"
            :display-value="valueText"
            :id="inputId"
            :placeholder="placeholder"
            :disabled="disabled"
            :readonly="readonly"
            :aria-required="required || undefined"
            :aria-invalid="!!error || undefined"
            :aria-describedby="ariaDescribedBy"
            :aria-label="!label ? name : undefined"
            class="as-ref-input"
            @focus="picker.onFocus"
            @input="onSearchInput"
            @keydown.tab="keepTabInDialog"
            @blur="picker.onBlur"
          />
          <ComboboxCancel
            v-if="showClear"
            class="as-ref-clear"
            :aria-label="label ? t('UI_FORM_CLEAR_FIELD', { field: label }) : t('UI_CLEAR')"
            @click="clear"
          >
            <span class="i-as-close" aria-hidden="true" />
          </ComboboxCancel>
        </ComboboxAnchor>
        <slot name="trailing" v-bind="slotProps()" />

        <ComboboxContent position="popper" side="bottom" :side-offset="4" class="as-ref-content">
          <!-- Chromium makes a scrolling box a tab stop: Tab would land in the open list. -->
          <ComboboxViewport class="as-ref-viewport" tabindex="-1">
            <div v-if="searching" class="as-ref-status">
              <span class="as-ref-spinner" aria-hidden="true" />
            </div>
            <template v-else>
              <ComboboxItem
                v-for="item in results"
                :key="rowKey(item)"
                :value="rowKey(item)"
                class="as-ref-item"
                @pointermove="picker.onMove"
                @select="pickRow(item)"
              >
                <span class="as-ref-item-id">{{ rowCode(item) }}</span>
                <span class="as-ref-item-label">
                  {{ rowText(item).label }}
                  <span v-if="rowText(item).descr" class="as-ref-item-description">
                    — {{ rowText(item).descr }}
                  </span>
                </span>
              </ComboboxItem>
              <ComboboxEmpty class="as-ref-status">
                {{
                  isOffline
                    ? t("UI_OFFLINE_NOT_AVAILABLE")
                    : t(failed ? "UI_FORM_SEARCH_FAILED" : "UI_FORM_NO_RESULTS")
                }}
              </ComboboxEmpty>
            </template>
          </ComboboxViewport>
          <slot name="list-end" v-bind="slotProps()" />
        </ComboboxContent>
        <AsListMark :untouched="picker.untouched.value" :rows="results" />
        <!-- The field's value for a native form, as every other control carries it (the
             combobox's own value is the selected row's key). After the visible input. -->
        <input
          v-if="name"
          type="hidden"
          :name="name"
          :value="model.value ?? ''"
          :disabled="disabled"
        />
      </ComboboxRoot>
    </template>
  </AsFieldShell>
</template>
