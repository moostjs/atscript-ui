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
- **To hide all fields of an object at once**, put `@ui.form.hidden` on the object, and to lock them `@meta.readonly`.

## Optional objects

An optional object is a button first, "Add Billing address". A click adds it with its start values and puts the cursor into its first field. Another button in the header takes it away again, and what was typed in it is gone.

While it is not there, its required fields are not asked for.

::: warning Give an optional object a label
Without a label there is no button, and its fields stand in the form from the start. As long as nothing is typed in them, the object is left out and its required fields are not asked for. But once something is typed, the user cannot leave it out again.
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

To edit related rows in the same form, put any `@ui.form.*` annotation on the field, and let the database accept them with `@db.depth.limit`:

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
@db.depth.limit 1
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Lines'
    @db.rel.from
    @ui.form.label.singular 'line'
    lines?: OrderLine[]

    @db.column.version
    version: number
}
```

A stored order has to be loaded with its lines:

```ts fragment
const order = await client.one(id, { controls: { $with: ["lines"] } });
```

::: danger Without them, a save deletes the stored lines
When the loaded order has no `lines`, the form shows "Add Lines". If the user adds one and saves, it **replaces all lines in the database**.

Adding a line always sends the whole list. So a line that somebody else has written into `order_lines` in the meantime is deleted too. The version notices only what others have changed through the order.
:::

::: warning The form then writes the other table
With `@db.depth.limit`, everybody who may write an order may also add, change and delete its lines, and no rule of the controller for the lines runs. Refuse what you do not want in the controller of the order: see [what the limit opens](https://db.atscript.dev/relations/deep-operations#depth-limit).
:::

## Next steps

- [Open and Close Sections](./sections): start open, open all, count the errors
- [Arrays](./arrays): a list of objects
- [Components That Hold Fields](./container-components): tabs or a card in place of a section
