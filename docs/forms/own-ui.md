---
description: A Vue or React form in a layout of your own - each field where you put it, your own grid, error message and buttons, a form in your own dialog, and the focus while a request runs.
---

# A Form in Your Own Layout

`<AsForm>` puts one field below the other, or into its [grid](./grid-layout). When a form needs a layout of its own, write the `<form>` yourself and put each field where you want it. The fields, their rules and their errors stay ours.

| You want                                    | Take                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| another title, error message, submit button | [the parts around the fields](./customization#around-the-fields)                                             |
| another input for some fields               | [Your Own Field Component](./custom-components)                                                              |
| your own place for each field               | this page                                                                                                    |
| not one component of ours                   | with React [Hooks Only](./own-ui-react). With Vue, write the [components of the fields](./custom-components) |

## Fields by name

```atscript
// src/order.as
@ui.form.submit.text 'Place the order'
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    pieces: number.int

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string

        @meta.label 'City'
        city: string
    }

    @meta.label 'Note'
    note?: string
}
```

:::: vue

`useAsForm()` runs the form, and `<AsField>` shows one field:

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
  def: () => def,
  formData: () => formData,
  types: () => types,
  emits: { submit: (order) => emit("save", order) },
});
const { remountKey, formError, hiddenErrors, submitText, submitDisabled } = form;
</script>

<template>
  <form method="post" @submit.prevent="form.onSubmit">
    <div :key="remountKey" class="two-columns">
      <div>
        <AsField :field="fieldOf(def, 'product')" />
        <AsField :field="fieldOf(def, 'pieces')" />
      </div>
      <div>
        <AsField :field="fieldOf(def, 'shipTo')" />
        <AsField :field="fieldOf(def, 'note')" />
      </div>
    </div>
    <div v-if="formError || hiddenErrors.length" role="alert">
      <p v-if="formError">{{ formError }}</p>
      <p v-for="error in hiddenErrors" :key="error.path">{{ error.label }}: {{ error.message }}</p>
    </div>
    <button type="submit" :disabled="submitDisabled">{{ submitText }}</button>
  </form>
</template>

<style>
.two-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2em;
}
</style>
```

::: warning Without `emits`, a click on the button does nothing you can see
The form checks the data, but nobody gets it. `emits` takes `submit`, `error`, `action` and `change`. Or read what `form.onSubmit()` [returns](./form-control#the-outcome-of-submit).
:::

::::

::: react

`<AsFormRoot>` runs the form and adds no markup. `<AsField>` shows one field:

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
      <form {...form.formProps}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2em" }}>
          <div>
            <AsField field={fieldOf(def, "product")} />
            <AsField field={fieldOf(def, "pieces")} />
          </div>
          <div>
            <AsField field={fieldOf(def, "shipTo")} />
            <AsField field={fieldOf(def, "note")} />
          </div>
        </div>
        <OrderEnd />
      </form>
    </AsFormRoot>
  );
}

function OrderEnd() {
  const { formError, hiddenErrors, submitText, submitDisabled } = useAsFormState();
  return (
    <>
      {(formError || hiddenErrors.length > 0) && (
        <div role="alert">
          {formError && <p>{formError}</p>}
          {hiddenErrors.map((error) => (
            <p key={error.path}>
              {error.label}: {error.message}
            </p>
          ))}
        </div>
      )}
      <button type="submit" disabled={submitDisabled}>
        {submitText}
      </button>
    </>
  );
}
```

`useAsFormState()` reads what the form shows, and works only inside of `<AsFormRoot>`. That is why the end of the form is a component of its own.

One `useAsForm()` belongs to one form on the page. For two forms call it twice.

:::

