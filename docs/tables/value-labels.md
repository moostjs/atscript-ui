---
description: Show "On its way" instead of shipped in the cells, filters and the export of a table - for fixed values, Yes and No, lists of values and codes.
---

# Labels for Values

A status is stored as `shipped`, and the user should read "On its way". One line for each value in the type does it, for tables and forms alike:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid in full'
    @ui.literalLabel 'shipped', 'On its way'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Express'
    @ui.literalLabel 'true', 'By courier'
    @ui.literalLabel 'false', 'By post'
    express?: boolean

    @meta.label 'Extras'
    @ui.literalLabel 'gift', 'Gift wrap'
    @ui.literalLabel 'insurance', 'Insurance'
    extras: ('gift' | 'insurance')[]
}
```

How to write labels, and share them between types, is in [Choices, Lists and Tags](/forms/choices#labels). This page has what is special in a table.

## Where the label shows

| Place                        | Shows                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| cell                         | the label                                                                          |
| filter: list and chip        | the label                                                                          |
| [export](./export)           | the label                                                                          |
| address, saved view, request | the value: `status=shipped`. So a link still works when you change a label         |
| sorting                      | goes by the value. "Open, On its way, Paid" comes out as `open`, `paid`, `shipped` |

A user can type a label into the filter bar as well: `on its way`, or `!=By post`. Upper and lower case do not matter.

## Yes, No and empty

A `boolean` shows "Yes" and "No" without labels, and an empty cell when there is no value. An optional one can also be filtered by "is empty". The words "Yes" and "No" follow the [language of your app](/guide/i18n).

To show a check mark instead of a word, make [a cell of your own](./custom-cells).

## A list of values

`extras` shows a chip with its label for each value. Whether it can be filtered depends on the database. SQL databases store a list as JSON, so there is only "is empty" and "is not empty", and only for an optional field. MongoDB [finds the orders that have a value in the list](https://db.atscript.dev/api/list-filters).

## Codes from a table

A code whose text stands in another table, such as a customer or a country, gets its label from there: [Rows of another table](./filter-pickers#dictionary-bindings). When the row itself holds the text, `@ui.valueLabel` shows both: [A text that the row keeps](/forms/reference-texts#a-code-with-a-text-of-the-row-ui-valuelabel). Sorting and filters go by the code in both cases. A press on such a name can open [the key facts of the record](./quick-view).

In a cell or a filter of your own, `optionLabel(column, value)` of `@atscript/ui` gives the label, or the value itself when it has none.

## Next steps

- [Filters](./filtering)
- [Built-in Cells](./cells)
- [Choices, Lists and Tags](/forms/choices): the same values in a form
