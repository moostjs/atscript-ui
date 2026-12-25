<script setup lang="ts">
import type { FormTupleFieldDef } from "@atscript/ui";
import { clearKeepingFocus } from "@atscript/ui-core/form";
import { computed, useTemplateRef } from "vue";
import type { TAsComponentProps } from "../types";
import { useAsUnionVariant } from "../../composables/use-form-context";
import { useAsTuple } from "../../composables/use-as-tuple";
import { useAsOptionalAddFlow } from "../../composables/use-as-optional-add-flow";
import AsField from "../as-field.vue";
import AsCollapsible from "../as-collapsible.vue";
import AsArrayClearBtn from "../internal/as-array-clear-btn.vue";
import AsRemoveBtn from "../internal/as-remove-btn.vue";
import AsVariantPicker from "../internal/as-variant-picker.vue";

const props = defineProps<TAsComponentProps>();

const tupleField = props.field as FormTupleFieldDef;

// Cleared on consume so nested children don't re-render the picker.
const unionCtx = useAsUnionVariant();
const hasVariantPicker = computed(() => unionCtx !== undefined && unionCtx.variants.length > 1);

const optionalEnabled = computed(() => Array.isArray(props.model?.value));
// A read-only tuple is locked like a disabled one: no unset or switch-on (its
// positions inherit the lock from AsField and render read-only too).
const locked = computed(() => !!props.disabled || !!props.readonly);

const { itemFields, positionLabeled, isOptional, clear, fillMissing } = useAsTuple(tupleField);

const level = computed(() => props.level ?? 0);

const defaultOpen = !isOptional;

const collapsibleRef = useTemplateRef<{
  $el: HTMLElement;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
}>("collapsibleRef");

const { composeAction } = useAsOptionalAddFlow({ path: () => props.path });

function handleEnableOptional() {
  // Enable + fill in one go so focus lands on the first editable position.
  collapsibleRef.value?.runAndFocusNew(
    composeAction(() => {
      props.onToggleOptional?.(true);
      fillMissing();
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

    <template v-if="!locked" #actions>
      <AsRemoveBtn
        v-if="onRemove"
        :label="removeLabel"
        :can-remove="canRemove"
        @click.stop.prevent="onRemove"
      />
      <AsArrayClearBtn
        v-else-if="isOptional && optionalEnabled"
        :optional="true"
        :label="title"
        @clear="clearKeepingFocus(clear, collapsibleRef?.$el)"
      />
    </template>

    <template #body>
      <AsField
        v-for="(itemField, i) in itemFields"
        :key="i"
        :field="itemField"
        :array-index="positionLabeled[i] ? undefined : i"
      />
    </template>
  </AsCollapsible>
</template>
