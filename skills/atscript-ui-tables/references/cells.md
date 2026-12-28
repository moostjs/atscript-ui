# Cells

`types={createDefaultCellTypes()}` on the root. Without it every cell is a plain text at the left.

## Which cell a column gets

| Field                                   | Type       | Shows                                                                 |
| --------------------------------------- | ---------- | --------------------------------------------------------------------- |
| `string`                                | `text`     | the text; a line break is a space, HTML is text                       |
| `number`, `decimal`, `long`             | `number`   | `1250`, `€1,250.00`, `12.5 kg`, at the right                          |
| `boolean`                               | `boolean`  | Yes, No, or the labels                                                |
| `string.day`, `string.date`             | `date`     | `Oct 05, 2026`                                                        |
| `number.timestamp`, `string.isoDate`    | `datetime` | `Oct 05, 2026, 02:30 PM`; tooltip in UTC                              |
| a date with `@ui.table.type 'relative'` | `relative` | `3 days ago`, worked out once                                         |
| `'open' \| 'paid'`                      | `enum`     | the `@ui.literalLabel`                                                |
| a reference                             | `ref`      | `Ada Lovelace (7)`: the `@ui.dict.label` of the other row and the key |
| a list                                  | `array`    | a chip for each value; objects as JSON                                |
| an object with `@db.json`               | `object`   | a button that opens it as JSON                                        |
| an object without                       | –          | a column for each field: `shipTo.city`                                |
| several types                           | `union`    | what fits the value                                                   |

- **Numbers have no separators by themselves**, `1250`, so that an order number stays one. `@db.amount.currency 'EUR'` or `.currency.ref 'currency'`, `@db.unit 'kg'`, `@db.column.precision 10, 2` format them. The field with the currency is loaded with the column. Digits of an amount are never cut. An amount in cents (`@db.amount.minor`) shows `€19.99` for `1999`; without a known currency the bare number.
- Empty: `null`, `""`, an empty list; in a date column also `0` and what is no date. An empty column of dates often means seconds in place of milliseconds.
- `@ui.table.type` changes the cell, and on a stored number or text the filter too.
- Only some cells, for a small bundle: `{ number: AsCellNumber, date: AsCellDate }`, each imported from its own file.

## Language and time zone

Numbers and dates of a table (cells, chips, filters, charts, totals, tiles, exports) follow the language of the app (`provideAsLocale`, `<AsLocaleProvider>`) and the country of the browser, else the browser alone. The time zone is the browser's. Say another choice once around the tables, and leave out the rest. A `locale` named here is taken as it is: `en` writes American dates for everybody.

```ts fragment
// Vue, in the setup of a component above the tables; also a ref or a function
provideCellLocale({ timeZone: "Europe/Berlin" }); // and `locale: "de-DE"`, if not that of the app
```

React: `<AsCellLocaleProvider locale="de-DE" timeZone="Europe/Berlin">`. `language` and `timezone` work in Vue, too. Date filters use the same zone; `timeZone` of the root sets it for one table. "Yes", "No" and the menus follow the language of the app ([i18n.md](../../atscript-ui/references/i18n.md)), not this.

## The same text without a table

In a mail, a list of changes, a PDF, an answer to a model; on a server too. Never format a value by hand there.

```atscript
// src/invoice.as
export interface Invoice {
    @ui.literalLabel 'open', 'To be paid'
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

// reader: { locale: "nl-NL", timeZone: "Europe/Amsterdam", t }
export function reminder(invoice: Invoice, reader: CellTextOptions): string {
  const text = (path: string) => formatFieldValue(Invoice, path, invoice, reader);
  return `Please pay ${text("amount")} by ${text("dueOn")}.`; // € 1.234,56 by 05 okt 2026
}

export function change(path: string, before: Invoice, after: Invoice, reader: CellTextOptions) {
  const [old, now] = [before, after].map((row) => formatFieldValue(Invoice, path, row, reader));
  return `${path}: ${old} → ${now}`; // status: To be paid → paid
}
```

- **On a server pass `locale`, `timeZone` and `t`**, else the machine decides, and labels stay as written. `t("To be paid")` words a label, `t("UI_YES")` and `t("UI_NO")` a boolean: `useTranslate()` of Moost in a request, a function of your own in a job. Never `setUiLocale` on a server.
- Pass the whole row: currency, unit and `@ui.valueLabel` text are in other fields. The name behind any other reference needs `valueText: (column, value) => ({ text, arrangement })`.
- Paths: `address.city`, `lines.0.amount`, `tags.0`. Missing value: `""`. Unknown path: throws.
- It writes hidden and secret fields too, when asked. Check who reads it.

## A cell for one column of one table

