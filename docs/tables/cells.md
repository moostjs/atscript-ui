---
description: What a table shows for each type of field - texts, amounts, dates, Yes and No, lists, objects and unions - with empty, long and unexpected values, and the language and time zone of cells.
---

# Built-in Cells

Each column has a cell component, chosen by the type of its field. You get ours with `createDefaultCellTypes()`:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot url="/api/orders" :types="types">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";

const types = createDefaultCellTypes(); // outside of the component

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" types={types}>
    <AsTable />
  </AsTableRoot>
);
```

:::

Without `types` the values are written the same way, but every cell is a plain text: numbers stand at the left, a list is `gift, insurance`, an object is JSON.

## Which cell a column gets {#default-cell-type-map}

| The field                                                      | Column type | Component          | Shows, for example                                                    |
| -------------------------------------------------------------- | ----------- | ------------------ | --------------------------------------------------------------------- |
| `string`                                                       | `text`      | `AsTableCellValue` | `Ring twice`                                                          |
| `number`, `decimal`, `long`                                    | `number`    | `AsCellNumber`     | `1250`, `€1,250.00`, `12.5 kg`, at the right                          |
| `boolean`                                                      | `boolean`   | `AsTableCellValue` | `Yes`, `No`, or [your labels](./value-labels)                         |
| `string.day`, `string.date`                                    | `date`      | `AsCellDate`       | `Oct 05, 2026`                                                        |
| `number.timestamp`, `string.isoDate`                           | `datetime`  | `AsCellDate`       | `Oct 05, 2026, 02:30 PM`                                              |
| a date with `@ui.table.type 'relative'`                        | `relative`  | `AsCellDate`       | `3 days ago`                                                          |
| fixed values, `'open' \| 'paid'`                               | `enum`      | `AsTableCellValue` | the [label](./value-labels) of the value                              |
| a [reference](./filter-pickers#dictionary-bindings) to a table | `ref`       | `AsTableCellValue` | `Ada Lovelace (7)`: the text of the other row, and the key            |
| a list, `string[]`, or a tuple                                 | `array`     | `AsCellArray`      | a small box for each value. Objects: a button that opens them as JSON |
| an object with `@db.json`                                      | `object`    | `AsCellJson`       | a button that opens it as JSON                                        |
| an object without `@db.json`                                   | –           | –                  | a column for each of its fields, `shipTo.city`                        |
| several types, `Card \| Invoice`                               | `union`     | `AsCellUnion`      | what fits the value: text, boxes, or the button                       |

`?` and `| null` change nothing: `number.timestamp | null` is a `datetime` column.

`@ui.table.type` above the field takes another one of these types. It can [change the filter too](./annotations#cell-and-filter). For a look of your own, write [a cell of your own](./custom-cells).

## Numbers

| In the type                  | Shows                                                                                                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| nothing                      | the digits without separators, `1250`, so that a number of an order stays one                                                                                                     |
| `@db.amount.currency 'EUR'`  | an [amount in this currency](https://db.atscript.dev/api/quantities): `€1,250.00`. `@db.amount.currency.ref 'currency'` takes the code from another field                         |
| `@db.amount.minor 'EUR'`     | an [amount stored in cents](/forms/locale#cents): `€19.99` for `1999`. `@db.amount.minor.ref 'currency'` takes the code from another field, so `1999` is `¥1,999` in the next row |
| `@db.unit 'kg'`              | the unit behind it: `1,250 kg`. `@db.unit.ref 'unit'` takes it from another field                                                                                                 |
| `@db.column.precision 10, 2` | the second number is the number of digits after the point: `1,250.50`                                                                                                             |

- Digits of an amount are never cut: `12.505` in dollars is `$12.505`. Other numbers are cut to their precision, not rounded.
- While the currency of an amount in cents is missing or unknown, the cell shows the stored number, `1999`.
- A [cell of your own](./custom-cells) gets an amount in cents as it is stored, `1999`. `useCellText()` gives the text `€19.99`.
- [`decimal` and `long`](https://atscript.dev/packages/typescript/exact-numbers) are shown from their text, so no digit of a large number is lost.
- The field with the currency or the unit is asked for with the column. Its own column can be hidden.

## Dates

- The tooltip has the exact moment as an ISO text, in UTC.
- A day, such as `2026-10-05`, is the same day in every time zone. A moment is shown in the [zone of the cells](#cell-locale).
- `relative` takes the largest unit: seconds, minutes, hours, days, weeks, months, years, also `in 2 days`. It is reckoned when the row is shown and does not move on by itself.

## Codes and labels

A cell shows the words for a value where the type has them: the label of a fixed value, the text of a referenced row, or [a text that the row keeps](/forms/reference-texts#a-code-with-a-text-of-the-row-ui-valuelabel). The texts of references are loaded with one request for each page of rows. Until they are there, and when there is none, the cell shows the code.

## Good and bad values

A paid order in green, a low stock with a warning sign: `cellStatus` gives a value a color and an icon. See [The status of cells and rows](./customization#status).

## Empty, long and wrong values {#unexpected-values}

| Value                                                                             | The cell                                                                     |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `null`, a missing field, `""`, an empty list                                      | is empty                                                                     |
| `0`                                                                               | is `0`, or `€0.00`. As a date it is empty, not 1970                          |
| a text that is longer than the column                                             | is cut with "…". The user can [make the column wider](./config-dialog#width) |
| a line break in a text                                                            | is a space                                                                   |
| HTML in a text                                                                    | is shown as text, never run                                                  |
| a value that is no date, an impossible day such as `2026-02-30`, in a date column | is empty                                                                     |
| a text in a number column                                                         | is shown as it is                                                            |
| another kind of value in a number column                                          | shows as text: Yes or No for `true` and `false`, JSON for an object          |
| a value that has no label                                                         | is shown as it is                                                            |

An empty cell does not say why it is empty. If a date column is empty in all rows, look at what the server sends: a time in seconds in place of milliseconds shows a day in January 1970.

To give long texts a tooltip, let the type say it: [`@ui.table.fn.attr 'title', '(row) => row.note'`](./annotations#ui-table-fn-—-dynamic-column-annotations).

## The language and time zone of cells {#cell-locale}

Numbers and dates of a table follow the [language of your app and the country of the user](/guide/i18n#country): in an app in `en`, a British user sees "05 Oct 2026", and the week starts on Monday. Without a locale of the app they follow the browser. That goes for cells, filters, chips, charts, totals, KPI tiles, the quick view and exports.

The time zone is that of the browser. To name another one, or another locale for the tables alone, say it once around your tables: a language tag, and a time zone by its [IANA name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones).

::: vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { provideCellLocale } from "@atscript/vue-table";
import OrdersPage from "./OrdersPage.vue";

const user = ref({ locale: "de-DE", timeZone: "Europe/Berlin" });
provideCellLocale(user);
</script>

<template>
  <OrdersPage />
</template>
```

