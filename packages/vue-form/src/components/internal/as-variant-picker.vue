<script setup lang="ts">
import { computed, ref } from "vue";
import type { TAsUnionContext } from "../types";
import { focusReplacementAfter } from "@atscript/ui-core/form";
import { useAsDropdown } from "../../composables/use-as-dropdown";
import { useAsTexts } from "../../composables/use-as-locale";
import { useAsModelTexts } from "../../composables/use-as-model-texts";
import { useAsOptionalAddFlow } from "../../composables/use-as-optional-add-flow";
import { variantLabel } from "@atscript/ui";

const props = defineProps<{
  unionContext: TAsUnionContext;
  /** The path of the union: the section of the variant picked is opened. */
  path?: string;
  disabled?: boolean;
  /** Attributes of the button, where it is the control of the field: a fixed value has no input. */
  control?: Record<string, unknown>;
}>();

const { t } = useAsTexts();
const modelT = useAsModelTexts();
const dropdownRef = ref<HTMLElement | null>(null);
const { isOpen, toggle, select } = useAsDropdown(dropdownRef);
const { composeAction } = useAsOptionalAddFlow({ path: () => props.path });

// Variant labels carry a "N. " prefix from buildUnionVariants so the dropdown
// rows read as a numbered list. The trigger shows just the type name.
const currentLabel = computed(() => {
  const variant = props.unionContext.variants[props.unionContext.currentIndex.value];
  const raw = variant ? variantLabel(variant, t, modelT()) : "";
  return raw.replace(/^\d+\.\s+/, "");
});

function onSelectVariant(ctx: TAsUnionContext, index: number) {
  const change = composeAction(() => ctx.changeVariant(index));
  // Two renders: the variant, then its open section.
  select(() => void focusReplacementAfter(change, dropdownRef.value, ".as-variant-trigger", 2));
}
</script>

<template>
  <div ref="dropdownRef" class="as-dropdown">
    <button
      v-bind="control"
      type="button"
      class="as-variant-trigger"
      :disabled="disabled"
      :aria-expanded="isOpen"
      :title="t('UI_FORM_SWITCH_TYPE', { type: currentLabel })"
      @click="toggle"
    >
      <span class="as-variant-trigger-text">{{ currentLabel || t("UI_FORM_SWITCH") }}</span
      ><span class="as-variant-trigger-caret i-as-chevron-down" aria-hidden="true" />
    </button>
    <div v-if="isOpen" class="as-dropdown-menu">
      <button
        v-for="(v, vi) in unionContext.variants"
        :key="vi"
        type="button"
        class="as-dropdown-item"
        :class="{ 'as-dropdown-item--active': unionContext.currentIndex.value === vi }"
        @click="onSelectVariant(unionContext, vi)"
      >
        {{ variantLabel(v, t, modelT()) }}
      </button>
    </div>
  </div>
</template>
