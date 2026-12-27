---
description: What forms, tables and workflows read from an .as file - labels, rules, @ui, @db and @wf annotations - with one complete example.
---

# The `.as` File

An `.as` file describes your data: the fields, their types, and facts about them, such as a label or a limit. Everything that Atscript UI renders comes from such files. This page shows what the components read there. The language itself has [its own documentation](https://atscript.dev/packages/typescript/).

## A complete example

These types are tables in the database, tables on the page, and forms:

```atscript
// src/customer.as
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    @db.default.increment
    id: number

    // What a picker of customers shows
    @ui.dict.label
    @meta.label 'Name'
    name: string
}
```

```atscript
// src/order.as
import { Customer } from './customer'

@db.table 'orders'
@meta.label 'Order'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Customer'
    @db.rel.FK
    customerId: Customer.id

    @meta.label 'Due'
    @meta.required 'When is it due?'
    @ui.form.grid.colSpan 'half'
    due: string.day

    @meta.label 'Total'
    @db.amount.currency 'EUR'
    @db.column.precision 10, 2
    @ui.form.grid.colSpan 'half'
    @ui.table.width '8em'
    total: decimal

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Note'
    @ui.type 'textarea'
    @ui.table.exclude
    @expect.maxLength 500, 'At most 500 characters'
    note?: string

    @meta.label 'Created'
    @db.default.now
    @ui.form.hidden
    createdAt?: number.timestamp
}
```

::: picture
![The form of an order: Customer, Due and Total in one row, Status, Note, and the button Save.](/pictures/as-file.webp)

The form of an order.

1. **`@db.rel.FK`** makes a field that searches the customers.
2. **`@ui.form.grid.colSpan 'half'`** puts two fields into one row. On a phone each has its own.
3. **`'open' | 'paid' | 'shipped'`** is a select.
4. **`@ui.type 'textarea'`** makes the input of a note higher.
5. **`@ui.form.submit.text`** is the text of the button.

:::

- **The form** asks for a customer, a date and a total, and refuses a note of 501 characters.
- **The table** has a column for each field but the note. The status is filtered with a list of its values, the total as a number, the dates by a period.
- **The search field** asks the address in [`@db.http.path`](https://db.atscript.dev/http/routes). Without that line the form has a plain input for the number of the customer.
- **The server** checks the same rules when the order is saved.

## The type comes first

Much needs no annotation. The [type of a field](https://atscript.dev/packages/typescript/primitives) decides which input it gets, and which rules hold:

| Type                             | In a form                             |
| -------------------------------- | ------------------------------------- |
| `string`, `number`, `decimal`    | an input for text or numbers          |
| `string.email`, `string.url`     | a text input that checks the format   |
| `string.day`, `number.timestamp` | an input for a date, or date and time |
| `boolean`                        | a checkbox                            |
| `'open' \| 'paid'`               | a select                              |
| `string[]`, `OrderLine[]`        | a list with buttons to add and remove |
| another interface                | a section with its fields             |
| `note?: …`                       | the field may stay empty              |

All of them: [Field Types](/forms/field-types), and for tables [Built-in Cells](/tables/cells).

## Which annotations there are

The first word of an annotation says who declares it. The compiler accepts those whose [plugin is in your config](./installation#atscript-config).

| Family      | What it says                     | What the UI does with it                                                                                             | All of them                                                                                                            |
| ----------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `@meta.*`   | what a field is                  | label, description, required, read-only, default value                                                               | [Meta annotations](https://atscript.dev/packages/typescript/annotations-reference#meta-annotations-meta)               |
| `@expect.*` | which values are allowed         | checks them in the form, as your server does                                                                         | [Validation annotations](https://atscript.dev/packages/typescript/annotations-reference#validation-annotations-expect) |
| `@ui.*`     | how it looks                     | inputs, layout, columns, dynamic fields                                                                              | [for forms](/forms/annotations), [for tables](/tables/annotations)                                                     |
| `@db.*`     | how it is stored                 | reads a part: currency and units, decimal places, foreign keys, fields that the database fills, the version of a row | [Database annotations](https://db.atscript.dev/adapters/annotations)                                                   |
| `@wf.*`     | how a step of a workflow uses it | actions, and what of the state the browser may see                                                                   | [Write the Workflow](/workflows/server-authoring)                                                                      |

Two points to know:

- `@expect.min` and `@expect.max` are for `number`. The values of `decimal` and `long` are text: see [Limits of numbers](/forms/validation#limits-of-numbers).
- `@ui.type` takes only the built-in names, such as `'textarea'` or `'radio'`. Your own component goes through `@ui.form.component` or `@ui.table.component`.

## From the file to the page

You import the type from the file itself: `import { Order } from "./order.as"`. Two tools make that work:

- The bundler plugin [`unplugin-atscript`](https://atscript.dev/packages/typescript/build-setup) compiles the file as your app is served or built.
- [`npx asc`](https://atscript.dev/packages/typescript/cli) writes `order.as.d.ts`, the types for TypeScript and your editor. Run it when a type has changed, and in CI.

Nothing else is generated, and there is no code of a form or table that you would have to keep up to date. More: [Generated Files](https://atscript.dev/packages/typescript/code-generation).

## Next steps

- [Your First Form](/forms/hello-world) and [Your First Table](/tables/hello-world)
- [Dynamic Fields](/forms/dynamic-fields): annotations with a function in place of a fixed value
- [A Server for Tables and Forms](./server)
