# Which input a field gets

## By type

| Type                                                      | Input (key in `types`)                                                               | Stored value                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------ |
| `string`; `string.email`, `.url`, `.uuid`, `.phone`       | `text`; the format is checked                                                        | text                                       |
| `number`, `number.int`                                    | `number`                                                                             | a number; exact to about 15 digits         |
| `decimal`                                                 | `decimal`, two parts                                                                 | text, exact: `"12.50"`                     |
| `long`                                                    | `text`                                                                               | text of digits                             |
| `boolean`                                                 | `checkbox`                                                                           | `true`, `false`                            |
| `string.date`                                             | `date`                                                                               | `"2027-01-15"`, the same day for everybody |
| `string.isoDate`, `number.timestamp`                      | `datetime`, in the zone of the user                                                  | `"2027-01-15T09:30:00.000Z"`, milliseconds |
| `'open' \| 'paid'`, `1 \| 2`                              | `select`                                                                             | the value itself                           |
| `('road' \| 'air')[]`, `string[]` with options            | `multiselect`                                                                        | list of the values                         |
| `Customer.id` with `@db.rel.FK`, any with `@ui.valueHelp` | `ref`: [pickers.md](pickers.md)                                                      | the picked value                           |
| object, `T[]`, `A \| B`, `[A, B]`                         | `object`, `array`, `union`, `tuple`: [structural-fields.md](structural-fields.md)    |                                            |
| `ui.paragraph`                                            | `paragraph`: text of `@meta.default` or `@ui.form.fn.value`; its label does not show | nothing                                    |
| `ui.action`                                               | `action`: [forms.md](forms.md#actions)                                               | nothing                                    |
| `ui.select`, `ui.radio`, `ui.checkbox`                    | that input                                                                           | text, text, boolean                        |

`@ui.form.type 'textarea'` takes another one: `text`, `textarea`, `password`, `number`, `decimal`, `select`, `radio`, `checkbox`, `multiselect`, `tags`, `date`, `datetime`, `time`, `paragraph`, `action`. The type of the data stays, so take one that can hold it.

- A `number.timestamp` with `'date'` shows only the day. `'time'` on a `string` stores `"09:30"`.
- A `string.date` with an `@expect.pattern` for another format needs `'text'`.
- Phone keyboard: `@ui.form.attr 'inputmode', 'text'` (a price below zero: the iPhone keyboard for amounts has no minus), `'numeric'` for codes.

**How a component is found:** `@ui.form.component` in `components`, else `@ui.form.type` / `@ui.type` in `types`, else the kind of the table above in `types`. Nothing found: "No component for type …" on the page. A name that `components` lacks falls back to the usual input, with a message in development.

**Smaller bundle:** in place of `createDefaultTypes()` a map with only what your forms use, `{ object: AsObject, text: AsInput, textarea: AsInput, number: AsNumber, date: AsDate }`. `object` always: the form itself is one. Each component has the name of its key; `AsInput` is also `password`, `AsMultiSelect` also `tags`. One call of `createDefaultTypes()` anywhere brings all back.

## Choices

```atscript
export interface Order {
    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid in full'
    status: 'open' | 'paid'

    @meta.label 'Shipping'
    @ui.form.type 'radio'
    shipping?: 'road' | 'air'

    // not in the type: any text passes on the server
    @meta.label 'Delivery'
    @meta.required 'Choose a time'
    @ui.form.placeholder 'Choose…'
    @ui.form.options 'In the morning', 'am'
    @ui.form.options 'In the afternoon', 'pm'
    delivery: ui.select

    @meta.label 'Extras'
    @expect.maxLength 2, 'At most two'
    extras: ('insurance' | 'express' | 'gift')[]

    @meta.label 'Tags'
    @ui.form.type 'tags'
    @expect.array.uniqueItems
    tags: string[]
}
```

- **A required choice starts with its first value**, and the user may not notice. Force a choice with `?`, or with `ui.select` and `@meta.required`, which starts empty.
- An optional select has an empty entry. A chosen radio cannot be taken back.
- Labels hold in forms, tables, filters and exports. On a named type (`export type Status = …`) they hold for each field of it. `boolean`: `'true'`, `'false'`.
- On a `number` with `@ui.form.type 'select'` the options are stored as numbers; write them as texts.
- Tags: Enter, a comma or leaving the input adds the text; a pasted `red, blue` makes two. `tags` on a field that is no list does not compile. A plain `string[]` is a list with one input for each item.
- Options that depend on other fields: [dynamic-fields.md](dynamic-fields.md#other-options). Options from a table: [pickers.md](pickers.md).

## Money, units, digits

```atscript
export interface Invoice {
    @meta.label 'Currency'
    currency: 'EUR' | 'USD' | 'JPY'

    @meta.label 'Total'
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    total: decimal

    @meta.label 'Weight'
    @db.unit 'kg'
    @db.column.precision 8, 3
    weight?: decimal

    @meta.label 'Discount'
    @ui.form.suffix '%'
    discount?: number
}
```

- Fixed currency: `@db.amount.currency 'EUR'`, only on `decimal`. A unit from another field: `@db.unit.ref 'unit'`. `@ui.form.prefix` / `.suffix` win over both.
- **A `decimal` takes two digits unless its currency or `@db.column.precision` says something else**; more are cut while typing. A rate needs `@db.column.precision 5, 4`. With a currency too, the smaller number counts.
- Stored digits are not cut. Only a switch to a currency with fewer digits cuts the amount.
- The number of digits in all is up to the database.
- Separators follow the browser, or the locale of the app ([getting-started.md](../../atscript-ui/references/getting-started.md#language-numbers-dates)). Date inputs always follow the browser. Name the locale when pages render on a server.

## Columns

A form has 12 columns, a field takes all of them.

```atscript
@meta.label 'Street'
@ui.form.grid.colSpan '8'
street: string

@meta.label 'Number'
@ui.form.grid.colSpan '4'
houseNumber: string

@meta.label 'Note'
@ui.type 'textarea'
@ui.form.grid.colSpan 'half'
@ui.form.grid.rowSpan '2'
note?: string
```

- `'1'`–`'12'`, `'third'`, `'half'`, `'full'`; rows `'1'`–`'6'`. Another value counts as the default.
- **At 480 px or less each field takes the whole row by itself.** A second argument asks for something else there: `'3', '6'`. The width of the form counts, not that of the screen. A section has 12 columns of its own.
- Order: that of the type; fields with `@ui.form.order 1` come first. Fields of an extended type stand before the own ones.