It goes **into** the `<td>` the table makes. Never write a `<td>` here.

```vue
<AsTable>
  <template #cell-id="{ value, row }">
    <RouterLink :to="`/orders/${value}`">{{ value }} ({{ row.status }})</RouterLink>
  </template>
  <template #header-due="{ column }">
    <abbr title="The day the money should be here">{{ column.label }}</abbr>
  </template>
</AsTable>
```

`#cell-<path>` gets `value`, `row`, `column`; `#header-<path>` gets `column`. A path with a dot is written as it is: `#cell-shipTo.city`.

```tsx
import { AsTable, defineCells, type AsHeaders } from "@atscript/react-table";
import { Link } from "react-router";
import type { Order } from "./order.as";

// both outside of the component, or in useMemo: new functions render all cells again
const cells = defineCells<typeof Order>({
  id: ({ value, row }) => (
    <Link to={`/orders/${value}`}>
      {value} ({row.status})
    </Link>
  ),
});
const headers: AsHeaders = {
  due: ({ column }) => <abbr title="The day the money should be here">{column.label}</abbr>,
};

export const OrdersTable = () => <AsTable cells={cells} headers={headers} />;
```

An own header can still be dragged and resized; sort arrow and menu are then yours. `__actions` is the path of the actions column.

## A cell component

For a column in all tables, by a name in the type (`@ui.table.component 'status'`) and in the map `components`; for all columns of a type, in `types`: `{ ...createDefaultCellTypes(), date: DayCell, datetime: DayCell }`. The name wins. A table without the name shows its usual cell.

**The component makes the `<td>`.**

Vue: one `<td>` as the only root; role, classes, styles and attributes of the type land on it. Declare **both** props, else one ends up as text in the HTML.

```vue
<!-- src/StatusCell.vue: :components="{ status: StatusCell }" -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useCellText } from "@atscript/vue-table";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellText } = useCellText(); // also cellItems(row, column): one text for each value of a list
</script>

<template>
  <td><strong>{{ cellText(row, column) }}</strong> by {{ row.carrier }}</td>
</template>
```

React: spread `cellProps` on the `<td>`; a class of your own is joined with `cellProps.className`.

```tsx
// src/status-cell.tsx: components={{ status: StatusCell }}, the map outside of the component
import { useCellText, type AsCellComponentProps } from "@atscript/react-table";

export function StatusCell({ row, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column); // a list: useCellItems(row, column)
  return (
    <td {...cellProps}>
      <strong>{text}</strong> by {String(row.carrier)}
    </td>
  );
}
```

- Only to show what is good or bad, write no cell: [`cellStatus`](customization.md#the-status-of-cells-and-rows).
- The value of the cell: `getCellValue(row, column.path)`, in React the prop `value`.
- `cellText` is the text of our own cell: labels, money, dates, the name for a code (asked for only by cells that use it).
- The value can be missing. A `decimal` is a text: never put it through `Number()` to show it.
- `@ui.table.attr 'max', '100'` arrives as a prop when the component declares it, else as an attribute.
- The export does not run your cells.
- **A button in a cell** stops the click (`@click.stop`, `event.stopPropagation()`), else it is a click on the row as well. Enter and Space stay with buttons, links, inputs and elements with such a role, not with a `<div>`. `data-as-nav-keys` on a button gives Enter back to the row. For something done with a row take an [action](actions.md).

### A cell with a state of its own

An open detail or a half-typed text belongs to one row, but the table shows other rows in the same place after sorting, paging, scrolling. Vue: give the part with the state the row as its key, `<td><NoteEditor :key="String(row.id)" :row="row" /></td>`. React: the state goes with its row when the table knows the row by `@meta.id` or `rowValueFn`. When the row leaves the page the state is gone.

## Fields a cell needs

The table asks for the visible columns and the key only.

```atscript
// src/customer.as
@db.table 'customers'
export interface Customer {
    @meta.id
    id: number

    @meta.label 'Customer'
    @ui.table.component 'nameAndCity'
    @ui.table.selectWith 'city' // loaded while this column is visible; one line for each field
    name: string

    @ui.table.exclude // no column of its own
    city: string
}
```

- Cards, `rowClass`, `cellStatus`, display columns and actions of your page have no field for the annotation: `alwaysSelected={["city"]}` on the root loads it with every row.
- The currency, the unit and the text of `@ui.valueLabel` come by themselves.
- If the server hides the field from this user, it is missing in the row: write a cell that works without it.
- `@ui.table.fn.classes`, `.styles`, `.attr` read the row too, and need `installDynamicResolver()`: [getting-started.md](../../atscript-ui/references/getting-started.md#styles-and-start).
