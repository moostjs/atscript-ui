# Validation and errors

Rules stand in the type. The form checks them while the user types and at the submit; a server with the same type checks `@meta.*` and `@expect.*` again. **`@ui.form.validate` runs in the browser only.**

## Required

| Field                              | A new form refuses it empty?                                     |
| ---------------------------------- | ---------------------------------------------------------------- |
| number, `decimal`, date, reference | yes: "Must not be empty", or your `@expect.message`              |
| `string`                           | **no**: add `@meta.required 'message'`                           |
| `string.email`, a pattern          | yes, with the message of the format; with `@meta.required` yours |
| `boolean`                          | no; with `@meta.required` it has to be ticked                    |
| list                               | no: add `@expect.minLength 1, 'message'`                         |

On a number `@meta.required` does not compile.

```atscript
export interface Order {
    @meta.label 'Email'
    @normalize.trim
    @normalize.lowercase
    @meta.required 'Where do we send the receipt?'
    email: string.email

    @meta.label 'Pieces'
    @expect.message 'How many?'
    @expect.min 1, 'At least one'
    pieces: number.int

    @meta.label 'Voucher'
    @expect.pattern '^SHOP-[0-9]+$', 'i', 'A voucher begins with SHOP-'
    voucher?: string

    @meta.label 'Total'
    @ui.form.validate '(v) => v == null || Number(v) >= 0 || "Not below zero"'
    total: decimal

    @meta.label 'Status'
    @ui.form.validate '(v, data) => v !== "shipped" || !!data.trackingCode || "A shipped order needs a tracking code"'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Tracking code'
    trackingCode?: string
}
```

- `@expect.min` / `.max` do not compile on `decimal`, `long` and dates: a rule as at `total`, repeated on the server, or a `number` with `@db.column.precision`. On an amount in cents (`@db.amount.minor` at a `number.int`) they work, in cents: `@expect.min 100` is one euro.
- `@normalize.*`: rules and submit see the clean text, the input keeps what was typed.
- Texts of your own in another language, built-in messages: [i18n.md](../../atscript-ui/references/i18n.md).

## Rules of your own

`@ui.form.validate '(v, data, context, entry, t) => true or "message"'`, after `installDynamicResolver()` ([dynamic-fields.md](dynamic-fields.md#install)).

- **Your rule is asked first**, then `@meta.required`, then `@expect.*`; one message shows. So let an empty value pass: `!v || …`.
- **Put a rule for two fields at one that always has a value.** While an optional field is empty, its rules do not run. Above: at `status`, not at `trackingCode`.
- **Above the interface** it is a rule of the whole form, with the path `__form` and its message above the button. Let empty fields pass, and read `v`, not `data`: when another form contains this type, `data` is that whole form and the message stands at the field.

```atscript
@ui.form.validate '(v) => !v.due || !v.ordered || v.due >= v.ordered || "Due before it was ordered"'
export interface Delivery {
    ordered: string.day
    due: string.day
}
```

## When a message appears

`firstValidation`: `"on-change"` (default, from the first change of the field on), `"touched-on-blur"` (changed and left), `"on-blur"` (left), `"on-submit"`, `"none"`: **never, and a submit then sends everything unchecked**.

After the first submit each field follows every change. A row added later is quiet until its fields are changed or left, or the next submit. Closed sections with an error open at a refused submit.

## Errors of the server

`errors` takes messages by path: `{ email: "Taken", "shipTo.street": "Unknown", "lines.0.pieces": "Only 3 left", __form: "Not saved" }`. The client of Atscript DB has the paths ready:

```ts
// src/errors-of.ts
import { ClientError } from "@atscript/db-client";

export function errorsOf(error: unknown) {
  const found: Record<string, string> = {};
  if (error instanceof ClientError) {
    for (const { path, message } of error.errors) found[path || "__form"] = message;
  }
  if (Object.keys(found).length === 0) found.__form = "The order was not saved. Try again.";
  return found;
}
```

**`serverErrors()` words them for the form.** Amounts in cents (`@db.amount.minor`): the server answers "Expected minimum 100, got 50", the user reads "€1.00, got €0.50" (also for the limit of an `$inc` / `$dec` / `$mul`, codes `FIELD_OP_MIN` and the like). A unique index over several fields: the server answers `The combination of "title", "projectId" must be unique`, the user reads "A record with this Title and Project already exists" (code `UI_FORM_RECORD_EXISTS`). A reference to a record that is not there: `References a non-existent record in "projects"` becomes "This Project does not exist" (`UI_FORM_NOT_FOUND`, for several fields `UI_FORM_NOT_FOUND_TOGETHER`). Labels of the type; fields it does not have are left out:

```ts fragment
import { serverErrors, validatorErrorsToMap } from "@atscript/ui";

const refused = error instanceof ClientError ? error.errors : [];
const errors = validatorErrorsToMap(serverErrors(refused, { type: Order, data: order }));
```

`data` is the whole record, not a patch. The input forms of table actions do it by themselves, workflows the amounts.

A new record, Vue:

```vue
<!-- src/NewOrder.vue -->
<script setup lang="ts">
import { Client } from "@atscript/db-client";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { ref } from "vue";
import { errorsOf } from "./errors-of";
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
    errors.value = errorsOf(error);
  } finally {
    saving.value = false;
  }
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

React:

```tsx
// src/new-order.tsx
import { Client } from "@atscript/db-client";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState } from "react";
import { errorsOf } from "./errors-of";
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
      setErrors(errorsOf(error));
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
```

- `loading` keeps a second Enter from making a second order.
- **A `TransportError` means no answer**: nobody knows whether the record was saved. Say so.
- A message goes away when the user edits its field, not when a function or your code writes the value. If you load another record into the same form, empty `errors` too. **A new object shows all of them again**, so make one only for a new answer. `omitPaths(errors, new Set(["email"]))` of `@atscript/ui` takes entries out and keeps the object when there is nothing to take.
- When a row is removed from a list, the server's messages in this list go.
- The same without the prop: `setErrors({ … })` of the [form](forms.md#call-the-form-from-code).
- The errors of a `Validator` of yours as such an object: `validatorErrorsToMap(validator.errors)`.

## Where a message shows

At its field; a closed section opens. **Above the submit button** when no field on the page has the path: a hidden field, another shape of a union, a row that is gone, a field that your layout leaves out, a wrong path, `__form`. A message of your own there (`form.error` / `renderError`) has to list both:

```vue
<template #form.error="{ message, hiddenErrors, dismiss }">
  <div role="alert">
    <p v-if="message">{{ message }}</p>
    <p v-for="e of hiddenErrors" :key="e.path">{{ e.label }}: {{ e.message }}</p>
    <button type="button" @click="dismiss">Close</button>
  </div>
</template>
```

React: `renderError={({ message, hiddenErrors, dismiss }) => …}`.

## Hidden fields

**A hidden field is checked, and its value is sent**, as it was typed before. With `@meta.required` an empty one blocks each submit, with a message above the button. Put the condition into the rule:

```atscript
@meta.label 'It is a gift'
gift: boolean

@meta.label 'Greeting'
@ui.form.fn.hidden '(v, data) => !data.gift'
@ui.form.validate '(v, data) => !data.gift || !!v || "Write a greeting"'
greeting: string
```

A number, a date and a reference are refused while empty, whatever the rule says: make them optional and put the rule at `gift`: `(v, data) => !v || !!data.wrapUntil || "Until when?"`. Drop on the server what must not be stored.