- **`fieldOf(def, "product")`** finds a field by its name. TypeScript refuses a name that the type does not have, and at run time an error lists the right ones. For an [action](./actions), which the data does not have, write `fieldOf(def as FormDef, "help")`.
- **An object with a label is one field**, here `shipTo`. To place its fields one by one, give it [a component](./container-components#an-object-of-your-own). The fields of an object [without a label](./nested-objects#section-or-namespace) belong to the form: `fieldOf(def, "shipTo.city")`.

::: warning A field that you leave out is still checked
Its error stops the submit. Show `hiddenErrors`, as above, or the user does not learn why nothing happens.
:::

To show all fields in a loop, take `<AsIterator>` with the `def`, or `def.fields`.

## A type without a submit button

A type can say that its form has [no submit button](./actions#no-submit-button). If your page shows types that may do so, ask for `submitHidden`:

::: vue

```vue
<button v-if="!form.submitHidden.value" type="submit">Save</button>
```

Write `@submit.prevent="form.onSubmit"`, without `()`, as above. The form then gets the event and can tell an Enter from a click: with the button hidden, Enter does nothing.

:::

::: react

```tsx fragment
const { submitHidden, submitText } = useAsFormState();
return submitHidden ? null : <button type="submit">{submitText}</button>;
```

With `{...form.formProps}` on your `<form>`, Enter does nothing while the button is hidden.

:::

## Your own grid

A field has the class of its width in our 12 columns with it. Directly in a grid of yours it takes a whole row. So put a `<div>` around each field, or around a group, as above.

For our grid, give the element around the fields the class `as-form-grid`. Then the fields use [`@ui.form.grid.colSpan`](./grid-layout).

## Sections

`shipTo` above shows its title and its fields, without a section to open and close. Your form stands in the place of ours, and that is what the form counts as the outermost level. To get sections:

::: vue

Call `provideAsNestedLevel()` next to `useAsForm()`:

```ts fragment
import { provideAsNestedLevel, useAsForm } from "@atscript/vue-form";

const form = useAsForm({/* as above */});
provideAsNestedLevel();
```

:::

::: react

Put `<AsFieldScope levels={1}>` around the fields:

```tsx fragment
<AsFieldScope levels={1}>
  <AsField field={fieldOf(def, "shipTo")} />
</AsFieldScope>
```

:::

## Reset the form

`form.reset()` and `form.revert()` give the fields other values. Some of them also remember something of their own, such as the text typed into a search, or the other shape of a union.

::: vue

`remountKey` as the `key` around the fields, as above, starts them anew. When the user has pressed a button in the form that is gone or locked afterwards, set the focus yourself: `<AsForm>` does that, your form does not.

:::

::: react

Give the element around the fields `useAsFormState().mountKey` as its `key`, in a component inside of `<AsFormRoot>`, and they start anew. When the user has pressed a button in the form that is gone or locked afterwards, set the focus yourself: `<AsForm>` does that, your form does not.

:::

## While a request runs

With `loading` nothing submits the form. If you also lock it with `inert`, the browser takes the focus away from the field. `useAsBusyFocus()` brings it back when the form is free again:

::: vue

```vue
<!-- src/LockedForm.vue -->
<script setup lang="ts">
import { AsIterator, useAsBusyFocus, useAsForm, type TAsTypeComponents } from "@atscript/vue-form";
import type { FormDef } from "@atscript/ui";
import { useTemplateRef } from "vue";

const props = defineProps<{
  def: FormDef;
  formData: { value: unknown };
  types: TAsTypeComponents;
  saving: boolean;
}>();
const emit = defineEmits<{ submit: [data: unknown] }>();

const root = useTemplateRef<HTMLFormElement>("root");
const form = useAsForm({
  def: () => props.def,
  formData: () => props.formData,
  types: () => props.types,
  loading: () => props.saving,
  emits: { submit: (data) => emit("submit", data) },
});
useAsBusyFocus(
  () => root.value,
  () => props.saving,
);
</script>

<template>
  <form ref="root" method="post" :inert="saving" @submit.prevent="form.onSubmit">
    <AsIterator :key="form.remountKey.value" :def="def" />
    <button type="submit">Save</button>
  </form>
</template>
```

:::

::: react

```tsx
// src/locked-form.tsx
import {
  AsFormRoot,
  AsIterator,
  useAsBusyFocus,
  useAsForm,
  type AsTypeComponents,
  type FormDef,
} from "@atscript/react-form";
import { useRef } from "react";

export function LockedForm(props: {
  def: FormDef;
  formData: { value: unknown };
  types: AsTypeComponents;
  saving: boolean;
  onSubmit: (data: unknown) => void;
}) {
  const { def, formData, types, saving, onSubmit } = props;
  const form = useAsForm({ def, formData, loading: saving, onSubmit });
  const root = useRef<HTMLDivElement>(null);
  useAsBusyFocus(root, saving);
  return (
    <AsFormRoot form={form} types={types}>
      <div ref={root} inert={saving}>
        <form {...form.formProps}>
          <AsIterator def={def} />
          <button type="submit">Save</button>
        </form>
      </div>
    </AsFormRoot>
  );
}
```

:::

`<AsForm>` does all of this with its own [`loading`](./form-control).

## A dialog of your own

A form in a dialog needs two things: the focus goes to the first field when the dialog opens, and back to the button when it closes. `focusFirstField()` and `rememberFocus()` do that:

::: vue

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
  dialog.value?.focus();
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

:::

::: react

```tsx
// src/form-dialog.tsx
import {
  AsForm,
  createDefaultTypes,
  focusFirstField,
  rememberFocus,
  type FormDef,
} from "@atscript/react-form";
import { useLayoutEffect, useRef, type SyntheticEvent } from "react";

const types = createDefaultTypes();

export function FormDialog(props: {
  def: FormDef;
  formData: { value: unknown };
  title: string;
  onSubmit: (data: unknown) => void;
  onClose: () => void;
}) {
  const { def, formData, title, onSubmit, onClose } = props;
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const giveBack = rememberFocus();
    dialog.showModal();
    dialog.focus();
    focusFirstField(dialog);
    return () => {
      dialog.close();
      giveBack();
    };
  }, []);

  function onCancel(event: SyntheticEvent) {
    event.preventDefault();
    onClose();
  }
  return (
    <dialog ref={ref} aria-label={title} onCancel={onCancel}>
      <AsForm def={def} formData={formData} types={types} onSubmit={onSubmit} />
      <button type="button" onClick={onClose}>
        Close
      </button>
    </dialog>
  );
}
```

:::

Render it only while it is open. The Escape key and the button call "close", and your page takes it away.

- **Focus the dialog first**, as above. `focusFirstField()` does nothing when something in the dialog has the focus already, so that it never takes it from the user.
- **It passes over a picker that holds a value**, so a stored record opens on the next field. The picker gets the focus only if there is no other field.
- **A form that is on the page before the dialog opens:** the browser focuses its first input by itself, and a picker opens its list. Set `dialog.inert = true` before `showModal()`, and `false` right after it.
- **A form that comes later:** call `focusFirstField()` again when it is there.
- **Safari** gives a clicked button no focus. Hand the button over: `rememberFocus(event.currentTarget)` in the click handler.

::: vue

- **With [Reka UI](https://reka-ui.com/docs/components/dialog)**, the dialog gives the focus back by itself. In its `open-auto-focus` event call `event.preventDefault()`, focus the dialog, then `focusFirstField()`.

:::

::: react

- **With [Radix](https://www.radix-ui.com/primitives/docs/components/dialog)**, call `event.preventDefault()` in `onOpenAutoFocus`, focus the dialog, then `focusFirstField()`. For the way back pass `useAsFocusReturn(open)` as `onCloseAutoFocus`. It also works for a dialog that was opened from a menu, whose entry is gone by then.

:::

## Next steps

- [Submit, Reset and Load from Code](./form-control)
- [Your Own Field Component](./custom-components)
- The functions in full: [Vue](/api/vue-form#useasform-options), [React](/api/react-form#useasform-options)
