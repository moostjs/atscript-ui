---
description: Dropdowns, radio buttons, multi-selects and tags in a form - the values from the type or from a list of options, their labels, and how to make the user choose.
---

# Choices, Lists and Tags

When a field has a fixed set of values, the form shows a list to choose from:

::: picture
![A form with four fields: Status as a dropdown, Shipping as two radio buttons with a sentence each, Tags with "fragile" and "gift", and Extras with its open list.](/pictures/forms-choices.webp)

Four kinds of choices.

1. **[One of several](#one-of-several-values)**, as a dropdown. This is the default.
2. **Radio buttons** show all values at once, each with [a sentence](#descriptions) if you like.
3. **[Tags](#tags):** the user types any text.
4. **[Several of a list](#multi-select).** The list stays open until the user is done.

:::

Write the values [into the type](https://atscript.dev/packages/typescript/interfaces-types#one-of-several): then the server accepts nothing else, and the labels are the same in forms and tables.

## One of several values

```atscript
// src/order.as
export interface Order {
    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid in full'
    @ui.literalLabel 'shipped', 'On its way'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Shipping'
    @ui.form.type 'radio'
    @ui.literalLabel 'road', 'By road'
    @ui.literalLabel 'air', 'By air'
    shipping?: 'road' | 'air'

    @meta.label 'Priority'
    @ui.literalLabel '1', 'High'
    @ui.literalLabel '2', 'Normal'
    priority: 1 | 2
}
```

A dropdown is the default, `@ui.form.type 'radio'` shows all values at once. The data holds the value from the type: `"paid"`, and the number `1`, not a text.

::: warning A required choice has a value from the start
A new form starts with the first value, here "Open", and the user may not notice. Put the harmless one first. `@meta.default 'paid'` starts with another one. If the user has to choose, make the field optional, or take [options with an empty start](#options-that-are-not-in-the-type).
:::

An optional dropdown starts empty and has an empty entry to go back to. An optional radio starts empty too, but a chosen radio cannot be taken back.

### Labels {#labels}

`@ui.literalLabel 'value', 'Label'` names one value, one line for each. Without it the value itself shows. The label appears wherever the value does: in the form, in read-only fields, in table cells, in filters and in the export. See [Labels of Values in a Table](/tables/value-labels) for what is special there.

Give a status that several types use its labels once, on [a type of its own](https://atscript.dev/packages/typescript/interfaces-types#names-for-values):

```atscript
// src/status.as
@ui.literalLabel 'open', 'Open'
@ui.literalLabel 'paid', 'Paid in full'
export type OrderStatus = 'open' | 'paid'

export interface Order {
    // the label of `open` is replaced here, the one of `paid` stays
    @ui.literalLabel 'open', 'Waiting for payment'
    status: OrderStatus
}
```

A `boolean` has the values `'true'` and `'false'`. A form shows it as a checkbox, so you see the labels where it is a dropdown or radio, or read-only, and in tables. Without labels they are "Yes" and "No".

```atscript
@meta.label 'Gift wrap'
@ui.form.type 'radio'
@ui.literalLabel 'true', 'Wrap it'
@ui.literalLabel 'false', 'As it is'
gift: boolean
```

### A sentence for a value {#descriptions}

The third argument of `@ui.literalLabel` explains the value in one sentence. Radio buttons show it below the label:

```atscript
export interface Document {
    @meta.label 'Kind'
    @ui.form.type 'radio'
    @ui.literalLabel 'invoice', 'Invoice', 'Still to be paid.'
    @ui.literalLabel 'receipt', 'Receipt', 'Already paid, for example in a shop.'
    kind: 'invoice' | 'receipt'
}
```

A click on the sentence chooses the value too, and a screen reader reads it after the label. A dropdown and a table show only the label.

A field that replaces the label of its type keeps the sentence of the type. Give a third argument to replace that too; `''` takes it away.

## Options that are not in the type

`@ui.form.options 'Label', 'value'` lists the choices of a text field. Without the second argument the label is also the value:

```atscript
export interface Order {
    @meta.label 'Delivery'
    @meta.required 'Choose a time'
    @ui.form.placeholder 'Choose…'
    @ui.form.options 'In the morning', 'am'
    @ui.form.options 'In the afternoon', 'pm'
    delivery: ui.select

    @meta.label 'Wrapping'
    @ui.form.options 'Paper'
    @ui.form.options 'Box'
    wrapping?: ui.radio
}
```

`ui.select` and `ui.radio` are texts with that input. Such a field starts empty, so with `@meta.required` the user has to choose.

::: warning The options are not a rule
The type is still a text, and a server accepts any text for it. If only these values are allowed, write them into the type, or add an [`@expect.pattern`](./validation).
:::

On a `number` with `@ui.form.type 'select'` the values are stored as numbers: write them as texts here, `'1'`. Options that depend on other fields come from a [function](./dynamic-fields#options), and options from a table are a [picker](./references).

### Options in groups {#groups}

An option that your app computes can have a `group`. A dropdown and radio buttons show its options under that heading:

```atscript
@meta.label 'City'
@ui.form.fn.options '(v, data, context) => context.cities'
city: ui.select
```

```typescript
// in the context of the form
const cities = [
  { key: "ams", label: "Amsterdam", group: "Netherlands" },
  { key: "ber", label: "Berlin", group: "Germany" },
  { key: "ham", label: "Hamburg", group: "Germany" },
  { key: "other", label: "Somewhere else" },
];
```

- **The order is that of your list.** A group stands where its first option does. Its other options follow there, also when the list has them further down.
- An option without a `group` stays where it is, between the groups.
- The heading is translated [as the labels are](./dynamic-fields#texts-in-the-users-language).
- An input for [several values](#multi-select) shows the options without the headings.

An input of your own gets the groups from [`groupOptions()`](/api/ui-forms#groupoptions).

## Several values {#multi-select}

A list of fixed values is one input with a dropdown. The chosen ones show inside it:

```atscript
export interface Order {
    @meta.label 'Extras'
    @ui.literalLabel 'insurance', 'Insurance'
    @ui.literalLabel 'express', 'Express'
    @ui.literalLabel 'gift', 'Gift wrap'
    @expect.maxLength 2, 'At most two'
    extras: ('insurance' | 'express' | 'gift')[]

    @meta.label 'Days'
    @ui.form.options 'Monday', 'mon'
    @ui.form.options 'Friday', 'fri'
    days: string[]
}
```

The data is the list of values, `["express", "gift"]`. `@expect.minLength` and `@expect.maxLength` say how many. The user can choose more than allowed, and then sees the message.

With the keyboard, Tab opens the list, typing narrows it, and Enter chooses or takes back. Enter does not submit the form while the list is open.

## Tags {#tags}

With `@ui.form.type 'tags'` the user types the values:

```atscript
@meta.label 'Tags'
@ui.form.type 'tags'
@expect.array.uniqueItems
tags: string[]
```

| The user                             | What happens                                          |
| ------------------------------------ | ----------------------------------------------------- |
| presses Enter or `,`                 | the text becomes a tag, without spaces around it      |
| pastes `red, blue`                   | two tags                                              |
| leaves the input                     | the rest of the text becomes a tag                    |
| presses Backspace in the empty input | the last tag is marked, a second Backspace removes it |

- With `@expect.array.uniqueItems` a tag that is there already is not added, and the text stays in the input. Without it, the same tag can be there twice.
- A `number[]` takes numbers. A text that is none is dropped.
- `tags` on a field that is not a list does not compile.

Without the annotation, a `string[]` is [a list](./arrays) with one input for each item.

## Next steps

- [Pick a Record](./references): choices from a table of your database
- [Dynamic Fields](./dynamic-fields#options): options that depend on other fields
- [Arrays](./arrays): lists of whole objects
