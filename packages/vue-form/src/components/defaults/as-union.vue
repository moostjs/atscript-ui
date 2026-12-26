<script setup lang="ts">
import { emptiedValue, isFieldRequired, resolveComponent, variantLabel } from "@atscript/ui";
import { ignoreHeldEnter } from "@atscript/ui-core/form";
import type { TAsComponentProps, TAsUnionContext } from "../types";
import { computed, inject, provide, ref } from "vue";
import { useAsUnion } from "../../composables/use-as-union";
import { useAsDropdown } from "../../composables/use-as-dropdown";
import { useAsTypeMap } from "../../composables/use-as-type-map";
import { useAsOptionalAddFlow } from "../../composables/use-as-optional-add-flow";
import { COMPONENTS_KEY, UNION_CONTEXT_KEY } from "../../composables/internal-keys";
import AsFieldShell from "./as-field-shell.vue";
import { useAsTexts } from "../../composables/use-as-locale";
import { useAsModelTexts } from "../../composables/use-as-model-texts";
import { provideEditingHold } from "../../composables/_editing-hold";

const props = defineProps<TAsComponentProps>();

const {
  unionField,
  hasMultipleVariants,
  localUnionIndex,
  innerField,
  changeVariant,
  optionalEnabled,
} = useAsUnion(props);

const { types } = useAsTypeMap();
const components = inject(COMPONENTS_KEY, undefined);

// Provided so the variant component renders the picker via useAsUnionVariant()
// (consume-and-clear so descendants don't double-render).
const unionCtx: TAsUnionContext | undefined = unionField.value
  ? {
      get variants() {
        return unionField.value?.unionVariants ?? [];
      },
      currentIndex: localUnionIndex,
      changeVariant,
    }
  : undefined;
if (unionCtx) provide(UNION_CONTEXT_KEY, unionCtx);

// Emptying a primitive variant's input unsets an optional union (the default
// inputs commit `undefined`): the variant stays while its input row has focus,
// the "Add" placeholder shows once focus leaves it.
const editing = provideEditingHold();

// The variant's component in the order a field's is resolved (`resolveComponent`).
const variantComponent = computed(() => {
  const inner = innerField.value;
  if (!inner) return undefined;
  // A fixed value has no input: the shell without one, unless its type names a component.
  const isFixed = unionField.value?.unionVariants[localUnionIndex.value]?.fixedValue !== undefined;
  const maps = { components: components?.value, types: isFixed ? undefined : types.value };
  return resolveComponent(inner, maps) ?? (isFixed ? AsFieldShell : undefined);
});
// What the variant's input writes when emptied: an optional union is unset; a required one
// holds the variant's own empty value (`""` for a text variant, else `null`).
const variantEmptied = computed(() =>
  props.optional || !innerField.value ? undefined : emptiedValue(innerField.value),
);
// The variant's required marker (`*`, `aria-required`): its emptied value is one the union's
// rules refuse (`isFieldRequired`) — never while read-only.
const variantRequired = computed(
  () =>
    !!unionField.value &&
    isFieldRequired(unionField.value, { readonly: !!props.readonly, variant: innerField.value }),
);

const fieldLabel = computed(() => props.title ?? props.label ?? props.name ?? "");
// A disabled / read-only optional union is not switched on from its placeholder.
const locked = computed(() => !!props.disabled || !!props.readonly);

// `rootRef` binds to an HTMLElement (empty <div>) OR a Vue instance (active
// <component :is>). Unwrap to the DOM root for focus-scope querying.
const rootRef = ref<HTMLElement | { $el: HTMLElement } | null>(null);
const rootEl = (): HTMLElement | null => {
  const r = rootRef.value as { querySelectorAll?: unknown; $el?: HTMLElement } | null;
  if (!r) return null;
  if (typeof r.querySelectorAll === "function") return r as unknown as HTMLElement;
  return (r.$el as HTMLElement | undefined) ?? null;
};
const pickerDropdownRef = ref<HTMLElement | null>(null);
const {
  isOpen: pickerOpen,
  toggle: togglePicker,
  select: selectPicker,
} = useAsDropdown(pickerDropdownRef);

// Pre-set the variant's section open in the store before it mounts so the
// variant's AsCollapsible reads `open` on first render — without this, picking
// a variant lands on a closed section and the focus query finds no inputs.
const { runAndFocusNew } = useAsOptionalAddFlow({ path: () => props.path });

function pickAndFocus(vi: number) {
  void runAndFocusNew(rootEl, () => changeVariant(vi), 2);
}

function handleEmptyClick() {
  if (hasMultipleVariants.value) {
    togglePicker();
    return;
  }
  pickAndFocus(0);
}

function handleVariantPick(vi: number) {
  selectPicker(() => pickAndFocus(vi));
}
const { t } = useAsTexts();
const modelT = useAsModelTexts();
</script>

<template>
  <div
    v-if="optional && !optionalEnabled && !editing"
    ref="rootRef"
    class="as-object-empty as-grid-item"
    :class="$props.class"
    v-show="!hidden"
  >
    <div v-if="hasMultipleVariants" ref="pickerDropdownRef" class="as-dropdown">
      <button
        type="button"
        class="as-object-empty-add"
        :disabled="locked"
        :aria-expanded="pickerOpen"
        :aria-describedby="error ? errorId : undefined"
        @keydown="ignoreHeldEnter"
        @click="handleEmptyClick"
      >
        <span class="i-as-field-fill as-object-empty-add-icon" aria-hidden="true" />
        {{ t("UI_FORM_ADD", { item: fieldLabel }) }}
      </button>
      <div v-if="pickerOpen" class="as-dropdown-menu">
        <button
          v-for="(v, vi) in unionField!.unionVariants"
          :key="vi"
          type="button"
          class="as-dropdown-item"
          @click="handleVariantPick(vi)"
        >
          {{ variantLabel(v, t, modelT()) }}
        </button>
      </div>
    </div>
    <button
      v-else
      type="button"
      class="as-object-empty-add"
      :disabled="locked"
      :aria-describedby="error ? errorId : undefined"
      @click="handleEmptyClick"
    >
      <span class="i-as-field-fill as-object-empty-add-icon" aria-hidden="true" />
      {{ t("UI_FORM_ADD", { item: fieldLabel }) }}
    </button>
    <p v-if="description" class="as-collapsible-description">{{ description }}</p>
    <div v-if="error" :id="errorId" class="as-collapsible-error" role="alert">{{ error }}</div>
  </div>

  <!-- Active: dispatch to variant's component, forwarding the field's @meta.label
       as title so the variant's chrome shows it (innerField.type overrides "union"). -->
  <component
    v-else-if="variantComponent && innerField"
    ref="rootRef"
    :is="variantComponent"
    v-bind="$props"
    :field="innerField"
    :type="innerField.type"
    :emptied-value="variantEmptied"
    :required="variantRequired"
    :class="{ required: variantRequired }"
    :title="fieldLabel"
    :key="localUnionIndex"
  />
</template>
