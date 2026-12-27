---
description: Forms made from an annotated type, for Vue and React, in our look or in your own design - what a form does by itself, and which page to read for which task.
---

# Forms

`<AsForm>` renders a whole form from a type in an [`.as` file](https://atscript.dev/packages/typescript/what): inputs, sections, lists, rules, error messages and the submit button. You write annotations instead of markup.

**The form is logic first; the look is yours.** Fields, labels, checks, errors, options and unsaved changes come from the type, and live in public composables and hooks. `<AsForm>` is one look on top of them. Keep it, [replace one field](./customization), or [write all the markup yourself](#your-own-components): the logic stays the same.

```atscript
// src/order.as
@meta.label 'Order'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    @ui.form.grid.colSpan 'half'
    due: string.day

    @meta.label 'Status'
    @ui.form.grid.colSpan 'half'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Total'
    @db.amount.currency 'EUR'
    total: decimal
}
```

::: vue

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log(order);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderForm({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
}
```

:::

::: picture
![The form of an order: Due and Status side by side, Total with the sign of the euro, and the button Save.](/pictures/forms-index.webp)

This type as a form.

:::

No app yet? Start with the [Quick Start](/guide/quick-start).

## Start

- [Your First Form](./hello-world): the parts of a form, start values, what the submit gives you
- [An Edit Page from Start to End](./canonical-example): load, save, conflicts and errors in one component

## Fields

- [Field Types](./field-types): which type gets which input
- [Choices, Lists and Tags](./choices): dropdowns, radios, several values, tags
- [Numbers, Currencies and Units](./locale): `€ 1,234.50`, `12 kg`, and the language of the user
- [Grid Layout](./grid-layout): fields side by side
- [Dynamic Fields](./dynamic-fields): show, fill or lock a field depending on others
- [Actions](./actions): more buttons, and your own submit button

## Structure

- [Nested Objects](./nested-objects): an address inside an order
- [Open and Close Sections](./sections): which sections are open, and how many errors are inside
- [Arrays](./arrays): lines that the user adds and removes
- [Unions](./unions): one of several shapes, such as card or invoice
- [Tuples](./tuples): a fixed number of values, such as length, width and height

## Rules and errors

- [Validation](./validation): rules, messages, and when they run
- [Optional and Empty Fields](./optional-fields): what an empty input stores
- [Errors from the Server](./errors): messages at their fields
- [Submit, Reset and Load from Code](./form-control): act on the form from around it

## Records of other tables

- [Pick a Record](./references): a field that takes a row of another table
- [Pick from a Dictionary](./reference-bindings): the same without a foreign key; a pick fills other fields
- [Dropdowns and Picker Dialogs](./reference-lists): other looks of the picker
- [Codes with a Text](./reference-texts): `Berlin (BER)` in place of `BER`

## Edit and save

- [Change Tracking](./change-tracking): what has changed, discard, an update with the changes only
- [Save and Conflicts](./saving-edits): two people, one record
- [Keep Unfinished Work](./keep-unfinished): go on tomorrow, or after a reload
- [Mark Changed Fields](./changed-marks): show what is not saved yet
- [What the Patch Holds](./patch-rules): the exact rules

## Your own components

- [What You Can Replace](./customization): start here
- [Your Own Field Component](./custom-components), [Components That Hold Fields](./container-components), [Your Own Array, Union or Tuple](./own-structures)
- [Collapsible Sections](./collapsible-sections) and [A Form in Your Own Layout](./own-ui)
- [Sign-In Components](./aooth-components): consents, password rules, QR codes
- [Passkeys](./passkeys): sign in without a password

::: vue

- [Composables Only](./own-ui-vue): a form with no element of ours, for example with your design system

:::

::: react

- [Hooks Only](./own-ui-react): a form with no element of ours, for example with your design system

:::

- [Your Design, Our Logic](/guide/your-design): one question at a time, with large buttons

[Form Annotations](./annotations) lists all annotations that a form reads.
