# Which input a field gets

## By type

| Type                                                      | Input (key in `types`)                                                               | Stored value                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `string`; `string.email`, `.url`, `.uuid`, `.phone`       | `text`; the format is checked                                                        | text                                                           |
| `number`, `number.int`                                    | `number`                                                                             | a number; exact to about 15 digits                             |
| `decimal`                                                 | `decimal`, two parts                                                                 | text, exact: `"12.50"`                                         |
| `number.int`, `long` with `@db.amount.minor`              | `decimal`, two parts                                                                 | cents: `1999` for a typed `19.99` ([below](#amounts-in-cents)) |
| `long`                                                    | `text`                                                                               | text of digits                                                 |
| `boolean`                                                 | `checkbox`                                                                           | `true`, `false`                                                |
| `string.day`                                              | `date`                                                                               | `"2027-01-15"`, the same day for everybody                     |
| `string.isoDate`, `number.timestamp`                      | `datetime`, in the zone of the user                                                  | `"2027-01-15T09:30:00.000Z"`, milliseconds                     |
| `'open' \| 'paid'`, `1 \| 2`                              | `select`                                                                             | the value itself                                               |
| `('road' \| 'air')[]`, `string[]` with options            | `multiselect`                                                                        | list of the values                                             |
| `Customer.id` with `@db.rel.FK`, any with `@ui.valueHelp` | `ref`: [pickers.md](pickers.md)                                                      | the picked value                                               |
| object, `T[]`, `A \| B`, `[A, B]`                         | `object`, `array`, `union`, `tuple`: [structural-fields.md](structural-fields.md)    |                                                                |
| `ui.paragraph`                                            | `paragraph`: text of `@meta.default` or `@ui.form.fn.value`; its label does not show | nothing                                                        |
| `ui.action`                                               | `action`: [forms.md](forms.md#actions)                                               | nothing                                                        |
| `ui.select`, `ui.radio`, `ui.checkbox`                    | that input                                                                           | text, text, boolean                                            |

`@ui.form.type 'textarea'` takes another one: `text`, `textarea`, `password`, `number`, `decimal`, `select`, `radio`, `checkbox`, `multiselect`, `tags`, `date`, `datetime`, `time`, `paragraph`, `action`. The type of the data stays, so take one that can hold it.

- A `number.timestamp` with `'date'` shows only the day. `'time'` on a `string` stores `"09:30"`.
- A plain day is a `string.day`: `2027-01-15`, only days that exist. `string.date` has the same input and also accepts `01/15/2027`, `15-01-2027`, `15 January 2027`; with an `@expect.pattern` for another format it needs `'text'`.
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
    @ui.literalLabel 'road', 'By road', 'Three days.' // a radio shows the sentence below the label
    @ui.literalLabel 'air', 'By air', 'Tomorrow.'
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
- The sentence of a value (third argument) shows only at radios. A field with a new label keeps the sentence of its type; `''` takes it away. An option of your own has it as `description`.
- Headings in a select or radio: `group` on the options of your own (`@ui.form.fn.options`, `{ key: "ber", label: "Berlin", group: "Germany" }`), not for the values of a type. A group stands where its first option does; options without one stay in place. A multiselect lists them without headings.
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
- `@db.amount.currency` is for a `decimal` (`"19.99"`), `@db.amount.minor` for cents (`1999`). Take cents when the database or the payment service counts them, `decimal` when people read the stored data or the server computes parts of a cent.
- Separators follow the browser, or the language of the app with the country of the user ([getting-started.md](../../atscript-ui/references/getting-started.md#language-numbers-dates)). Date inputs always follow the browser. Name the locale when pages render on a server.

## Amounts in cents

The data holds `1999`, the user sees and types `€19.99`. For `number.int` and `long`:

```atscript
export interface Payment {
    @meta.label 'Currency'
    currency: 'EUR' | 'USD' | 'JPY'

    // 1999 is €19.99 or ¥1,999
    @meta.label 'Amount'
    @db.amount.minor.ref 'currency'
    amount: number.int

    // at least one euro
    @meta.label 'Fee'
    @db.amount.minor 'EUR'
    @expect.min 100
    fee: number.int
}
```

- **All code uses the stored number**: `@expect.min`, `@meta.default`, `@ui.form.validate`, functions, the data of the form, patches, filters from code, addresses, the API. Never divide or multiply by 100: the digits follow the currency (`JPY` 0, `KWD` 3). To show one yourself: `toMainUnit(1999, currencyDigits("EUR"))` → `"19.99"`, both of `@atscript/ui`.
- Built-in messages say "Expected minimum €1.00, got €0.50"; your own text stays. Errors of a server need `serverErrors()`: [validation.md](validation.md#errors-of-the-server).
- A code that ISO 4217 does not have needs its digits: `@db.amount.minor 'BTC', 8`, `.ref 'currency', 8`. `@db.column.precision` does not go with it.
- **With `.ref`, another currency keeps the amount the user sees**: ¥1,999 → €1,999.00, stored `1999` → `199900`. Fewer digits cut it.
- **Without a currency the input is locked** ("Choose a currency first"). Put the currency above the amount.
- Load a record as a whole (`formData.value = row`). `Object.assign(formData.value, row)` counts as a user who changes the currency.
- In a component of your own the value is the text `"19.99"`, and it writes the same.
- A form type with `amount: Payment.amount` loses `.ref`: write `@db.amount.minor.ref 'currency'` again there, else the user sees `1999`.
- A patch: [form-change-tracking.md](form-change-tracking.md#what-the-patch-holds). Tables: [filtering.md](../../atscript-ui-tables/references/filtering.md#amounts-in-cents).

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
