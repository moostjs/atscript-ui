<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { isObjectField, type FormObjectFieldDef } from "@atscript/ui";
import { clearKeepingFocus } from "@atscript/ui-core/form";
import type { TAsComponentEmits, TAsComponentProps } from "../types";
import { useAsUnionVariant } from "../../composables/use-form-context";
import { useAsOptionalAddFlow } from "../../composables/use-as-optional-add-flow";
import AsIterator from "../as-iterator.vue";
import AsCollapsible from "../as-collapsible.vue";
import AsFieldShell from "./as-field-shell.vue";
import AsOptionalClear from "../internal/as-optional-clear.vue";
import AsRemoveBtn from "../internal/as-remove-btn.vue";
import AsVariantPicker from "../internal/as-variant-picker.vue";

const props = defineProps<TAsComponentProps>();
// Declared so Vue doesn't warn about the framework-bound `@action` listener
// reaching this component's fragment template.
defineEmits<TAsComponentEmits>();

const objectDef = computed(() =>
  isObjectField(props.field!) ? (props.field as FormObjectFieldDef).objectDef : undefined,
);

// Treat both undefined and null as "unset" — DB-roundtripped null (SQL NULL) renders empty-state, not the object body.
const optionalEnabled = computed(() => props.model?.value != null);
// A disabled / read-only object is not removed, unset, switched on or switched
// to another variant from its chrome.
const locked = computed(() => !!props.disabled || !!props.readonly);

// Cleared on consume so nested children don't re-render the picker.
const unionCtx = useAsUnionVariant();
const hasVariantPicker = computed(() => unionCtx !== undefined && unionCtx.variants.length > 1);

const level = computed(() => props.level ?? 0);
const isRoot = computed(() => level.value <= 0);

const collapsibleRef = useTemplateRef<{
  $el: HTMLElement;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
}>("collapsibleRef");

// Two ticks: one for the optional toggle to render `<details>`, one for the
// store-driven `open` flip to expand its body so the focus query finds inputs.
const { composeAction } = useAsOptionalAddFlow({ path: () => props.path });

function handleAddData(): void {
  collapsibleRef.value?.runAndFocusNew(
    composeAction(() => props.onToggleOptional?.(true)),
    2,
  );
}
</script>

<template>
  <template v-if="isRoot">
    <h2 v-if="title" class="as-form-title">{{ title }}</h2>
    <p v-if="description" class="as-form-description">{{ description }}</p>
    <!-- Root grid renders the above-submit partition; `@ui.form.pushDown`
         fields go to AsForm's below-submit grid via `def.pushDownFields`. -->
    <div v-if="objectDef" class="as-form-grid" :class="$props.class">
      <AsIterator :def="objectDef" :fields="objectDef.mainFields" />
    </div>
  </template>

  <!-- Not there, and not to be added: "Not set", as a read-only field. -->
  <AsFieldShell
    v-else-if="optional && !optionalEnabled && !onToggleOptional"
    v-bind="props"
    :label="title"
    optional-mode="technical"
  />

  <AsCollapsible
    v-else
    ref="collapsibleRef"
    :class="$props.class"
    :title="title"
    :array-index="arrayIndex"
    :description="description"
    :level="level"
    :optional="!!optional"
    :optional-enabled="optionalEnabled"
    :locked="locked"
    :on-add="handleAddData"
    :path="path"
    :error="error"
    :error-id="errorId"
    :hidden="hidden"
    :is-dirty="isDirty"
    :default-open="arrayIndex !== undefined"
  >
    <template #title-extras>
      <AsVariantPicker
        v-if="hasVariantPicker"
        :union-context="unionCtx!"
        :path="path"
        :disabled="locked"
      />
    </template>

    <template #actions>
      <AsRemoveBtn
        v-if="onRemove && !locked"
        :label="removeLabel"
        :can-remove="canRemove"
        @click.stop.prevent="onRemove"
      />
      <AsOptionalClear
        v-else-if="optional && optionalEnabled && !locked"
        :label="title"
        @clear="clearKeepingFocus(() => onToggleOptional?.(false), collapsibleRef?.$el)"
      />
    </template>

    <template #body>
      <AsIterator v-if="objectDef" :def="objectDef" />
    </template>
  </AsCollapsible>
</template>
