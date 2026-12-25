---
description: Drive a form from your own code - submit it from a button elsewhere and use the outcome, check two forms at once, empty it, load another record, and lock it while a request runs.
---

# Submit, Reset and Load from Code

A form works with its own button. When your page has a button somewhere else, two forms, or a list of records to go through, you call the form from your code.

## Get hold of the form {#programmatic-control}

```atscript
// src/order.as
@meta.label 'Order'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.date

    @meta.label 'Note'
    note?: string
}
```

::: vue

Put a `ref` on the form, with the type `AsFormExposed`:

```vue
<!-- src/NewOrder.vue -->
<script setup lang="ts">
import {
  AsForm,
  type AsFormExposed,
  createAsFormDef,
  createDefaultTypes,
} from "@atscript/vue-form";
import { ref } from "vue";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const form = ref<AsFormExposed<typeof formData>>();

function save(order: Order) {
  console.log(order);
}
</script>

<template>
  <button type="button" @click="form?.reset()">Empty the form</button>
  <AsForm ref="form" :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

The [slots](./customization#slots-the-slotprops-bag) of the form get the same functions.

:::

::: react

`useAsForm` makes the form and returns its handle. Pass it on as `form`:

```tsx
// src/new-order.tsx
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function NewOrder() {
  const { def, formData } = useAsFormDef(Order);
  const form = useAsForm({ def, formData, onSubmit: save });

  function save(order: Order) {
    console.log(order);
  }

  return (
    <>
      <button type="button" onClick={() => form.reset()}>
        Empty the form
      </button>
      <AsForm form={form} types={types} />
    </>
  );
}
```

One handle is for one form on the page. A component inside the form gets it with `useAsFormContext()`.

:::

| Function           | Does                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `submit()`         | what the submit button does, and returns [the outcome](#the-outcome-of-submit)                       |
| `reset()`          | [empties the form](#what-reset-does), as for a new record                                            |
| `revert()`         | takes back the changes of the user, with [change tracking](./change-tracking#discard-changes-revert) |
| `setErrors({ … })` | shows [messages by path](./errors#external-errors), in place of those that were set before           |
| `clearErrors()`    | takes away all messages, and the form is quiet again until the next change or submit                 |
| `action(name)`     | [runs an action](./actions) of the form                                                              |

`submit()` also works in a form [without a submit button](./actions#no-submit-button).

For a button outside of the form, you need no code: give it the `id` of the form, as in [The submit button](./actions#customising-the-submit-button). Then Enter in a field works too.

## The outcome of a submit {#the-outcome-of-submit}

`submit()` calls your submit or error function, and returns the same as a value:

| Returned                    | When                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `{ ok: true, data }`        | the data is valid. `data` is what your submit function gets                          |
| `{ ok: false, errors }`     | it is not. `errors` is a list of `{ path, message }`                                 |
| `{ ok: false, errors: [] }` | the form is [locked](#lock-the-form). Nothing was checked and no function was called |

So a page with two forms can check both before it saves:

::: vue

```ts fragment
async function saveAll() {
  const order = orderForm.value!.submit();
  const address = addressForm.value!.submit();
  if (order.ok && address.ok) await save(order.data, address.data);
}
```

:::

::: react

```ts fragment
async function saveAll() {
  const order = orderForm.submit();
  const address = addressForm.submit();
  if (order.ok && address.ok) await save(order.data, address.data);
}
```

:::

Submit both first, and compare afterwards. With `orderForm.submit().ok && addressForm.submit().ok` the second form shows its messages only when the first one is valid.

`submit()` does not wait for your submit function. A save that the server refuses is not in the outcome.

::: warning
With [`firstValidation="none"`](./validation#when-does-validation-fire) nothing is checked, and `ok` is always `true`.
:::

## Empty the form {#what-reset-does}

`reset()` gives every field the value of a **new** record, also in a form for a stored one. To go back to the stored record, use [`revert()`](./change-tracking#discard-changes-revert).

- Each field gets its [start value](./hello-world#start-values). Optional objects are switched off, and added rows are gone.
- References, dates and fields that the [database fills](./optional-fields#fields-the-database-fills) are empty, unless they have a `@meta.default`.
- **What the form does not show stays as it is**: the version, related rows, and other properties of your data.
- Messages go away. Only an error of the server stays, at a field whose value has not changed, and in `__form`. Take these out of your `errors` yourself.
- With change tracking the empty form counts as unchanged. So a save does not empty the stored fields.

The focus stays in the form. If the button that was clicked goes off, or the field with the focus is gone, the first field gets it.

## Show another record {#another-record-in-the-same-form}

Give each record a form of its own, with a `key`:

::: vue

```vue
<OrderEditor :key="id" :id="id" />
```

:::

::: react

```tsx fragment
<OrderEditor key={id} id={id} />
```

:::

::: warning Without a key, the form stays the same
You can also put the data of another record into the same form. But then the messages of the last submit stay at the fields, so call `clearErrors()`. Unsaved changes are replaced, and the answer to a running save may arrive when another record is there already.
:::

## Lock the form {#lock-the-form}

With `loading` the form cannot be used: a layer lies over it, and nothing submits it, neither a button elsewhere nor `submit()`. Use it until the record has arrived, or during a save in which nobody should type:

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" :loading="saving" @submit="save" />
```

:::

::: react

```tsx fragment
const form = useAsForm({ def, formData, loading: saving, onSubmit: save });
```

`<AsForm>` without a handle has `loading` as a prop.

:::

Afterwards the focus goes back to where it was. If this field is gone, the first field with an error gets it, or else the first one that can be edited. When the user has moved the focus out of the form in the meantime, it stays there.

A long save is nicer without the lock, when the user can type on: see [Save and Conflicts](./saving-edits).

## Next steps

- [Errors from the Server](./errors): what to show when a save is refused.
- [A Form in Your Own Layout](./own-ui): a form in a dialog, fields in your own places.
- [Actions](./actions): more buttons in the form.
