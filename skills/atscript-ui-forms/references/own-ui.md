# Your own place for each field, your own dialog

`<AsForm>` puts the fields into its grid. With a `<form>` of your own you place each one. Data, rules and errors stay ours.

```atscript
// src/order.as
@ui.form.submit.text 'Place the order'
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'City'
        city: string
    }

    @meta.label 'Note'
    note?: string
}
```

Vue:

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import { AsField, createAsFormDef, createDefaultTypes, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import { Order } from "./order.as";

const emit = defineEmits<{ save: [order: Order] }>();
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const form = useAsForm({
  def: () => def, // options are functions
  formData: () => formData,
  types: () => types,
  emits: { submit: (order) => emit("save", order) },
});
const { remountKey, formError, hiddenErrors, submitText, submitDisabled } = form;
</script>

<template>
  <form method="post" @submit.prevent="form.onSubmit">
    <div :key="remountKey" class="two-columns">
      <div><AsField :field="fieldOf(def, 'product')" /></div>
      <div><AsField :field="fieldOf(def, 'shipTo')" /></div>
      <div><AsField :field="fieldOf(def, 'note')" /></div>
    </div>
    <div v-if="formError || hiddenErrors.length" role="alert">
      <p v-if="formError">{{ formError }}</p>
      <p v-for="error in hiddenErrors" :key="error.path">{{ error.label }}: {{ error.message }}</p>
    </div>
    <button type="submit" :disabled="submitDisabled">{{ submitText }}</button>
  </form>
</template>
```

React:

```tsx
// src/order-page.tsx
import {
  AsField,
  AsFormRoot,
  createDefaultTypes,
  fieldOf,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderPage({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  const form = useAsForm({ def, formData, onSubmit: save });
  return (
    <AsFormRoot form={form} types={types}>
      <form {...form.formProps} className="two-columns">
        <div>
          <AsField field={fieldOf(def, "product")} />
        </div>
        <div>
          <AsField field={fieldOf(def, "shipTo")} />
        </div>
        <div>
          <AsField field={fieldOf(def, "note")} />
        </div>
        <OrderEnd />
      </form>
    </AsFormRoot>
  );
}

// a component of its own: useAsFormState() works inside of <AsFormRoot> only
function OrderEnd() {
  const { formError, hiddenErrors, submitText, submitDisabled } = useAsFormState();
  return (
    <div>
      {formError && <p role="alert">{formError}</p>}
      {hiddenErrors.map((error) => (
        <p key={error.path} role="alert">
          {error.label}: {error.message}
        </p>
      ))}
      <button type="submit" disabled={submitDisabled}>
        {submitText}
      </button>
    </div>
  );
}
```

| #   | Rule                                                                                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Vue: without `emits` nobody gets the data**: `submit`, `error`, `action`, `change`. Or take what `form.onSubmit()` returns.                                                                                                                                                                                                       |
| 2   | **A field that you leave out is still checked** and blocks the submit: show `hiddenErrors`.                                                                                                                                                                                                                                         |
| 3   | `fieldOf(def, "product")`: an unknown name is a type error and throws. An object with a label is **one** field; `fieldOf(def, "shipTo.city")` works only when `shipTo` has no label. An action or text: `fieldOf(def as FormDef, "help")`. All fields: `<AsIterator>` with `def`.                                                   |
| 4   | An element around each field. In our grid, the class `as-form-grid` on the parent, `<AsField>` directly in it.                                                                                                                                                                                                                      |
| 5   | Objects have no section around them here. To get it: Vue `provideAsNestedLevel()` after `useAsForm()`, React `<AsFieldScope levels={1}>` around the fields.                                                                                                                                                                         |
| 6   | `reset()` / `revert()`: fields that remember something need the `key` around them: Vue `remountKey`, React `useAsFormState().mountKey` in a component inside. When the button with the focus is gone or locked afterwards, set the focus yourself.                                                                                  |
| 7   | **While a request runs:** `loading` in the options (Vue `loading: () => props.saving`) refuses submits. If you lock the page with `inert`, `useAsBusyFocus` brings the focus back: Vue `useAsBusyFocus(() => root.value, () => props.saving)`, React `useAsBusyFocus(rootRef, saving)` with the ref on the element that is `inert`. |
| 8   | **A type with `@ui.form.submit.hidden`:** show your button only while `submitHidden` is false (Vue `form.submitHidden.value`, React `useAsFormState()`). Enter follows by itself: in Vue only with `@submit.prevent="form.onSubmit"` without `()`, in React with `{...form.formProps}`.                                             |

In React, a form without a single component of ours: [react-own-ui.md](react-own-ui.md).

## A dialog of your own

The focus goes to the first field, and back to the button after closing. Render the dialog only while it is open.

Vue:

```vue
<!-- src/FormDialog.vue -->
<script setup lang="ts">
import { AsForm, createDefaultTypes, focusFirstField, rememberFocus } from "@atscript/vue-form";
import type { FormDef } from "@atscript/ui";
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";

defineProps<{ def: FormDef; formData: { value: unknown }; title: string }>();
const emit = defineEmits<{ submit: [data: unknown]; close: [] }>();

const types = createDefaultTypes();
const dialog = useTemplateRef<HTMLDialogElement>("dialog");
let giveBack: (() => void) | undefined;

onMounted(() => {
  giveBack = rememberFocus();
  dialog.value?.showModal();
  dialog.value?.focus(); // first the dialog itself
  focusFirstField(dialog.value);
});
onBeforeUnmount(() => {
  dialog.value?.close();
  giveBack?.();
});
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="emit('close')">
    <AsForm :def="def" :form-data="formData" :types="types" @submit="(d) => emit('submit', d)" />
    <button type="button" @click="emit('close')">Close</button>
  </dialog>
</template>
```

React: the same calls in one `useLayoutEffect(() => { …; return () => { dialog.close(); giveBack(); }; }, [])`, and `onCancel={(event) => { event.preventDefault(); onClose(); }}`.

- `focusFirstField()` does nothing while something else in the dialog has the focus. When the form comes later, call it again then. It passes over a picker that holds a value, unless there is no other field.
- A form that is on the page before the dialog opens: the browser focuses its first input itself, and a picker opens its list. Set `dialog.inert = true` before `showModal()` and `false` right after it.
- Safari gives a clicked button no focus: `rememberFocus(event.currentTarget)` in the click handler.
- **Reka UI:** in `open-auto-focus` call `event.preventDefault()`, focus the dialog, `focusFirstField()`. It gives the focus back itself.
- **Radix:** the same in `onOpenAutoFocus`; for the way back `onCloseAutoFocus={useAsFocusReturn(open)}`, also for a dialog opened from a menu.
