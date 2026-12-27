---
description: Show at the right field what the server has refused, such as a taken email - how to pass the errors in, where they appear when the field is hidden or gone, and a banner of your own.
---

# Errors from the Server

Only the server knows that an email is taken or that a customer is blocked. You pass its answer to the form as `errors`, and each message stands at its field.

## Pass them to the form {#external-errors}

An object with the path of the field and the message. `__form` is for a message that belongs to no field:

```js
{
  email: "This email is taken",
  "shipTo.street": "We cannot find this street",
  "lines.0.pieces": "Only 3 left",
  __form: "The order was not saved",
}
```

With the [client of Atscript DB](https://db.atscript.dev/http/client), the answer already has the paths:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Email'
    email: string.email

    @meta.label 'Deposit'
    @db.amount.minor 'EUR'
    @expect.min 500
    deposit: number.int
}
```

::: vue

```vue
<!-- src/NewOrder.vue -->
<script setup lang="ts">
import { Client, ClientError } from "@atscript/db-client";
import { serverErrors, validatorErrorsToMap } from "@atscript/ui";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { ref } from "vue";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const errors = ref<Record<string, string>>({});
const saving = ref(false);

async function save(order: Order) {
  errors.value = {};
  saving.value = true;
  try {
    await client.insert(order);
  } catch (error) {
    errors.value = errorsOf(error, order); // [!code highlight]
  } finally {
    saving.value = false;
  }
}

function errorsOf(error: unknown, data: Order) {
  const refused = error instanceof ClientError ? error.errors : [];
  const found = validatorErrorsToMap(serverErrors(refused, { type: Order, data }));
  if (Object.keys(found).length === 0) found.__form = "The order was not saved. Try again.";
  return found;
}
</script>

<template>
  <AsForm
    :def="def"
    :form-data="formData"
    :types="types"
    :errors="errors"
    :loading="saving"
    @submit="save"
  />
</template>
```

:::

::: react

```tsx
// src/new-order.tsx
import { Client, ClientError } from "@atscript/db-client";
import { serverErrors, validatorErrorsToMap } from "@atscript/ui";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState } from "react";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();

export function NewOrder() {
  const { def, formData } = useAsFormDef(Order);
  const [errors, setErrors] = useState<Record<string, string>>();
  const [saving, setSaving] = useState(false);

  async function save(order: Order) {
    setErrors(undefined);
    setSaving(true);
    try {
      await client.insert(order);
    } catch (error) {
      setErrors(errorsOf(error, order)); // [!code highlight]
    } finally {
      setSaving(false);
    }
  }

  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      errors={errors}
      loading={saving}
      onSubmit={save}
    />
  );
}

