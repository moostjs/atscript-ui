# Filters

`<AsFilters>` shows one input for each path in `filterFields`; the user chooses others in the settings, tab "Filters". Behind each input and in the menu of a column is a dialog for several conditions. The table asks for the rows 500 ms after the last change, from page 1.

**Hidden inputs still filter**: `filterFields` and `filters` are independent. To clear a condition call `removeFieldFilter(path)` or `resetFilters()`.

## Which columns

All that the server lists as filterable in `/meta`. Lists and objects that SQL stores as JSON take only "is empty" / "is not empty", when they are optional. Encrypted fields and `@db.compute.host` take none. In code ask `isColumnFilterable(column)` of `@atscript/ui-table`, not `column.filterable`, which is `false` for the JSON case.

The type gives the kind of input:

| Type                                                              | Input                                                                                                                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `string`                                                          | text: contains, begins, ends, equals, a pattern, between                                                                                         |
| `number`, `decimal`, `long`                                       | number                                                                                                                                           |
| `number.timestamp`, `string.isoDate`, `string.day`, `string.date` | days, with a calendar; the first two with a time on request                                                                                      |
| `'open' \| 'paid'`, `boolean`                                     | list of the values, with their `@ui.literalLabel`                                                                                                |
| `@db.rel.FK`, `@ui.valueHelp`                                     | list of the other table's rows with their label. Needs `@db.http.path` and a controller there. If the user may not read it: an input for the key |
| `@ui.valueHelp.distinct` on a `string` or `number`                | the values that the column has. Needs `@db.http.path` on **this** table, else there is no list                                                   |

- A date in a plain `number` or `string` is not known as one: use the right type, or `@ui.table.type 'date'` on a number in milliseconds.
- `@ui.type 'select'` turns the list of another table into checkboxes, up to 200 rows.
- A condition of `@ui.valueHelp` that names a field of the form does not count here.

## What a user can type

Enter makes a condition of the text, shown as a chip. A text that is no value for the column (also a part of a UUID, a date or an IP address where it is compared exactly) stays in the input and sends nothing.

**A pasted list is many "equals" at once.** Cells of a spreadsheet: each cell a value, over all rows and columns. In one line: split at semicolons, and at commas or spaces only where the column is no plain text (numbers, dates, ids, options, references), so "New York" stays one value. The field says "24 values added" and offers Undo (also Ctrl+Z); what does not fit stays in the input, and Enter reads it again. More than 10 values are one chip. Codes of a reference are looked up, up to 500 at once. In the dialog, a list pasted into an "is not" means all but these.