It takes a ref, a function or a plain object. Another value shows all cells anew. `language` and `timezone` are other names for the same two.

:::

::: react

```tsx
// src/App.tsx
import { useState } from "react";
import { AsCellLocaleProvider } from "@atscript/react-table";
import { OrdersPage } from "./orders-page";

export function App() {
  const [user] = useState({ locale: "de-DE", timeZone: "Europe/Berlin" });
  return (
    <AsCellLocaleProvider locale={user.locale} timeZone={user.timeZone}>
      <OrdersPage />
    </AsCellLocaleProvider>
  );
}
```

:::

- What you leave out comes from your app, then from the browser. The locale of an app has no time zone.
- **`locale` is taken as it is**, without the country of the user: `en` writes "Oct 05, 2026" for everybody. If you only need a time zone, leave it out.
- `timeZone` of `<AsTableRoot>` sets the zone for one table. Cells and [date filters](./date-filters#time-zone) use the same one.
- The words "Yes" and "No" and the texts of menus follow the [language of your app](/guide/i18n), not this setting.
- To store the choice for each user, see [Settings of the User](./app-prefs).

## The same text in a mail {#without-a-table}

A mail, a list of changes, a PDF or an answer to an AI model shows the same values as the table. `formatFieldValue()` gives the text of a field from the type alone, also on a server:

```atscript
// src/invoice.as
@db.table 'invoices'
export interface Invoice {
    @meta.id
    id: number

    @ui.literalLabel 'open', 'To be paid'
    @ui.literalLabel 'paid', 'Paid'
    status: 'open' | 'paid'

    currency: db.currencyCode

    @db.amount.currency.ref 'currency'
    amount: decimal

    dueOn: string.day
}
```

```ts
// src/server/invoice-mail.ts
import { formatFieldValue, type CellTextOptions } from "@atscript/ui-table";
import { Invoice } from "../invoice.as";

export function reminder(invoice: Invoice, reader: CellTextOptions): string {
  const text = (path: string) => formatFieldValue(Invoice, path, invoice, reader);
  return `Please pay ${text("amount")} by ${text("dueOn")}.`;
}

/** `["status: To be paid → Paid"]` */
export function changes(before: Invoice, after: Invoice, reader: CellTextOptions): string[] {
  return ["status", "amount", "dueOn"]
    .map((path) => [
      path,
      ...[before, after].map((r) => formatFieldValue(Invoice, path, r, reader)),
    ])
    .filter(([, old, now]) => old !== now)
    .map(([path, old, now]) => `${path}: ${old} → ${now}`);
}
```

```ts
import { useTranslate } from "moost";
import { reminder } from "./invoice-mail";

// "Please pay € 1.234,56 by 05 okt 2026."
reminder(invoice, { locale: "nl-NL", timeZone: "Europe/Amsterdam", t: useTranslate() });
```

- **On a server, pass all three.** Without `locale` and `timeZone` the text follows the machine, without `t` it has the labels as you wrote them, and Yes and No in English.
- `t` gets a label by its own text, `t("To be paid")`, and Yes and No as `t("UI_YES")` and `t("UI_NO")`. In a request, that is `useTranslate()` of Moost [with our texts registered](/guide/i18n-server#give-the-server-its-translations). In a job, pass a function for the language of the reader.
- **Give it the row, not only the field**: the currency, the unit and [the text of a code](./value-labels) are in other fields of it.
- A path leads into objects, `address.city`, related rows, and lists, `lines.0.amount`.
- A missing value is `""`. A path that the type does not have throws.
- It writes every field you ask for, also one that no table shows. Who may read it is for you to check.

## Only some of them

Each cell can be imported alone, for a small map of your own:

::: vue

```ts
import AsCellDate from "@atscript/vue-table/as-cell-date";
import AsCellNumber from "@atscript/vue-table/as-cell-number";

export const types = { number: AsCellNumber, date: AsCellDate, datetime: AsCellDate };
```

:::

::: react

```ts
import { AsCellDate } from "@atscript/react-table/as-cell-date";
import { AsCellNumber } from "@atscript/react-table/as-cell-number";

export const types = { number: AsCellNumber, date: AsCellDate, datetime: AsCellDate };
```

:::

A type without an entry shows the plain text. More on size is in [Bundle Size](/guide/bundle-optimization).

## Next steps

- [Cells of Your Own](./custom-cells)
- [Labels for Values](./value-labels)
- [Columns: Order, Width, Visibility](./config-dialog)
