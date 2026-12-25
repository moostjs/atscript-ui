---
description: Objects inside a form - when one becomes a section with a header, when its fields stand among the others, optional objects, types that contain themselves, and rows of related tables.
---

# Nested Objects

An order has an address, and the address has fields of its own. Write the object into the type, and the form shows a section for it that the user can open and close:

```atscript
// src/address.as
@meta.label 'Address'
export interface Address {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    street: string

    @meta.label 'City'
    @ui.form.grid.colSpan 'half'
    city: string

    @meta.label 'Zip code'
    @ui.form.grid.colSpan 'half'
    zip: string
}
```

```atscript
// src/order.as
import { Address } from './address'

export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.date

    @meta.label 'Ship to'
    shipTo: Address

    @meta.label 'Billing address'
    billTo?: Address
}
```

The form itself needs nothing for it. The data has the same shape as the type:

```js
{ due: "2027-01-15", shipTo: { street: "3 Park", city: "Utrecht", zip: "3511" } }
```

Paths of nested fields have dots, `shipTo.street`. You see them in [errors](./errors) and in [the list of changes](./change-tracking).

A section has [12 columns of its own](./grid-layout), and is closed at first. [Open and Close Sections](./sections) changes that. When the user saves, sections with an error open by themselves.

## Section or not {#section-or-namespace}

An object without a label is **no section**: its fields stand among the others. That is right for an object that only groups columns in the database:

```atscript
export interface Order {
    // no section: "Net" and "Tax" stand in the form like all other fields
    amounts: {
        @meta.label 'Net'
        net: decimal

        @meta.label 'Tax'
        tax: decimal
    }

    // a section with the title "Ship to"
    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string
    }
}
```

- **What makes a section:** `@meta.label`, `@meta.description`, `@ui.type`, and every `@ui.form.*` annotation, on the field or above the type of the object. Without a label the title is the name of the field.
- **What does not:** `@ui.form.order` and `@ui.form.grid.*`. They place a field, and an object without a section has no place of its own. Put them on the fields inside.
- **To hide all fields of an object at once**, put `@ui.form.hidden` on the object. To lock them, `@meta.readonly` works for a section only: give the object a label too.

## Optional objects

An optional object is a button first, "Add Billing address". A click adds it with its start values and puts the cursor into its first field. Another button in the header takes it away again, and what was typed in it is gone.

While it is not there, its required fields are not asked for.

::: warning Give an optional object a label
Without a label there is no button, and its fields stand in the form from the start. Then the user cannot leave the object out once something is typed.
:::

## Objects that contain themselves

A type may contain itself. The form goes as deep as the data:

```atscript
// src/category.as
export interface Category {
    @meta.label 'Name'
    @meta.required 'Name it'
    name: string

    @meta.label 'Subcategories'
    @ui.form.label.singular 'subcategory'
    children?: Category[]
}
```

Make the inner one optional or a list, as here. A required one would never end.

## Rows of related tables {#related-rows}

With [Atscript DB](https://db.atscript.dev/relations/), an order can have the rows of another table: fields with `@db.rel.from`, `@db.rel.to`, `@db.rel.via` or `@db.rel.store`. **A form leaves them out.** They are not shown, not checked, and not sent, also when the loaded order has them. To choose the customer of an order, show the foreign key: [Pick a Record](./references).

To edit related rows in the same form, put any `@ui.form.*` annotation on the field:

```atscript
// src/shop.as
@db.table 'order_lines'
export interface OrderLine {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @db.rel.FK
    @ui.form.hidden
    orderId?: Order.id

    @meta.label 'Product'
    product: string
}

@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Lines'
    @db.rel.from
    @ui.form.label.singular 'line'
    lines?: OrderLine[]
}
```

::: warning The form then writes the other table
What the user changes in the lines is sent with the order, and the database changes the rows of `order_lines`. Allow it on the server only for users who may do that. See [Nested writes](https://db.atscript.dev/relations/deep-operations).
:::

## Next steps

- [Open and Close Sections](./sections): start open, open all, count the errors
- [Arrays](./arrays): a list of objects
- [Components That Hold Fields](./container-components): tabs or a card in place of a section
