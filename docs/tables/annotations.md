---
description: Reference of all annotations that a table reads - columns, cells, functions, totals, labels of values, filters and references, and what a table does with the annotations of the database.
---

# Table Annotations

All annotations that a table reads, one line for each, with a link to the page that explains it. They stand in the type on your **server**: the table gets them with `/meta`. The column "Above" says where an annotation may stand:

- **field:** a field of an interface, so one column
- **type:** a type with a name, `export type Status = …`. Every column of this type gets it.
- **interface:** an interface that a column holds as one value, such as an address with `@db.json`. For `@ui.dict.searchable` it is the table to pick from.

An annotation of the field [wins over](https://atscript.dev/packages/typescript/merge-rules#which-value-counts) the one of its type. The annotations of forms are in [Form Annotations](/forms/annotations).

## Columns {#ui-table-—-static-column-annotations}

| Annotation                           | Above                  | What it does                                                                                                             | More                                            |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `@meta.label 'Due'`                  | field, type, interface | the head of the column. Without it, a column shows its name: `customerId` as "Customer Id"                               | [Your First Table](./hello-world)               |
| `@meta.description 'Day of payment'` | field, type, interface | the tooltip of the head                                                                                                  | [Your First Table](./hello-world)               |
| `@ui.table.order 1`                  | field, type            | the place among the columns at the start, smaller first. Columns without it come last, in the order of the type          | [Columns](./config-dialog)                      |
| `@ui.table.width '12em'`             | field, type            | the width at the start: a CSS length                                                                                     | [Columns](./config-dialog)                      |
| `@ui.table.fill`                     | field                  | the column takes the space that is left in a wide table                                                                  | [Columns](./config-dialog#filling-a-wide-table) |
| `@ui.table.exclude`                  | field, type            | no column, no filter, no sorting, and not in the settings. A [cell of yours](./extra-fields) can still ask for the field | [below](#exclude)                               |
| `@expect.maxLength 40`               | field, type            | without `@ui.table.width`: the longer the text may be, the wider the column, up to 320 pixels                            | [Columns](./config-dialog)                      |
| `@meta.id`                           | field                  | the key of the row, by which [actions](./actions) and deleting find it                                                   | [Actions](./actions)                            |

A field that is optional (`note?: string`) can also be filtered by "is empty" and "is not empty".

### `@ui.table.exclude` or a hidden column {#exclude}

`@ui.table.exclude` is for all users and all screens: nobody can bring the column back. To leave out a column only at the start, give the table its [list of columns](./config-dialog), or a [saved view](./presets). Neither of them protects the field: see [Fields Hidden by Role](./hidden-fields).

## Cells {#cells}

| Annotation                          | Above                  | What it does                                                                                                                                                         | More                                                                                            |
| ----------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `@ui.table.type 'date'`             | field, type            | another one of our cells: `text`, `number`, `boolean`, `date`, `datetime`, `relative`, `array`, `object`, `union`, `enum` or `ref`. It can change the filter as well | [Built-in Cells](./cells), [below](#cell-and-filter)                                            |
| `@ui.type 'text'`                   | field, type            | the same for tables and forms. In a table, `@ui.table.type` wins                                                                                                     | [Built-in Cells](./cells)                                                                       |
| `@ui.table.component 'status'`      | field, type, interface | your own component, by its name in the `components` of the table. It wins over both types                                                                            | [Cells of Your Own](./custom-cells)                                                             |
| `@ui.table.selectWith 'city'`       | field, type, interface | asks for another field of the row whenever this column is visible, for a cell that needs it. Can be repeated                                                         | [Fields a Cell Needs](./extra-fields)                                                           |
| `@ui.table.classes 'late'`          | field, type, interface | CSS classes for each `<td>` of the column. Can be repeated                                                                                                           | [Styles](/styling/)                                                                             |
| `@ui.table.styles 'opacity: 0.8'`   | field, type, interface | CSS for each `<td>`. Can be repeated                                                                                                                                 | [Styles](/styling/)                                                                             |
| `@ui.table.attr 'title', 'In EUR'`  | field, type            | an attribute of each `<td>`, or a prop of your cell component. Can be repeated                                                                                       | [Cells of Your Own](./custom-cells)                                                             |
| `@ui.valueLabel 'cityName', 'text'` | field                  | shows the code in this column with the text in that field of the row. The arrangement can be left out                                                                | [A text that the row keeps](/forms/reference-texts#a-code-with-a-text-of-the-row-ui-valuelabel) |

Classes and styles of a type and of its field add up. Attributes do not: a field with one of its own does not get those of its type.

### What the cell changes in the filter {#cell-and-filter}

Usually the filter goes by how the value is stored. `@ui.table.type` changes it in these cases:

| Stored as          | With `@ui.table.type` | The filter                             |
| ------------------ | --------------------- | -------------------------------------- |
| `number.timestamp` | `'date'`              | takes days, without a time             |
| `number.timestamp` | `'number'`            | takes the raw number, in milliseconds  |
| `number`           | `'date'`              | takes days. The number is milliseconds |
| `string`           | `'number'`, `'date'`  | takes numbers or days                  |

## Functions {#ui-table-fn-—-dynamic-column-annotations}

A function is written as a text and is called for each cell as `(row, ctx, t)`: the row, what the table knows (`searchTerm`, `filters`, `sorters`, `rowIndex`), and [a text in the language of the user](/forms/dynamic-fields#texts-in-the-users-language).

::: warning The browser turns these texts into code
Load types only from servers you trust, and never put a text there that a user has written. A strict Content-Security-Policy blocks them. See [Security](/forms/dynamic-fields#security).
:::

| Annotation                                                         | Above       | Returns                                                             | Together with                     |
| ------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------- | --------------------------------- |
| `@ui.table.fn.classes '(row) => ({ late: row.total > 500 })'`      | field, type | a text, or an object with `true` for each class that is on          | `@ui.table.classes`               |
| `@ui.table.fn.styles '(row) => ({ opacity: row.note ? 1 : 0.6 })'` | field, type | a text, or an object                                                | `@ui.table.styles`                |
| `@ui.table.fn.attr 'title', '(row) => row.note'`                   | field, type | the value of one attribute, whose name comes first. Can be repeated | the `@ui.table.attr` of this name |

Classes and styles of a function **add to** the fixed ones. Where both set the same style, that of the function counts. An attribute of a function replaces the fixed one of the same name.

They need the package `@atscript/ui-fns` and a call of `installDynamicResolver()` in the browser: [Install the resolver](/forms/dynamic-fields#install-the-resolver). Without it they do nothing, without a message. A row has the fields of the visible columns only: name the ones that a function needs in `@ui.table.selectWith`.

## Totals {#totals}

For a [table with totals](./totals). The first two are annotations of the [database](https://db.atscript.dev/api/dimensions), and the server follows them too:

| Annotation                | Above | What it does                                                                                                                                                                              | More                              |
| ------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `@db.column.dimension`    | field | the table can be grouped by this field. From the first mark on, the server groups only by marked fields, also for the [values that a column has](./filter-pickers#distinct-values)        | [Mark the fields](./totals#marks) |
| `@db.column.measure`      | field | the field can be totaled                                                                                                                                                                  | [Mark the fields](./totals#marks) |
| `@ui.table.total 'avg'`   | field | the total it starts with: `sum`, `avg`, `min`, `max`, `count` or `countDistinct`. Without it, `sum`. Only at a measure; `countDistinct` at a dimension too. `sum` and `avg` need a number | [Mark the fields](./totals#marks) |
| `@ui.table.period 'week'` | field | the period it starts with: `hour`, `day`, `week`, `month`, `quarter` or `year`. Without it, `month`. Only at a `number.timestamp` that is a dimension                                     | [Periods](./totals#periods)       |

The compiler refuses the last two where they make no sense.

## Values and filters {#ui-valuehelp-ui-valuehelp-distinct-ui-literallabel}

| Annotation                                    | Above       | What it does                                                                                         | More                                                                                               |
| --------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `@ui.literalLabel 'open', 'Open'`             | field, type | the label of one value, in cells, filters and the export. Can be repeated. For a `boolean` too       | [Labels for Values](./value-labels)                                                                |
| `@ui.valueHelp.distinct`                      | field, type | the filter offers the values that the column has                                                     | [Values that the column has](./filter-pickers#distinct-values)                                     |
| `@db.rel.FK`                                  | field       | the filter offers the rows of the other table, and the cell shows their label                        | [Rows of another table](./filter-pickers#dictionary-bindings)                                      |
| `@ui.valueHelp City, 'code', 'active = true'` | field, type | the same without a foreign key. A condition that names a field of the form does not count in a table | [Rows of another table](./filter-pickers#dictionary-bindings)                                      |
| `@ui.valueHelp.column 'name'`                 | field       | a column of the list to pick from. Can be repeated                                                   | [The columns](/forms/reference-lists#dialog-columns-ui-valuehelp-column)                           |
| `@ui.valueHelp.label 'name', 'text'`          | field       | another field as the text of the code, and the arrangement                                           | [Another text for one field](/forms/reference-texts#another-field-as-the-label-ui-valuehelp-label) |

`@ui.valueHelp.fill` is for forms, a table does not read it. The arrangement can be left out: `'textKey'` is "Berlin (BER)", `'keyText'` is "BER (Berlin)", and `'text'` is "Berlin".

### In the table to pick from {#ui-dict-—-value-help-fk-target-annotations}

| Annotation                       | Above            | What it does                                                                | More                                                                                      |
| -------------------------------- | ---------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `@ui.dict.label 'textKey'`       | field            | the text of a row. In the table itself, dialogs of actions name a row by it | [The label of the other table](/forms/reference-texts#a-code-with-its-text-ui-dict-label) |
| `@ui.dict.descr`                 | field            | a second, smaller text in the list                                          | [What else the list shows](/forms/reference-texts#controlling-display-with-ui-dict)       |
| `@ui.dict.attr`                  | field            | one more column in the dialog                                               | [What else the list shows](/forms/reference-texts#controlling-display-with-ui-dict)       |
| `@ui.dict.filterable`            | field            | the user can filter the list by it                                          | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                           |
| `@ui.dict.sortable`              | field            | the user can sort the list by it                                            | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                           |
| `@ui.dict.searchable`            | field, interface | the search looks into it. Above the interface: into all texts               | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                           |
| `@db.http.path '/api/customers'` | interface        | where the browser reads this table                                          | [Rows of another table](./filter-pickers#dictionary-bindings)                             |

## In the menu of your app {#ui-nav-—-model-level-navigation}

`@ui.nav.group 'Sales'`, `@ui.nav.order 1` and `@ui.nav.hidden` stand above the interface of a table. They place it in a menu made from your types: [Routes and Menu from Your Models](./model-routes). The table itself does not read them.

## Annotations of the database {#db-—-read-indirectly-and-a-couple-directly}

The server reads these and says in `/meta` what follows from them. They belong to [Atscript DB](https://db.atscript.dev/adapters/annotations):

| Annotation                                                        | Above     | What the table does with it                                                                                             | More                                                                            |
| ----------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@db.amount.currency 'EUR'`, `@db.amount.currency.ref 'currency'` | field     | shows an amount of this currency, or of the one in another field. That field is asked for with the column               | [Built-in Cells](./cells)                                                       |
| `@db.amount.minor 'EUR'`, `@db.amount.minor.ref 'currency'`       | field     | the same for an amount stored in cents: shows `1999` as €19.99, and filters by `19.99`                                  | [Numbers](./cells#numbers), [Filters](./filtering#amounts-in-cents)             |
| `@db.unit 'kg'`, `@db.unit.ref 'unit'`                            | field     | shows the unit                                                                                                          | [Built-in Cells](./cells)                                                       |
| `@db.column.precision 10, 2`                                      | field     | the second number is the number of digits after the point                                                               | [Built-in Cells](./cells)                                                       |
| `@db.index.fulltext 'orders_search'`                              | field     | the search box looks into this column                                                                                   | [Search](./search)                                                              |
| `@db.table.filterable 'manual'`                                   | interface | only the columns with `@db.column.filterable` can be filtered. Without it all can                                       | [Limit Filters and Sorting](https://db.atscript.dev/http/query-gate)            |
| `@db.table.sortable 'manual'`                                     | interface | only the columns with `@db.column.sortable` can be sorted                                                               | [Limit Filters and Sorting](https://db.atscript.dev/http/query-gate)            |
| `@db.column.dimension`, `@db.column.measure`                      | field     | makes groups, and gets totals                                                                                           | [Totals](#totals)                                                               |
| `@db.json`                                                        | field     | an object is one column, not one for each of its fields. On SQL databases it can only be filtered by empty or not empty | [Storage](https://db.atscript.dev/api/storage)                                  |
| `@db.writeOnly`                                                   | field     | no column: the server never sends it                                                                                    | [Write-only Fields](https://db.atscript.dev/http/write-only)                    |
| `@db.column.version`                                              | field     | no column. The number stays in the row, for a form that saves it                                                        | [Edit Forms](./edit-form-occ)                                                   |
| `@db.compute.host`                                                | field     | a column that can be neither filtered nor sorted                                                                        | [Columns the Server Does Not Know](./display-columns)                           |
| `@db.rel.filterable`                                              | field     | a [condition in a link](./custom-conditions) may ask for related rows                                                   | [Related Rows](https://db.atscript.dev/http/query-syntax#relational-predicates) |

An [index](https://db.atscript.dev/api/indexes) (`@db.index.plain`) changes nothing on the page. It makes filters and sorting fast in a large table.

## A field that refers to another one {#by-reference}

`email: Customer.email` [takes over](https://atscript.dev/packages/typescript/type-paths#what-comes-along) most annotations of `Customer.email`, and those that you write at the field win. These are **not** taken over, so repeat the ones that you need:

- `@meta.id`
- `@ui.table.order`, `@ui.table.fill`, `@ui.table.exclude`, `@ui.table.selectWith`, `@ui.table.total`, `@ui.table.period`
- `@ui.valueLabel`, all `@ui.dict.*`
- all `@db.*` except `@db.amount.currency 'EUR'`, `@db.amount.minor 'EUR'` and `@db.unit 'kg'`
- the `.ref` forms of these three, because the field that they name may be missing here. Without `@db.amount.minor.ref 'currency'` the table shows `1999` in place of €19.99, so write it again
