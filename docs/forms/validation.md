---
description: Rules for the fields of a form - required fields, limits and patterns from annotations, your own rules that compare fields, trimmed text, and when a message appears.
---

# Validation

You write the rules into the type, and the form checks them while the user types and again at the submit. Your server can check the same type, so the rules of `@meta` and `@expect` exist only once.

```atscript
// src/order.as
export interface Order {
    @meta.label 'Email'
    @meta.required 'Where do we send the receipt?' // [!code highlight]
    email: string.email

    @meta.label 'Pieces'
    @expect.message 'How many?'
    @expect.min 1, 'At least one' // [!code highlight]
    pieces: number.int

    @meta.label 'Note'
    @expect.maxLength 200, 'At most 200 characters' // [!code highlight]
    note?: string

    @meta.label 'I accept the terms'
    @meta.required 'Please accept the terms' // [!code highlight]
    accepted: boolean
}
```

The last argument of a rule is your message. Without it there is a built-in one, which you can [translate](/guide/i18n#validation-messages-in-the-browser).

::: danger The browser is not a check
A client can send a request without your form. The server has to check too. With [Atscript DB](https://db.atscript.dev/api/validation) and in a [workflow](/workflows/form-input) it does so with the rules of `@meta` and `@expect`. For other routes of Moost there is [a pipe](https://moost.org/validation/); elsewhere, [validate the data](https://atscript.dev/packages/typescript/validation) with the type. **`@ui.form.validate` runs in the browser only.**
:::

## Required fields {#a-required-field-left-empty}

| Field                                                | A new form refuses it empty?                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| number, `decimal`, date, reference: `pieces: number` | yes: "Must not be empty", or your `@expect.message`                           |
| text: `street: string`                               | **no.** An empty text is a text. Add `@meta.required`                         |
| text with a format or a pattern: `string.email`      | yes, but the message is that of the format. With `@meta.required` it is yours |
| checkbox: `accepted: boolean`                        | no. With `@meta.required` it has to be ticked                                 |
| a list: `lines: OrderLine[]`                         | no. Add `@expect.minLength 1`                                                 |

`@meta.required` is for text and booleans; on a number the compiler refuses it. A field with `?` may stay empty, and then none of its rules run: see [Optional and Empty Fields](./optional-fields).

## Limits and patterns

| Annotation                                                | For                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------ |
| `@expect.min 1`, `@expect.max 99`                         | numbers. `exclusiveMin` and `exclusiveMax` refuse the limit itself |
| `@expect.minLength 3`, `@expect.maxLength 200`            | texts and lists                                                    |
| `@expect.pattern '^[A-Z]{2}$', '', 'Two capital letters'` | texts. The second argument is for flags, such as `'i'`             |
| `@expect.array.uniqueItems`                               | lists                                                              |

All of them, with the order of the checks: [Validation Rules](https://atscript.dev/packages/typescript/validation-rules).

### Amounts of money {#limits-of-numbers}

`@expect.min` works on a `number`, not on a `decimal`, a `long` or a date: their values are [texts](https://atscript.dev/packages/typescript/validation-rules#decimal-and-long), and the compiler refuses it. So the rule depends on [how the amount is stored](./locale#money):

```atscript
@meta.label 'Deposit'
@db.amount.minor 'EUR'
@expect.min 100 // one euro // [!code highlight]
deposit: number.int

@meta.label 'Total'
@ui.form.validate '(v) => v == null || Number(v) >= 0 || "Not below zero"'
total: decimal
```

- **An amount in [cents](./locale#cents) is compared in cents**, also in `@ui.form.validate`. The browser and the server check `@expect.min`. The built-in message says it in euros, "Expected minimum €1.00, got €0.50", while a text of your own is shown as it is.
- **For a `decimal`** the rule is a function, which runs in the browser only. Check the value [on the server](https://db.atscript.dev/http/write-rules) as well.
- A `number` that holds euros takes `@expect.min 1` too, but it is exact for about 15 digits only.

## Your own rule

`@ui.form.validate` takes a function as text. It returns `true`, or the message:

```atscript
@meta.label 'Voucher'
@meta.required 'Enter the code'
@ui.form.validate '(v) => !v || v.startsWith("SHOP-") || "A voucher begins with SHOP-"'
voucher: string
```

::: warning Install the functions first
Without `installDynamicResolver()` at the start of your app, these rules are ignored **without a message**. See [Install the resolver](./dynamic-fields#install-the-resolver).
:::

**Your rule is asked first**, then `@meta.required`, then `@expect.*`, and one message shows. So the rule also gets an empty value. Let it pass, as with `!v ||` above, and leave it to `@meta.required`.

Several `@ui.form.validate` lines run in their order, and the first message wins.

## Compare two fields

The second argument is the data of the whole form:

```atscript
export interface Order {
    @meta.label 'Status'
    @ui.form.validate '(v, data) => v !== "shipped" || !!data.trackingCode || "A shipped order needs a tracking code"' // [!code highlight]
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Tracking code'
    trackingCode?: string
}
```

::: warning Put it at a field that always has a value
At `trackingCode` this rule would not run in a new form: the field is optional, and while it is empty its rules are skipped. So it stands at `status`.
:::

### A rule of the whole form {#form-level-errors}

When a rule belongs to no single field, write it above the interface. Its message stands above the submit button:

```atscript
@ui.form.validate '(v) => !v.due || !v.ordered || v.due >= v.ordered || "Due before it was ordered"' // [!code highlight]
export interface Delivery {
    @meta.label 'Ordered'
    ordered: string.day

    @meta.label 'Due'
    due: string.day
}
```

- **Let empty fields pass,** as above. Their own messages say that they are missing.
- It is first checked at the submit, and then with every change, so the message goes away by itself.
- The rules of the fields are checked too.
- In the list of errors its path is `__form`.
- **Read the fields from `v`, not from `data`.** When another form contains a `Delivery` as a field, the rule belongs to this field, and its message stands there. `v` is still the delivery, while `data` is the whole other form.

## Spaces and capitals {#normalized-before-validation}

```atscript
@meta.label 'Email'
@normalize.trim // [!code highlight]
@normalize.lowercase // [!code highlight]
email: string.email
```

A user types `" Ann@Example.com "`. The rules judge `ann@example.com`, and your submit function gets this too. The input keeps what the user has typed. To show the clean text after a save, [put the stored row into the form](./saving-edits).

There is `@normalize.uppercase` as well: see [what each one changes](https://atscript.dev/packages/typescript/clean-input#what-normalizefortype-changes). [Actions](./actions) get the clean data too, but it is not validated.

**A field that the type does not have**, in a row that you have loaded for example, is no error in the form and is submitted too. The server decides what happens to it, by [`@expect.unknownProps`](https://atscript.dev/packages/typescript/validation-rules#unknown-fields) in the type.

## When a message appears {#when-does-validation-fire}

By default a new form is quiet. A field shows its error as soon as the user has changed it, and all fields show theirs at a submit. You can choose another moment:

| `firstValidation`   | A field shows errors                                 |
| ------------------- | ---------------------------------------------------- |
| `"on-change"`       | from the first change on. The default                |
| `"touched-on-blur"` | when the user has changed it and leaves it           |
| `"on-blur"`         | when the user leaves it, also without a change       |
| `"on-submit"`       | after the first submit                               |
| `"none"`            | never. **A submit then sends everything, unchecked** |

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" first-validation="on-submit" />
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} types={types} firstValidation="on-submit" />
```

:::

After the first submit every field follows each change. A row that is added to a list later is quiet again: each of its fields until the user changes or leaves it, or submits.

When a submit is refused, closed sections with an error open, and your error callback gets a list of `{ path, message }`:

::: vue

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes, type TAsFormError } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log("valid", order);
}
function refused(errors: TAsFormError[]) {
  console.log(errors); // [{ path: "email", message: "Where do we send the receipt?" }, …]
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" @error="refused" />
</template>
```

:::

::: react

```tsx
// src/order-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef, type TAsFormError } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);

  function save(order: Order) {
    console.log("valid", order);
  }
  function refused(errors: TAsFormError[]) {
    console.log(errors); // [{ path: "email", message: "Where do we send the receipt?" }, …]
  }

  return <AsForm def={def} formData={formData} types={types} onSubmit={save} onError={refused} />;
}
```

:::

## Next steps

- [Optional and Empty Fields](./optional-fields): what an emptied input holds, and what the database fills.
- [Errors from the Server](./errors): show what only the server can know.
- [Submit, Reset and Load from Code](./form-control): check several forms with one button.
