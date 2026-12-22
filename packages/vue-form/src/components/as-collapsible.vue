<script lang="ts">
// Multi-root template (empty slot vs <details>) — class is forwarded
// explicitly to the right branch, so Vue's auto-inherit must be off.
export default { inheritAttrs: false };
</script>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, watch } from "vue";
import {
  DESCENDANT_ERROR_COUNTS_KEY,
  useAsNestedSectionsStore,
} from "../composables/use-as-nested-sections-store";
import { useAsFocusFirstAfter } from "../composables/focus-after-toggle";
import { formatIndexedLabelParts } from "@atscript/ui";
import { useAsTexts } from "../composables/use-as-locale";
import type { TAsCollapsibleProps, TAsCollapsibleSlots } from "./types";

const props = withDefaults(defineProps<TAsCollapsibleProps>(), {
  defaultOpen: false,
  optional: false,
  optionalEnabled: false,
});

const titleParts = computed(() => formatIndexedLabelParts(props.title, props.arrayIndex));

defineSlots<TAsCollapsibleSlots>();

// Alternation rule (see COLLAPSIBLE_NESTED.md):
//   L0          → root (no chrome, just render body)
//   L1, L3, L5… → section (clickable summary, top divider)
//   L2, L4, L6… → island (padded card, alternating layer)
const variant = computed<"root" | "section" | "island">(() => {
  const lvl = props.level;
  if (lvl <= 0) return "root";
  return lvl % 2 === 1 ? "section" : "island";
});

const containerClass = computed<string | string[]>(() => {
  if (variant.value === "section") return "as-collapsible-section";
  const layer =
    ((props.level - 2) / 2) % 2 === 0 ? "as-collapsible-island-even" : "as-collapsible-island-odd";
  return ["as-collapsible-island", layer];
});

const titleClass = computed(() =>
  props.level <= 1 ? "as-collapsible-title" : "as-collapsible-title-nested",
);

const headingTag = computed(() => (props.level <= 1 ? "h3" : "h4"));

const store = useAsNestedSectionsStore();

// During setup, so a server renders the section as open as the browser does.
if (variant.value !== "root" && props.path) {
  store?.register(props.path);
  if (props.defaultOpen) store?.setOpen(props.path, true);
}
onBeforeUnmount(() => {
  if (variant.value !== "root" && props.path) store?.unregister(props.path);
});

// A removed array row moves the rows below it up: each section takes its open state to its
// new path. All of them leave their old path (before the render) before any claims its new
// one (after it), as one row's new path is another's old one.
let movedOpen = false;
watch(
  () => props.path,
  (_path, old) => {
    if (variant.value === "root" || !old || !store) return;
    movedOpen = store.isOpen(old);
    store.setOpen(old, false);
    store.unregister(old);
  },
);
watch(
  () => props.path,
  (path) => {
    if (variant.value === "root" || !path || !store) return;
    store.register(path);
    store.setOpen(path, movedOpen);
  },
  { flush: "post" },
);

const isOpen = computed(() =>
  variant.value === "root" ? true : (store?.isOpen(props.path) ?? false),
);

// Native `<details>` toggle event also fires when browser find-in-page
// auto-opens a closed details to reveal a match — `setOpen` is idempotent
// so we accept the DOM's truth without flipping.
function onNativeToggle(e: Event): void {
  if (variant.value === "root" || !props.path) return;
  store?.setOpen(props.path, (e.target as HTMLDetailsElement).open);
}

// Indexed lookup (built once at AsForm level) — surfaces "n errors hidden
// inside" on collapsed sections in O(1) instead of an N×M scan per change.
const descendantErrorCounts = inject(DESCENDANT_ERROR_COUNTS_KEY, undefined);
const descendantErrorCount = computed(() =>
  props.path ? (descendantErrorCounts?.value.get(props.path) ?? 0) : 0,
);

// `focusFirst.rootRef` is null while the empty state renders; it binds to `<details>`
// on the next tick after `optionalEnabled` flips, so the deferred focus
// query lands on the freshly mounted subtree.
const focusFirst = useAsFocusFirstAfter();
const { runAndFocus, runAndFocusNew } = focusFirst;

defineExpose({ runAndFocus, runAndFocusNew });
const { t } = useAsTexts();
</script>

<template>
  <template v-if="optional && !optionalEnabled">
    <div
      v-if="onAdd && !$slots.empty"
      class="as-object-empty as-grid-item"
      :class="$attrs.class as string"
      v-show="!hidden"
    >
      <button
        type="button"
        class="as-object-empty-add"
        :disabled="locked"
        :aria-describedby="error ? errorId : undefined"
        @click="onAdd()"
      >
        <span class="i-as-field-fill as-object-empty-add-icon" aria-hidden="true" />
        {{ t("UI_FORM_ADD", { item: title }) }}
      </button>
      <p v-if="description" class="as-collapsible-description">{{ description }}</p>
      <div v-if="error" :id="errorId" class="as-collapsible-error" role="alert">{{ error }}</div>
    </div>
    <template v-else>
      <slot name="empty" />
      <div v-if="error" v-show="!hidden" :id="errorId" class="as-collapsible-error" role="alert">
        {{ error }}
      </div>
    </template>
  </template>

  <details
    v-else
    :ref="focusFirst.rootRef"
    v-show="!hidden"
    :open="isOpen"
    :class="[containerClass, 'as-grid-item', $attrs.class as string]"
    :data-object-level="level"
    :data-dirty="isDirty ? '' : undefined"
    @toggle="onNativeToggle"
  >
    <summary class="as-collapsible-summary group">
      <div class="as-collapsible-header">
        <div class="as-collapsible-title-row">
          <component :is="headingTag" :class="titleClass" :data-dirty="isDirty ? '' : undefined">
            {{ titleParts?.base
            }}<span v-if="titleParts?.suffix" class="as-collapsible-title-index"
              >&nbsp;{{ titleParts.suffix }}</span
            >
          </component>
          <slot name="title-extras" />
        </div>
        <p v-if="description" class="as-collapsible-description">{{ description }}</p>
      </div>
      <slot name="badges" />
      <slot name="actions" />
      <span
        v-if="!isOpen && descendantErrorCount > 0"
        class="as-collapsible-error-badge"
        :aria-label="
          t(descendantErrorCount === 1 ? 'UI_FORM_ERRORS_INSIDE_ONE' : 'UI_FORM_ERRORS_INSIDE', {
            count: descendantErrorCount,
          })
        "
      >
        {{ descendantErrorCount }}
      </span>
      <span
        class="as-collapsible-chevron"
        :class="{ 'as-collapsible-chevron-collapsed': !isOpen }"
        aria-hidden="true"
      />
    </summary>
    <div class="as-collapsible-body">
      <div v-if="error" class="as-collapsible-error" role="alert">{{ error }}</div>
      <slot name="body" />
    </div>
  </details>
</template>
