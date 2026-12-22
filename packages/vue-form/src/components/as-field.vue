<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { resolveComponent, type FormFieldDef } from "@atscript/ui";
import { createFieldModel } from "@atscript/ui-core/form";
import { computed, inject, onScopeDispose, provide, useId, type Component } from "vue";
import {
  ACTION_HANDLER_KEY,
  COMPONENTS_KEY,
  DISMISS_EXTERNAL_AT_KEY,
  ERRORS_KEY,
  FORM_NORMALIZED_DATA_KEY,
  HIDDEN_KEY,
  HIDE_ROOT_TITLE_KEY,
  LEVEL_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  TYPES_KEY,
} from "../composables/internal-keys";
import { useFormContext } from "../composables/use-form-context";
import { ROOT_LEVEL } from "../composables/use-as-level";
import { useLocaleOr } from "../composables/use-as-locale";
import { useValueHelpEnvironment } from "../composables/use-as-value-help";

const props = defineProps<{
  field: FormFieldDef;
  error?: string;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  arrayIndex?: number;
}>();

const types = inject(TYPES_KEY);
const components = inject(COMPONENTS_KEY);
const handleAction = inject(ACTION_HANDLER_KEY, () => {});

const { form, scope: position } = useFormContext("AsField");
const model = createFieldModel(
  {
    ...form,
    normalizedData: inject(FORM_NORMALIZED_DATA_KEY, undefined),
    errors: inject(ERRORS_KEY, undefined),
    dismissError: inject(DISMISS_EXTERNAL_AT_KEY, undefined),
  },
  position,
  props,
  {
    ...useValueHelpEnvironment(),
    id: `as-field-${useId()}`,
    level: inject(LEVEL_KEY, ROOT_LEVEL).value,
    locale: useLocaleOr(),
    hideRootTitle: inject(HIDE_ROOT_TITLE_KEY, false),
  },
);
onScopeDispose(model.start());
const { fixed, shown, error, isDirty, ariaDescribedBy, scope } = model;

// For what the field renders. A leaf field stays at its own position.
const { level } = fixed;
if (level !== undefined) {
  provide(PATH_PREFIX_KEY, scope.path);
  provide(
    LEVEL_KEY,
    computed(() => level),
  );
  provide(LOCK_KEY, scope.lock!);
}
if (scope.hidden !== position.hidden) provide(HIDDEN_KEY, scope.hidden!);

// The one order of fields, variants and cells (`resolveComponent`), read from the def.
const resolvedComponent = computed<Component | undefined>(() =>
  resolveComponent(model.renderedAs(), { components: components?.value, types: types?.value }),
);

// `as-grid-item` leads the class array so a bare custom root (one that skips
// AsFieldShell and binds only `props.class`) still gets the default full-width
// grid placement (`col-span-full row-span-1`). Components rendered through
// AsFieldShell already carry `as-grid-item` on the shell root, so the duplicate
// is harmless. `gridClasses` is empty at the default span and only emits a
// deviation like `col-span-6` — which overrides `as-grid-item` because the
// standalone `col-span-N` utility lands in UnoCSS's default layer, after the
// shortcuts layer. Vue flattens this {string, object, string} array and safely
// skips the empty `gridClasses`.
//
// `isDirty` is deliberately NOT folded in here — it is bound separately on the
// <component> (`:is-dirty="isDirty"`) so this computed keeps ZERO reactive deps
// on the change list for an allStatic field. Folding it in would invalidate
// EVERY field's display props on every change-list bump (each keystroke);
// binding it alongside `v-bind` lets Vue patch only that one prop instead.
// `ariaDescribedBy` reads the change list too, so it is bound the same way.
const componentProps = computed(() => ({
  ...fixed,
  // moves with its array row
  path: model.path.value,
  ...shown.value,
  error: error.value,
  class: ["as-grid-item", model.classes(), model.gridClasses],
}));
</script>

<template>
  <component
    v-if="resolvedComponent"
    :is="resolvedComponent"
    v-bind="componentProps"
    :is-dirty="isDirty"
    :ariaDescribedBy="ariaDescribedBy"
    @action="handleAction"
  />
  <div v-else class="as-field-missing">
    [{{ shown.label }}] No component for type "{{ field.customType ?? field.type }}"{{
      field.component ? ` (component "${field.component}" not supplied)` : ""
    }}
  </div>
</template>
