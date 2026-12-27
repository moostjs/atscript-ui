---
description: The parts of a form in Vue and React - the description made from the type, the data and the types map - with start values, the result of the submit, and a form for a stored record.
---

# Your First Form

The [Quick Start](/guide/quick-start) puts a form on the page. This page explains its parts and what you will need next: other start values, what you get when the user saves, and a form for a record that exists already.

```atscript
// src/order.as
@meta.label 'New order'
@ui.form.submit.text 'Place the order'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    @meta.default '1'
    pieces: number.int

    @meta.label 'Gift wrap'
    gift: boolean

    @meta.label 'Note'
    @ui.form.placeholder 'Ring twice'
    note?: string
}
```

::: vue

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes, type TAsFormError } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log("send this", order);
}
function refused(errors: TAsFormError[]) {
  console.log("not yet", errors);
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
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes(); // outside of the component

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={(order) => console.log("send this", order)}
      onError={(errors) => console.log("not yet", errors)}
    />
  );
}
```

:::

::: picture
![The form "New order" as it opens: an empty date, 1 piece, a checkbox, an empty note with the text "Ring twice", and the button "Place the order".](/pictures/forms-first.webp)

The form as it opens.

1. **`@meta.label`** above the type is its title.
2. **`@meta.default`** is the [start value](#start-values) of a field.
3. **`@ui.form.placeholder`** is a text in the empty input.
4. **`@ui.form.submit.text`** is the text of the button.

:::

All other [annotations](https://atscript.dev/packages/typescript/annotations) belong to the field below them.

## The three parts {#how-the-three-pieces-line-up}

| Part       | What it is                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `def`      | the description of the form: its fields with their order, rules and layout. It does not change while the user types                                  |
| `formData` | what the user types. It is a container with the order inside, `{ value: order }`, and the form writes into it                                        |
| `types`    | which component shows which kind of field. `createDefaultTypes()` has [one for each](./field-types); put [your own](./customization) in place of any |

::: vue

`createAsFormDef()` makes the first two. `formData` is reactive, so you can show its values elsewhere on the page. Always pass it: without `form-data` the form works, but starts without the values of `@meta.default`.

:::

::: react

`useAsFormDef()` makes the first two, and gives the same objects at each render. Always pass `formData`: without it the form works, but starts without the values of `@meta.default`. To show a value of the form elsewhere on the page, see [What Stays the Same](/guide/react-renders).

:::

## Start values

The form above starts with this data:

```js
{ value: { pieces: 1, gift: false } }
```

- A **text** starts as `""`, a checkbox as `false`, a list as `[]`, a [choice](./choices) with its first value.
- A **number**, a **date** and a [picked record](./references) have no empty value. They are missing in the data until the user fills them, and a required one is refused with "Must not be empty".
- An **optional** field is missing until the user fills it.
- **`@meta.default`** gives another start value. It is always written as a text: `'1'`, `'true'`.
  It has to keep the rules of the field: next to `@expect.min 1` the default `'0'` is not taken, and the field starts empty. For your own words when the user leaves it empty, write [`@expect.message`](./validation#a-required-field-left-empty).

::: vue

For values that come from your page, write them into the data:

```ts fragment
const { def, formData } = createAsFormDef(Order);
formData.value.due = "2027-01-16"; // a date is a text
```

:::

::: react

For values that come from your page, pass the whole record as `data`. It replaces the start values from above:

```tsx fragment
const { def, formData } = useAsFormDef(Order, {
  data: { due: "2027-01-16", pieces: 1, gift: false }, // a date is a text
});
```

:::

## When the user saves

The button, or Enter in a field, submits the form. It checks all rules:

- **All right:** the submit callback gets the order itself, without the container. Texts are [normalized](./validation#normalized-before-validation) if the type asks for it.
- **Something is wrong:** each field shows its message, and the error callback gets a list of `{ path, message }`. The submit callback does not run.

The form does not send anything, and it stays as it is afterwards. To empty it for the next order, see [Submit, Reset and Load from Code](./form-control).

::: warning
The rules in the browser help the user. They do not protect your server: check the data there again. [Atscript DB](https://db.atscript.dev/api/validation) does it with the same type.
:::

## A form for a stored order

A form that changes a record needs the record and `mode: "edit"`:

::: vue

```ts fragment
const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });
void loadOrder(1).then((order) => (formData.value = order));
```

:::

::: react

```tsx fragment
// `order` is undefined until it is loaded
const { def, formData } = useAsFormDef(Order, { data: order, mode: "edit" });
```

:::

The mode changes what an [emptied field](./optional-fields) stores, and leaves out fields that only the server sets. The whole page, with saving and errors, is in [An Edit Page from Start to End](./canonical-example).

## If something does not show

- **"No component for type …"** in place of a field: `types` is missing, or has no entry for this kind.
- **A function in an annotation does nothing**, such as `@ui.form.fn.hidden` or `@ui.form.validate`: [install the resolver](./dynamic-fields#install-the-resolver).
- **TypeScript does not know a new field:** run [`npx asc`](https://atscript.dev/packages/typescript/cli).

## Next steps

- [Field Types](./field-types): which type gets which input
- [Validation](./validation): rules and their messages
- [Grid Layout](./grid-layout): fields side by side
