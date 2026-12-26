---
description: Write an Excel or a CSV file on your server - started by a button of the table, with the numbers, dates and labels of your type, for many rows or a file that arrives later.
---

# Export on the Server

A browser holds the whole file in its memory, and the user has to wait on the page. For hundreds of thousands of rows, or a file that arrives later, let the server write it. The writers of the [export](./export) work there as well. Install `@atscript/ui-table` on the server.

## An Excel file {#excel}

`typedSheet` makes the columns and the cells from your type: its labels, numbers with their currency, and dates.

```ts
import { createXlsx } from "@atscript/ui-table/xlsx";
import { typedSheet } from "@atscript/ui-table/typed-sheet";
import { Order } from "./order.as";

export async function writeOrders(pages: AsyncIterable<Order[]>): Promise<Buffer> {
  const { columns, row } = typedSheet(Order, ["id", "due", "total"], { locale: "en-US" });
  const book = createXlsx({ timeZone: "Europe/Amsterdam" });
  const sheet = book.sheet("Orders", columns);
  for await (const orders of pages) await sheet.add(orders.map(row));
  return Buffer.from(await (await book.finish()).arrayBuffer());
}
```

- **Add the rows page by page.** They are packed as they come, so only the packed part stays in memory.
- An amount whose currency is in another field has a column with that currency beside it. So read that field with the rows.
- Pass `locale` each time, and [`t`](/api/ui-values#usertext) for another language. A code comes without the text of its dictionary, unless the row has it ([`@ui.valueLabel`](./value-labels)).
- `timeZone` is that of moments, such as a `number.timestamp`. Excel has no time zones.

`createXlsx` needs no type. A cell can also be a plain value, or a value [with a format](/api/ui-table#createxlsx):

```ts
import { createXlsx } from "@atscript/ui-table/xlsx";

const book = createXlsx();
const sheet = book.sheet("Orders", [{ label: "No." }, { label: "Total", width: 14 }]);
await sheet.add([[7, { value: 19.99, format: { currency: "EUR", digits: 2 } }]]);
export const file: Blob = await book.finish();
```

It needs Node.js 22 or later, and no other package.

## A CSV file {#csv}

`toCsv` quotes the values and [disarms formulas](./export#formula-escaping):

```ts
import { toCsv } from "@atscript/ui-table/csv";

const orders = [{ id: 7, note: "=1+1" }];

export const csv = toCsv(
  ["No.", "Note"],
  orders.map((order) => [order.id, order.note]),
  { bom: true },
);
```

## Start it from the table {#action}

Write an [action](https://db.atscript.dev/http/actions) that makes the file on the server and returns its address. Open it in your [listener](./actions#the-action-emit):

::: vue

```vue
<script setup lang="ts">
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type ActionResult,
  type TVueTableActionInfo,
} from "@atscript/vue-table";

function onAction(action: TVueTableActionInfo, ids: unknown[], result: ActionResult) {
  if (action.name === "exportAll" && result.ok && result.kind === "backend") {
    location.assign((result.data as { url: string }).url);
  }
}
</script>

<template>
  <AsTableRoot url="/api/orders" @action="onAction">
    <AsTableActions />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type ActionResult,
  type TTableActionInfo,
} from "@atscript/react-table";

function onAction(action: TTableActionInfo, ids: unknown[], result: ActionResult) {
  if (action.name === "exportAll" && result.ok && result.kind === "backend") {
    location.assign((result.data as { url: string }).url);
  }
}

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" onAction={onAction}>
    <AsTableActions />
    <AsTable />
  </AsTableRoot>
);
```

:::

The method for the action has to be one with `@DbAction`: the server never hears of an action with `processor: "custom"`. An action for the table does not get the filter. To send it along, make it one for [all matching rows](./select-all-matching).

## Next steps

- [Export](./export): in the browser, with a ready button
- [Actions](./actions)
- [Select All Matching Rows](./select-all-matching)
