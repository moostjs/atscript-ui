---
description: Let users pick the value of a filter from a list - the fixed values of a type, rows of another table such as customers, or the values that a column already has.
---

# Pick Filter Values from a List

"Customer is 4711" is hard to type. A column with known values gets a list instead: in the filter bar it opens under the input, and in the filter dialog it is the first tab. What a user picks is joined with "or".

Where the list comes from, the first that fits:

| Source                                        | In the type                     | The list                                   |
| --------------------------------------------- | ------------------------------- | ------------------------------------------ |
| [another table](#dictionary-bindings)         | `@db.rel.FK` or `@ui.valueHelp` | its rows, with their label                 |
| the values of the type                        | `'open' \| 'paid'`, `boolean`   | these, with their [labels](./value-labels) |
| [the values the column has](#distinct-values) | `@ui.valueHelp.distinct`        | what is stored now                         |

## Rows of another table {#dictionary-bindings}

`customerId` holds a number. With a [foreign key](https://db.atscript.dev/relations/foreign-keys) the filter shows the customers, and the cell shows their name:

```atscript
// src/customer.as
@db.table 'customers'
@db.http.path '/api/customers' // [!code highlight]
export interface Customer {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Name'
    @ui.dict.label // [!code highlight]
    name: string

    @meta.label 'City'
    @ui.dict.descr
    city: string
}
```

```atscript
// src/order.as
import { Customer } from './customer'

@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Customer'
    @db.rel.FK // [!code highlight]
    customerId: Customer.id

    @meta.label 'Due'
    due: string.day
}
```

::: picture
![The input Customer of the filter bar with the chip "Corner Bakery" and an open list of ten customers with number, name and city. One is ticked.](/pictures/tables-picker.webp)

The input of the filter bar, with one customer picked. Here the label is `@ui.dict.label 'text'`, [the name alone](/forms/reference-texts).

:::

The customers need a controller of their own at that address. That is all: the type is the one that [forms use to pick a customer](/forms/references), and the page has nothing to add.

- A chip shows the name, `Ada Lovelace (3)`. The filter itself holds the key, `customerId=3`, also in a link.
- A list of keys can be [pasted](./filtering#paste-many-values) into the input, and into the search box of the dialog. Up to 500 of them are looked up in the other table. Longer lists, and those of a table that the user may not read, are taken as they are, and the message says so.
- The search in the list goes through the server: see [How the list searches](/forms/references#how-the-picker-resolves-the-target).
- With `@ui.valueHelp` there is a list without a foreign key, for example for a table of countries: [Pick from a Dictionary](/forms/reference-bindings). A condition in it that depends on another field of a **form** does not count here: the filter shows all rows.
- The columns of the list can be chosen with [`@ui.valueHelp.column`](/forms/reference-lists#dialog-columns-ui-valuehelp-column).
- `@ui.type 'select'` at the field makes a list of checkboxes of it, for up to 200 rows. With more rows it stays as it is.
- **If the user may not read the other table**, the filter becomes an input for the key.

## Values that the column has {#distinct-values}

A city is a free text, but only so many cities are in use. `@ui.valueHelp.distinct` offers them:

```atscript
// src/order.as
@db.table 'orders'
@db.http.path '/api/orders' // [!code highlight]
export interface Order {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'City'
    @ui.valueHelp.distinct // [!code highlight]
    city?: string
}
```

::: warning The table needs `@db.http.path` for this
The list is read from this address. Without it there is no list. The console says so in development.
:::

- The bar shows the first 10 values, the dialog loads more while the user scrolls. If the server cannot sort by the column, the dialog has the first 100.
- Typing finds the values that **begin** with the text. For numbers, and where the server does not search the column by its beginning, it finds the exact value.
- The user sees only values of rows that they may see, inside your [forced filter](./forced-scope). The other filters of the user do not narrow the list. For the empty rows there is the condition "is empty".
- An amount in cents has such a list only [when the table shows one currency](./filtering#amounts-in-cents).
- It is for texts and numbers, not for a timestamp: that has a [date filter](./date-filters). It works with a type that has no other list yet, and in tables only.
- On a table that says which columns can be grouped, with [`@db.column.dimension`](https://db.atscript.dev/api/dimensions), the column has to be one of them.

::: tip Large tables
The server has to find the different values among all rows. An [index](https://db.atscript.dev/api/indexes) on the column makes that fast. Leave the annotation out for a column where nearly every row has a value of its own.
:::

## Next steps

- [Labels for Values](./value-labels): "On its way" for `shipped`
- [Filter Controls of Your Own](./own-filters): the same lists in your own component
- [Pick a Record](/forms/references): the same annotations in a form
