---
description: Show "Acme (3)" where a field holds the customer number 3 - the label of the other table, another text for one field, or a text that is stored in the row itself.
---

# Codes with a Text

An order stores the number 3, and people want to read "Acme". When the table of the customers names its label, forms and tables show both, and nothing extra is stored.

## The label of the other table {#a-code-with-its-text-ui-dict-label}

```atscript
// src/customer.as
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    @db.default.increment
    id: number

    @ui.dict.label // [!code highlight]
    name: string

    shortName: string
}
```

Every [reference to a customer](./references) now shows `Acme (3)`. An argument changes the order:

| Annotation                        | Shows      |
| --------------------------------- | ---------- |
| `@ui.dict.label` or `… 'textKey'` | `Acme (3)` |
| `@ui.dict.label 'keyText'`        | `3 (Acme)` |
| `@ui.dict.label 'text'`           | `Acme`     |

A code that is the same as its text, such as a user name, stands there once.

You see the text in:

- the field of a form, also a read-only one. While the focus is in the input, it shows the code alone, to search from;
- the cells of a table, its [export](/tables/export) and the filters that are set;
- the dialog of an [action](/tables/actions), for the rows it runs on.

**The value stays the code.** A table sorts and filters by 3, not by "Acme". To sort by the name, show it as a column of a view that [joins the customers](https://db.atscript.dev/views/joins).

Without `@ui.dict.label` the code stands alone, though the list to pick from still shows a text.

### What else the list shows {#controlling-display-with-ui-dict}

| Annotation at a field of the other table | Effect                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `@ui.dict.label`                         | the text of an entry                                                                                         |
| `@ui.dict.descr`                         | a second text                                                                                                |
| `@ui.dict.attr`                          | one more column in the [dialog](./reference-lists#a-picker-dialog-asrefpicker) and in the filters of a table |

## Another text for one field {#another-field-as-the-label-ui-valuehelp-label}

```atscript
import { Customer } from './customer'

export interface Invoice {
    @meta.label 'Paid by'
    @db.rel.FK
    @ui.valueHelp.label 'shortName', 'text' // [!code highlight]
    payerId: Customer.id
}
```

This field shows `ACM`, the short name, and the list does too. The first argument is a text field of the other table. The second is the order as above; without it, the one of the other table counts. It works with `@ui.valueHelp` in the same way.

## A text that the row keeps {#a-code-with-a-text-of-the-row-ui-valuelabel}

A label is always the one of today. If an order must show the name that the customer had when it was made, store the name with it:

```atscript
import { Customer } from './customer'

export interface Order {
    @meta.label 'Customer'
    @db.rel.FK
    @ui.valueHelp.fill 'customerName', 'name' // [!code highlight]
    @ui.valueLabel 'customerName' // [!code highlight]
    customerId: Customer.id

    @ui.form.hidden
    customerName?: string
}
```

`@ui.valueLabel` takes the text from the field `customerName` of the same row. The [fill](./reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill) writes it at each pick. Without the fill the old name would stand next to a new customer, and the compiler warns.

- It wins over the label of the other table. It takes the same second argument.
- A filter in a table has no row. It shows the label of the other table, or the code alone.
- A [group](/tables/totals) and a [chart](/tables/charts) have no row either. They take today's label of the other table, arranged as `@ui.valueLabel` says, or show the code alone.
- When the text is empty, the code stands alone.

::: warning The stored name comes from the browser
A client can send any name. If others rely on it, as on an invoice, let the server read the name of the customer and [store it](https://db.atscript.dev/http/write-hooks#onwrite).
:::

## When a text is missing {#when-a-text-is-missing}

The code shows first, and the text when it has arrived. The code stays alone, without an error, when

- no row has it, or its text is empty,
- the user may not read the customers or the label field,
- the request failed. It is sent again after 30 seconds,
- the other table has a key of several fields,
- the list [depends on other fields of the form](./reference-bindings#values-of-the-form-narrow-the-picker), and the field does not store the key of the other table.

A table asks for the texts of a whole page together, 50 codes in one request, and keeps up to 10,000 texts of each table. After [a change of the customers](./references#after-a-change) they are read again.

## In a component of your own

::: vue

`props.displayText()` gives a field component the text of its value. `useAsData().displayText` does it for any field of the form. See [Your Own Field Component](./custom-components).

:::

::: react

`useTracked(props.displayText)` gives a field component the text of its value, and `useAsFieldScope().displayText(field, value)` that of any other field. See [Your Own Field Component](./custom-components).

:::

Call them only where the text is really shown: each one may ask the server.

## Next steps

- [Pick a Record](./references): the list behind the field.
- [Cells](/tables/cells): how a table shows other values.
- [Choices, Lists and Tags](./choices): texts for values that are not in a table.
