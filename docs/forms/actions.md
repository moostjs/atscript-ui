---
description: More buttons in a form, such as Save for later or Discard - declare them in the type, act on them in Vue and React, place them, and replace the submit button.
---

# Actions

A form has one button that submits it. An **action** is another button in the form: "Save for later", "Discard", "Check the voucher". It tells your page its name and what the user has typed so far.

## Declare and handle an action

An action is a field of the type `ui.action`. The data never has this field:

```atscript
// src/order.as
@meta.label 'Order'
@ui.form.submit.text 'Place the order'
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Pieces'
    pieces: number.int

    @ui.form.action 'save-draft', 'Save for later'
    @ui.form.grid.colSpan 'half'
    saveDraft: ui.action

    @ui.form.action 'discard', 'Discard'
    @ui.form.grid.colSpan 'half'
    discard: ui.action
}
```

The first argument is the name of the action, the second the text of the button. Without a text the button shows the `@meta.label` of the field.

::: vue

```vue
<!-- src/OrderForm.vue -->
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

const kept = localStorage.getItem("order"); // from the last time
if (kept) formData.value = JSON.parse(kept);

function save(order: Order) {
  console.log("order", order);
  localStorage.removeItem("order");
}
function act(name: string, order: Partial<Order>) {
  if (name === "save-draft") localStorage.setItem("order", JSON.stringify(order));
  if (name === "discard") {
    localStorage.removeItem("order");
    void form.value!.reset();
  }
}
</script>

<template>
  <AsForm ref="form" :def="def" :form-data="formData" :types="types" @submit="save" @action="act" />
</template>
```

:::

::: react

```tsx
// src/order-form.tsx
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { useState } from "react";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderForm({ save }: { save: (order: Order) => void }) {
  // from the last time
  const [kept] = useState<Order>(() => JSON.parse(localStorage.getItem("order") ?? "null"));
  const { def, formData } = useAsFormDef(Order, { data: kept ?? undefined });
  const form = useAsForm({ def, formData, onSubmit: submit, onAction: act });

  function submit(order: Order) {
    save(order);
    localStorage.removeItem("order");
  }
  function act(name: string, order: Partial<Order>) {
    if (name === "save-draft") localStorage.setItem("order", JSON.stringify(order));
    if (name === "discard") {
      localStorage.removeItem("order");
      void form.reset();
    }
  }

  return <AsForm form={form} types={types} />;
}
```

:::

::: warning An action does not check the data
It hands over whatever the user has typed, also with fields that are missing or wrong. That is right for unfinished work. For everything else check the data first, at the latest on your server.
:::

This is enough for a new order in one browser. To go on with an order that is **stored already**, which somebody else may change meanwhile, or to keep the work without a button: [Keep Unfinished Work](./keep-unfinished).

