---
description: One of several shapes in a form, such as a card or an invoice - how the user switches, how a stored value finds its shape, and why each shape should have a literal field.
---

# Unions

An order is paid by card or by invoice, and each needs other fields. Write both as types, and let the field be [one of them](https://atscript.dev/packages/typescript/interfaces-types#one-of-several):

```atscript
// src/order.as
@meta.label 'Card'
export interface Card {
    @ui.form.hidden
    kind: 'card'

    @meta.label 'Name on the card'
    @meta.required 'Enter the name'
    holder: string
}

@meta.label 'Invoice'
export interface Invoice {
    @ui.form.hidden
    kind: 'invoice'

    @meta.label 'VAT number'
    @meta.required 'Enter the number'
    vat: string
}

export interface Order {
    @meta.label 'Payment'
    payment: Card | Invoice
}
```

The form shows a section for it, closed at first. Open, it has the fields of one shape:

::: picture
![The section Payment twice. First with the button Card next to the title and its open menu, with Card and Invoice. Then with Invoice chosen and the field "VAT number".](/pictures/forms-unions.webp)

1. **The button next to the title** has the name of the shape, and opens a menu with all of them.
2. **After the choice** the fields of the other shape stand there.

:::

The names come from the `@meta.label` of each type.

The data has the fields of the chosen shape only:

```js
{ payment: { kind: "invoice", vat: "NL123" } }
```

A new form starts with the first shape.

## Give each shape a literal field {#variant-detection}

`kind: 'card'` has only one possible value. The form fills it in, and `@ui.form.hidden` keeps it off the screen. It does two things:

- **A stored value opens as the right shape**, also when it is incomplete. Without such a field the form takes the shape that the value is valid for, or the one that fits best. That is a guess when two shapes are alike.
- **Messages show at their fields.** Without it, an empty VAT number gives one message for the whole field, "Value does not match any of the allowed types". Your server says the same.

Data that arrives later, or that your page replaces, is looked at again. While the user edits, the shape stays, also when a field is empty or wrong.

## Switching {#switching-variants}

When the user takes another shape, its fields start empty. What was typed in the first one is kept while the form is on the page, and is there again after switching back.

::: warning Only the shape on the screen is sent
A stored card is gone once the user switches to the invoice and saves.
:::

## Optional unions

`refund?: Card | Invoice` is a button first, "Add Refund", which asks for the shape. "Unset" in the header takes it away.

## Single values

The shapes can be single values too. Then the field is one input, and the menu says "String", "Number" and so on. For better names, use objects with a label.

```atscript
@meta.label 'Reference'
reference: string | number
```

- **`string | null` is a union** in a form. For a field that may be empty write `note?: string`, which is a plain input.
- **Fixed values alone are no union in the form:** `'open' | 'paid'` is [a dropdown](./choices).

### A day or a word {#fixed-values}

A shape can also be one fixed value, such as a word for "no day yet":

```atscript
@meta.label 'Not yet'
export type NotYet = 'not_yet'

export interface Delivery {
    @meta.label 'Delivered on'
    deliveredOn: string.day | NotYet
}
```

The menu says "Date" and "Not yet". Choosing "Not yet" writes `"not_yet"`, and there is no input, because there is nothing to type. The day that was picked is there again after switching back.

- **Its name** is the `@meta.label` of its type, else the value itself. `@ui.literalLabel 'not_yet', 'Still open'` at the field or the type wins over both.
- **Several fixed values** are one entry each: `string.day | 'not_yet' | 'never'`.
- **A stored `"not_yet"`** opens as this shape, also beside a `string`, which it is valid for too.

## Next steps

- [Arrays](./arrays#lists-of-several-shapes): a list whose items have different shapes
- [Your Own Array, Union or Tuple](./own-structures): cards or tabs in place of the menu
- [Dynamic Fields](./dynamic-fields#show-or-hide): when only one or two fields differ