- The filter has one `{ type: "eq" }` per value, and the server gets `$in`, or separate comparisons where its `/meta` does not list `$in`.
- **Limits:** 5,000 values. A server with `readsByPost: true` in `/meta` (Atscript DB) gets a long query in the body of a `POST` and takes 5,000 conditions and 30,000 values, all filters together: a list is one condition, each day one, each "is not" a day two. Any other one, and a `queryFn`, gets it in the address: about 1,600 numbers of 7 digits or 300 UUIDs together with all other filters. Above that the paste is refused with a message. A `queryFn` that sends the query in a body sets `maxQueryLength` to `Infinity` on the root.
- A filter that would make the page address longer than 6,000 characters is left out of it, with a note at the field; the table keeps it.
- For an input of your own: [own-ui.md](own-ui.md#filters-of-your-own).

| Typed                                                                            | Finds                                                                       |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `tea`, `tea*`, `*tea`                                                            | contains, begins, ends (texts); on numbers the value itself                 |
| `=tea`, `!=tea`                                                                  | exactly this, anything but this                                             |
| `>100`, `>=`, `<`, `<=`                                                          | numbers and dates                                                           |
| `10...100`                                                                       | from – to, both included                                                    |
| `<empty>`, `!<empty>`                                                            | no value, any value (optional fields)                                       |
| `/^tea/`                                                                         | a pattern; what works depends on the database                               |
| `2026-10-05`, `2026-10`, `today-1`, `week`, `month-1`, `year`, `today-6...today` | dates: day, month, yesterday, this week, last month, this year, last 7 days |

Numbers have a point (`12.50`) in every language, dates the order year-month-day. A label works too: `on its way`.

### Amounts in cents

For `@db.amount.minor` the user types `>=19.99`; code, addresses and saved views hold `1999`. **With a currency for each row (`.ref`) the table first asks for one** ("Filter by one currency first") and takes only "is empty" until then. A filter on one currency, a forced filter, or a type whose currencies have equal digits (`'EUR' | 'USD'`) opens it. Sorting goes by the stored number: right within one currency only.

## How conditions combine

- Several columns: all have to match. Several conditions on one column: **one is enough**. "Is not" and "is not empty" always have to hold.
- So `> 100` and `< 500` on one column finds everything: take "between".
- On SQL "is not Berlin" leaves out rows without a city; add "is empty".

## From code

A filter is a list of conditions for each path, `value` is always a list:

| `type`                             | `value`      |
| ---------------------------------- | ------------ |
| `eq` `ne` `gt` `gte` `lt` `lte`    | one value    |
| `contains` `starts` `ends` `regex` | one text     |
| `bw`                               | `[from, to]` |
| `null` `notNull`                   | `[]`         |

```ts fragment
state.setFieldFilter("total", [{ type: "gte", value: ["500"] }]); // React: table.setFieldFilter(…)
state.setFieldFilter("createdAt", [{ type: "bw", value: ["today-6", "today"] }]);
state.addFilterField("total"); // shows its input, too
```

- Write values as texts; the table sends what the column stores (number, boolean, milliseconds, a `decimal` as text). An amount in cents is `["1999"]`.
- **Never store worked-out dates.** `today-6` stays relative in links and saved views; a number of milliseconds is that one moment.
- At the start: Vue `:filters="{ status: [{ type: 'eq', value: ['open'] }] }"`, React `defaultFilters`. Name the path in `filterFields` as well, or nobody sees it. With `preset` a view decides instead: [presets.md](presets.md#views-of-your-app).
- The user must not remove it: [data.md](data.md#filters-the-user-cannot-remove).
- Vue: the type `FieldFilters` comes from `@atscript/ui-table`; install it. React: from `@atscript/react-table`.

## Days and time zones

A day becomes two moments in the time zone of the table: `timeZone` of the root, else that of the cells ([cells.md](cells.md#language-and-time-zone)), else the browser. "This week" begins by the language of the cells; `weekStart` (`1` Monday to `7` Sunday) says it for sure. A `string.day` is the same day everywhere. `string.isoDate` is compared as a text: store UTC (`…Z`), a value with an offset is found on the wrong day.

A day is sent as a range. If `filterOps` of the field has no `$gte` and `$lt` (some SAP services), a `string.day` / `string.date` keeps "on" (and "not on" with `$ne`), Today, Yesterday and its list of values, sent as the day itself; a month is refused. A timestamp and a `string.isoDate` then have no filter for a day, only their list of values (`@ui.valueHelp.distinct`).

## Conditions no field can hold

"Large and paid, **or** small and open" is a residual filter: a filter of Atscript DB in the list `residualFilters`. The bar shows it as a chip in words, which the user can remove but not edit.

```ts fragment
state.setResidualFilters([
  {
    $or: [
      { total: { $gt: "500" }, status: "paid" },
      { total: { $lte: "50" }, status: "open" },
    ],
  },
]); // React: table.setResidualFilters(…); [] removes all
```

- Counts for rows, export, "all matching rows" and the address. **A saved view cannot keep it**: the view counts as changed, and opening a view with filters removes it.
- Related rows: `{ lines: { $some: { product: "Teapot" } } }`, when the relation has `@db.rel.filterable`.
- What fits a field belongs into `filters`. Split a whole filter: `decomposeUniqueryFilter(expr, { knownFields, carry: true })` of `@atscript/ui-table` gives `{ filters, residual }`; `knownFields` are the paths of `allColumns`.
- With a field this user may not see it is left out as a whole: the table shows more rows.
- `residual` set to `false` on `<AsFilters>` hides the chips; show them elsewhere with `<AsResidualFilter>`, or nobody knows why rows are missing.

## Inputs and dialogs of your own

One select for one column, your date picker in our dialog, a dialog of yours: [own-ui.md](own-ui.md#filters-of-your-own).

Functions of `@atscript/ui-table` for a column: `columnFilterConditions(column)` (what it offers; the server refuses others), `columnDefaultCondition(column)`, `columnFilterKind(column)` (`"text"`, `"number"`, `"boolean"`, `"enum"`, `"ref"`, `"date"`, `"datetime"`), `parseColumnFilterInput(text, column)` (a condition or `undefined`), `conditionLabel(type, kind)`, `temporalShortcuts()` (Today, Last 7 days, …), `filledFilterCount(filters)`. For a query without a table: `buildTableQuery({ visibleColumnPaths, sorters, filters, encodeCondition: createColumnValueEncoder(tableDef.columns, { timeZone }) })`; without the encoder dates and numbers from texts are wrong. Several values are sent as `$in` / `$nin`; for a server that takes none on a field add `takesList: (field, op) => false` (also in `filtersToUniqueryFilter`).