function errorsOf(error: unknown, data: Order) {
  const refused = error instanceof ClientError ? error.errors : [];
  const found = validatorErrorsToMap(serverErrors(refused, { type: Order, data }));
  if (Object.keys(found).length === 0) found.__form = "The order was not saved. Try again.";
  return found;
}
```

:::

- **`loading` locks the form** while the request runs. Without it, a second Enter makes a second order.
- **`validatorErrorsToMap()`** makes the object from the list of the server. An entry without a path is about the whole record, so it goes to `__form`. When a path is there twice, its first message counts.
- **`serverErrors()`** makes the messages fit the form: [amounts](#amounts-in-cents) and the [labels of its fields](#labels-of-the-fields). When the server only asks to come back later (429 or 503 with `Retry-After`), its list is empty, and the text of your own shows.
- When there was **no answer** at all, the client throws a [`TransportError`](https://db.atscript.dev/http/client#errors). Then nobody knows whether the order was saved: say so, and see [No answer](./saving-edits#no-answer).
- Also a field that the user may not write comes back with its path.

In a [workflow](/workflows/form-input#refuse-a-valid-answer) you do not need this: the errors arrive at the fields by themselves. The [form of a table action](/tables/actions#input-forms) does all of it, too.

### Amounts in cents {#amounts-in-cents}

The server counts [amounts in cents](./locale#cents) in cents, so it answers "Expected minimum 500, got 50". The user has typed `0.50`, and reads "Expected minimum €5.00, got €0.50" with `serverErrors()`. So it is with the limit of an [`$inc` or `$dec`](https://db.atscript.dev/api/update-patch#field-op-limits): "The result must be at least €5.00".

- `data` is the record that was refused, with the currency in it. After a patch, pass the whole data of the form.
- Texts of your own stay as they are, and so do all errors of other fields.

### The labels of the fields {#labels-of-the-fields}

Two messages of the server name fields and tables as your code does. With `serverErrors()` the user reads the labels:

| Refused                                                                                                  | The server says                                                 | The user reads                                      |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------- |
| the same values in a [unique index over two fields](https://db.atscript.dev/api/indexes), at both fields | `The combination of "title", "projectId" must be unique`        | A record with this Title and Project already exists |
| a reference to a record that is not there                                                                | `References a non-existent record in "projects"`                | This Project does not exist                         |
| the same, for a reference of several fields                                                              | `"country", "city" reference a non-existent record in "places"` | This combination of Country and City does not exist |

- The words are the labels of the type (`@meta.label`), in the language of the app. A field that the type does not have, such as the tenant, is left out.
- Translate the sentences with their [codes](/api/ui-text-codes): `UI_FORM_RECORD_EXISTS`, `UI_FORM_NOT_FOUND` and `UI_FORM_NOT_FOUND_TOGETHER`. Without a translation, a message that your server has translated or worded itself stays.
- One unique field keeps the message of the server: "Value must be unique". So does a reference when the database cannot say which one of several is wrong (`params.ambiguous`).

## How long they stay

- **A message goes away when the user changes its field**, or something inside it. The others stay. A value that a function computes, or that your code writes, does not take it away.
- If you load another record into the same form, empty `errors` as well.
- When a row is removed from a list, the server's messages in this list go away, because the rows have moved.
- **A new object shows all its messages again**, also those that were gone. So make a new one only when the server has answered again.
- The message of `__form` has a button to close it.

If you keep the errors in a store and take out entries yourself, use [`omitPaths(errors, paths)`](/api/ui-forms) of `@atscript/ui`. It returns the same object when there was nothing to take out, so nothing shows again.

From your code, `setErrors({ … })` of the form does the same without the prop: see [Submit, Reset and Load from Code](./form-control).

## Where a message shows {#where-an-error-shows}

No message gets lost, wherever its path leads:

::: picture
![The form of an order after a refused save. The email and the street have a red border and a message below. Above the button a red box says "The order was not saved" and "Greeting: Write a greeting".](/pictures/forms-errors.webp)

After one refused save.

1. **At its field.**
2. **At its field in a section.** The section was closed, and has opened.
3. **Above the button** stands what belongs to no visible field: the message of the form, and that of a hidden field with its label.

:::

| The path is that of                                                       | The message shows                             |
| ------------------------------------------------------------------------- | --------------------------------------------- |
| a field on the page                                                       | at the field                                  |
| a field in a closed section                                               | at the field, and the section opens           |
| a [hidden field](#errors-of-hidden-fields)                                | above the button, with the label of the field |
| a field that is not there: another variant of a union, a row that is gone | above the button, with the closest label      |
| a field that [your own layout](./own-ui) leaves out                       | above the button, with the label of the field |
| no field of the form, for example after a typing mistake                  | above the button, with the path               |
| `__form`, or an empty path                                                | above the button                              |

This is so for all errors: those of your rules, of the server and of `setErrors()`.

### Hidden fields {#errors-of-hidden-fields}

**A hidden field is validated too**, as on the server:

```atscript
export interface GiftOrder {
    @meta.label 'It is a gift'
    gift: boolean

    @meta.label 'Greeting'
    @meta.required 'Write a greeting'
    @ui.form.fn.hidden '(v, data) => !data.gift' // [!code highlight]
    greeting: string
}
```

::: warning This form cannot be submitted without a gift
The greeting is hidden and empty, so the submit is refused, and above the button stands "Greeting: Write a greeting". The user can do nothing about it.
:::

Put the condition into [a rule](./validation#your-own-rule), in place of `@meta.required`:

```atscript
export interface GiftOrder {
    @meta.label 'It is a gift'
    gift: boolean

    @meta.label 'Greeting'
    @ui.form.fn.hidden '(v, data) => !data.gift'
    @ui.form.validate '(v, data) => !data.gift || !!v || "Write a greeting"' // [!code highlight]
    greeting: string
}
```

A number, a date and a reference are refused while they are empty, whatever the rule says. Make such a field optional, and put the rule at a field that always has a value, here at `gift`: `(v, data) => !v || !!data.wrapUntil || "Until when?"`.

What was typed before the field was hidden stays in the data and is sent. Drop it [on the server](https://db.atscript.dev/http/write-hooks#onwrite) if it must not be stored.

## Your own banner {#your-own-banner}

The place above the button can be yours. You get the message of the form and the list of messages without a visible field:

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" :errors="errors" @submit="save">
  <template #form.error="{ message, hiddenErrors, dismiss }">
    <div role="alert">
      <p v-if="message">{{ message }}</p>
      <p v-for="e of hiddenErrors" :key="e.path">{{ e.label }}: {{ e.message }}</p>
      <button type="button" @click="dismiss">Close</button>
    </div>
  </template>
</AsForm>
```

:::

::: react

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  types={types}
  errors={errors}
  onSubmit={save}
  renderError={({ message, hiddenErrors, dismiss }) => (
    <div role="alert">
      {message && <p>{message}</p>}
      {hiddenErrors.map((e) => (
        <p key={e.path}>
          {e.label}: {e.message}
        </p>
      ))}
      <button type="button" onClick={dismiss}>
        Close
      </button>
    </div>
  )}
/>
```

:::

Show `hiddenErrors` too. Otherwise a submit can be refused, and the user sees no reason.

## Next steps

- [An Edit Page from Start to End](./canonical-example): the errors of a save together with everything else.
- [Save and Conflicts](./saving-edits): when somebody else was faster.
- [Errors](https://db.atscript.dev/http/errors) of Atscript DB: what the server sends, and how your own rule names a field.
