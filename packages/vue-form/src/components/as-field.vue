<script setup lang="ts" generic="TFormData = any, TFormContext = any">
import { resolveComponent, type FormFieldDef } from "@atscript/ui";
import {
  createFieldModel,
  isListInput,
  isSameField,
  type FieldModelState,
} from "@atscript/ui-core/form";
import {
  computed,
  getCurrentInstance,
  inject,
  onBeforeUpdate,
  onScopeDispose,
  provide,
  shallowRef,
  useId,
  type Component,
} from "vue";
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
const handle = {
  ...form,
  normalizedData: inject(FORM_NORMALIZED_DATA_KEY, undefined),
  errors: inject(ERRORS_KEY, undefined),
  dismissError: inject(DISMISS_EXTERNAL_AT_KEY, undefined),
};
const instance = getCurrentInstance()!;
const { errorHandler } = instance.appContext.config;
const env = {
  ...useValueHelpEnvironment(),
  id: `as-field-${useId()}`,
  level: inject(LEVEL_KEY, ROOT_LEVEL).value,
  locale: useLocaleOr(),
  hideRootTitle: inject(HIDE_ROOT_TITLE_KEY, false),
  onError:
    errorHandler && ((error: unknown) => errorHandler(error, instance.proxy, "@ui.form.fn.value")),
};
const create = (before?: FieldModelState) => createFieldModel(handle, position, props, env, before);

const model = shallowRef(create());
let stop = model.value.start();
onScopeDispose(() => stop());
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
if (scope.hidden !== position.hidden) provide(HIDDEN_KEY, scope.hidden!);

// The form's type was read again, and the input is another one there (its dictionary, its unit):
// it gets a model and a control of its own. A field that holds others does not get here: it differs
// in another form only, which mounts its fields anew.
let field = props.field;
let changes = 0;
onBeforeUpdate(() => {
  const last = field;
  field = props.field;
  if ((level !== undefined && !isListInput(field)) || isSameField(last, field)) return;
  const next = create(model.value.state());
  stop();
  model.value = next;
  stop = next.start();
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