The data is [normalized](./validation#normalized-before-validation) like that of a submit, and has no [rows of related tables](./nested-objects#related-rows).

## Place the button

Actions stand among the fields, in the order of the type, and take [columns](./grid-layout) like them. `@ui.form.pushDown` puts one below the submit button:

```atscript
@ui.form.pushDown
@ui.form.attr 'text', 'Need help?'
@ui.form.attr 'align', 'center'
@ui.form.action 'help', 'Write to us'
help: ui.action
```

::: picture
![The form of an order. Below the input Voucher, at the right, stands the link "Check the voucher". Then "Save for later" and "Discard" side by side, the button "Place the order", and in the middle below it "Need help? Write to us".](/pictures/forms-actions.webp)

Four places for a button.

1. **[At an input](#at-an-input).**
2. **Among the fields**, two in one row with `colSpan 'half'`.
3. **The submit button.**
4. **Below it**, with `pushDown`. The text "Need help?" is no part of the button.

:::

### Text and alignment {#alt-action-text-and-alignment}

`@ui.form.attr` has two values for a `ui.action`: `'text'` is a text before the button, and `'align'` is `'left'` (when you leave it out), `'center'` or `'right'`.

### At an input

On a field with data the action becomes a link below the input:

```atscript
@meta.label 'Voucher'
@ui.form.action 'check-voucher', 'Check the voucher'
voucher?: string
```

## Lock an action

`@ui.form.disabled`, or `@ui.form.fn.disabled` with a [function](./dynamic-fields), locks the button. A link at an input is locked together with its input.

## Run an action from your page

A button of yours outside of the form can do the same as the one inside. `form` is the one from the example above:

::: vue

```vue
<button type="button" @click="form?.action('save-draft')">Save for later</button>
```

:::

::: react

```tsx fragment
<button type="button" onClick={() => form.action("save-draft")}>
  Save for later
</button>
```

:::

## Actions that do not run

An action works in the form itself and in a section. It does **not** work in a line of a list or in a variant of a union, because its name would not say in which line. Such a click, or a name that the form does not have, is reported as unsupported:

::: vue

```vue
<AsForm @unsupported-action="(name) => console.warn('No such action:', name)" />
```

:::

::: react

```tsx fragment
const form = useAsForm({
  def,
  formData,
  onAction: act,
  onUnsupportedAction: (name) => console.warn("No such action:", name),
});
```

:::

For a button in each line, write [a component for the list](./own-structures).

## The submit button {#customising-the-submit-button}

Annotations above the type change its text and lock it. The text can be a [function](./dynamic-fields) too, `@ui.form.fn.submit.text`:

```atscript
@ui.form.submit.text 'Place the order'
@ui.form.fn.submit.disabled '(data) => !data.product'
export interface Order {
    @meta.label 'Product'
    product: string
}
```

A locked button does not say why. It is often better to leave it on, and let the messages tell what is missing.

To put a button of your own in its place:

::: vue

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types">
    <template #form.submit="{ text, disabled }">
      <button type="submit" class="my-button" :disabled="disabled">{{ text }}</button>
    </template>
  </AsForm>
</template>
```

`hide-submit` leaves the button out. An empty slot does not: then the usual button shows.

:::

::: react

```tsx fragment
<AsForm
  form={form}
  types={types}
  renderSubmit={({ text, submitDisabled }) => (
    <button type="submit" className="my-button" disabled={submitDisabled}>
      {text}
    </button>
  )}
/>
```

`hideSubmit` leaves the button out.

:::

A submit button outside of the form names the form it belongs to. Leave out the one inside, and give the form an `id`:

::: vue

```vue
<AsForm id="order-form" hide-submit :def="def" :form-data="formData" :types="types" />
<button type="submit" form="order-form">Save</button>
```

:::

::: react

```tsx fragment
<AsForm id="order-form" hideSubmit form={form} types={types} />
<button type="submit" form="order-form">Save</button>
```

:::

Then Enter in a field still submits. With a `type="button"` that calls `submit()` it does not.

### A form without a submit button {#no-submit-button}

Some forms only have actions. `@ui.form.submit.hidden` above the type leaves the submit button out:

```atscript
// src/reminder.as
@meta.label 'Shall we remind you?'
@ui.form.submit.hidden
export interface Reminder {
    @meta.label 'Email'
    email?: string

    @ui.form.action 'remind', 'Yes, please'
    remind: ui.action

    @ui.form.action 'skip', 'Not now'
    skip: ui.action
}
```

To hide it only at times, use a function. If a type has both, the function decides:

```atscript
@ui.form.fn.submit.hidden '(data) => !data.product'
export interface Order {
    @meta.label 'Product'
    product?: string
}
```

The annotation is not the same as `hideSubmit` of the form (`hide-submit` in a template of Vue):

|                  | `@ui.form.submit.hidden`             | `hideSubmit`                            |
| ---------------- | ------------------------------------ | --------------------------------------- |
| Take it when     | the form has nothing to submit       | your page has a submit button elsewhere |
| Holds for        | the type, in every app that shows it | this one form on your page              |
| Enter in a field | does nothing                         | submits                                 |

- `submit()` [from your code](./form-control) still works, and so does a submit button that you add yourself, with a click or with Enter.
- `requestSubmit()` of the `<form>` counts as an Enter. Call `submit()` of the form instead.
- A button of your own in place of ours, as above, is left out too.
- The dialog for the [action of a table](/tables/actions#input-forms) keeps its submit button.

## In a workflow

In a [workflow](/workflows/actions) the action goes to your server. `@wf.action.withData` sends the data with it.

## Next steps

- [Submit, Reset and Load from Code](./form-control): what else the form can do for your page
- [What You Can Replace](./customization): your own component for all actions
- [Grid Layout](./grid-layout): columns
