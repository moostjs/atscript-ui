<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { resolveComponent, type FormFieldDef } from "@atscript/ui";
import { isListInput, isSameField } from "@atscript/ui-core/form";
import { computed, inject, onBeforeUpdate, provide, type Component } from "vue";
import {
  ACTION_HANDLER_KEY,
  COMPONENTS_KEY,
  HIDDEN_KEY,
  LEVEL_KEY,
  LOCK_KEY,
  PATH_PREFIX_KEY,
  TYPES_KEY,
} from "../composables/internal-keys";
import { useFieldModel } from "../composables/_field-model";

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

const { model, around, replace } = useFieldModel(props, "AsField");
const { scope } = model.value;

// For what the field renders. A leaf field stays at its own position.
const { level } = model.value.fixed;
if (level !== undefined) {
  provide(PATH_PREFIX_KEY, scope.path);
  provide(
    LEVEL_KEY,
    computed(() => level),
  );
  provide(LOCK_KEY, scope.lock!);
}
if (scope.hidden !== around.hidden) provide(HIDDEN_KEY, scope.hidden!);

// The form's type was read again, and the input is another one there (its dictionary, its unit):
// it gets a model and a control of its own. A field that holds others does not get here: it differs
// in another form only, which mounts its fields anew.
let field = props.field;
let changes = 0;
onBeforeUpdate(() => {
  const last = field;
  field = props.field;
  if ((level !== undefined && !isListInput(field)) || isSameField(last, field)) return;
  replace(model.value.state());
  changes++;
});

// The one order of fields, variants and cells (`resolveComponent`), read from the def.
const resolvedComponent = computed<Component | undefined>(() =>
  resolveComponent(model.value.renderedAs(), {
    components: components?.value,
    types: types?.value,
  }),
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
const componentProps = computed(() => {
  const { fixed, path, shown, error, classes, gridClasses } = model.value;
  return {
    ...fixed,
    // moves with its array row
    path: path.value,
    ...shown.value,
    error: error.value,
    class: ["as-grid-item", classes(), gridClasses],
  };
});
</script>

<template>
  <component
    v-if="resolvedComponent"
    :is="resolvedComponent"
    :key="changes"
    v-bind="componentProps"
    :is-dirty="model.isDirty.value"
    :ariaDescribedBy="model.ariaDescribedBy.value"
    @action="handleAction"
  />
  <div v-else class="as-field-missing">
    [{{ model.shown.value.label }}] No component for type "{{ field.customType ?? field.type }}"{{
      field.component ? ` (component "${field.component}" not supplied)` : ""
    }}
  </div>
</template>
