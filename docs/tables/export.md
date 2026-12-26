---
description: Download all rows of a table's filter as a CSV file - with the labels of the cells, without formulas that run in a spreadsheet, with progress and cancel - or let the server write the file.
---

# Export

`useTableExport()` reads **all** rows that match the filter and the search, page by page, and writes a CSV file from the visible columns:

::: vue

```vue
<!-- src/ExportButton.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { downloadExport, useTableExport } from "@atscript/vue-table";

const { exportRows, exporting, progress } = useTableExport();
const failed = ref(false);
let cancel = new AbortController();

async function run() {
  failed.value = false;
  cancel = new AbortController();
  try {
    const file = await exportRows({
      filename: "orders.csv",
      csv: { bom: true },
      signal: cancel.signal,
    });
    downloadExport(file);
  } catch (error) {
    failed.value = (error as Error).name !== "AbortError";
  }
}
</script>

<template>
  <button v-if="!exporting" type="button" @click="run">Export</button>
  <button v-else type="button" @click="cancel.abort()">
    Cancel ({{ progress?.done }} rows so far)
  </button>
  <span v-if="failed" role="alert">The export did not work. Try again.</span>
</template>
```

:::

::: react

```tsx
// src/export-button.tsx
import { useRef, useState } from "react";
import { downloadExport, useTableExport } from "@atscript/react-table";

export function ExportButton() {
  const { exportRows, exporting, progress } = useTableExport();
  const [failed, setFailed] = useState(false);
  const cancel = useRef<AbortController>(null);

  async function run() {
    setFailed(false);
    cancel.current = new AbortController();
    try {
      const file = await exportRows({
        filename: "orders.csv",
        csv: { bom: true },
        signal: cancel.current.signal,
      });
      downloadExport(file);
    } catch (error) {
      setFailed((error as Error).name !== "AbortError");
    }
  }
  if (exporting) {
    return (
      <button type="button" onClick={() => cancel.current?.abort()}>
        Cancel ({progress?.done} rows so far)
      </button>
    );
  }
  return (
    <>
      <button type="button" onClick={() => void run()}>
        Export
      </button>
      {failed && <span role="alert">The export did not work. Try again.</span>}
    </>
  );
}
```

:::

Put the button inside `<AsTableRoot>`. Outside of it, give the function the table: in Vue `useTableExport(context)` with the result of `useTableContext()`, in React `useTableExport(table)` with the handle of [`useTable`](./state#from-outside).

The filter, the search, the sorting and `forceFilters` of that moment count, [selected rows](./selection) do not. Rows that a user may not see are not in the file, as the server does not send them. On a [table with totals](./totals) the file has the single rows too, not the groups.

## Options {#options}

All are optional:

| Option                     | Default        | What it does                                                                                                               |
| -------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `columns`                  | `"visible"`    | the visible columns in their order, or [a list of paths](#columns)                                                         |
| `filename`                 | `"export.csv"` | `.csv` is added if it is missing                                                                                           |
| `csv.bom`                  | `false`        | `true` writes a mark at the start of the file. Without it, Excel shows "Müller" as "MÃ¼ller"                               |
| `csv.delimiter`            | `","`          | Excel expects `";"` in countries that write `1,5`                                                                          |
| `csv.escapeFormulas`       | `true`         | [formulas](#formula-escaping) become texts                                                                                 |
| `formatters`, `formatCell` |                | [other values](#cell-values) for one column, or for all                                                                    |
| `maxRows`                  |                | stops after so many rows. **The file does not say that it is cut:** compare `rowCount` of the result with `total`          |
| `pageSize`                 | `500`          | rows in one request                                                                                                        |
| `signal`                   |                | cancels at once, with the request that is on its way. `exportRows` then fails with an error whose `name` is `"AbortError"` |
| `onProgress`               |                | is called with `(done, total)` after each page. `progress` has the same. `total` is missing until the first answer         |
| `format`                   | `"csv"`        | `"rows"` gives [lists of values](#format-rows) in place of a text                                                          |

- One export runs at a time. A second call fails until the first one has ended, so hide or disable the button while `exporting` is `true`.
- If one request fails, the whole export fails, and there is no half file.
- It is not a snapshot. If orders are added or deleted while it runs, one may be missing or be there twice. The key of the table is added to the sorting, so that equal rows do not change places by themselves.

## The columns {#columns}

`columns: ["id", "due", "total"]` writes these, in this order, whether they are visible or not. Take paths of the table's own columns. Any other field, such as one with `@ui.table.exclude`, comes out **empty**, unless [`alwaysSelected`](./extra-fields#alwaysselected) asks for it. In development the console names such paths.

[Columns that the server does not know](./display-columns) are left out, until you say what to write:

```ts fragment
const file = await exportRows({
  formatters: { profit: (value, column, row) => Number(row.total) - Number(row.cost) },
});
```

## What is written {#cell-values}

The file is for a spreadsheet, so it has the words of the cells, but plain values:

| Value                                               | In the file                                                                   |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| a fixed value, a boolean                            | the [label](./value-labels), "Yes" or "No"                                    |
| a [reference](./filter-pickers#dictionary-bindings) | the text as in the cell: "Ada Lovelace (7)"                                   |
| a number, an amount                                 | the number alone: `1250.5`, without the currency or the unit                  |
| an amount [in cents](./cells#numbers)               | in the main unit, as in the cell: `19.99` for `1999`. A formatter gets `1999` |
| a day, `string.day`                                 | `2026-10-05`                                                                  |
| a moment, `number.timestamp`                        | **milliseconds**, `1767225600000`. Give it a formatter, as below              |
| a list                                              | the texts with ", " between them                                              |
| an object                                           | JSON                                                                          |
| nothing                                             | an empty field                                                                |

[Cells of your own](./custom-cells) have no part in this. A formatter gets the value, the column and the row. What it returns is written, and `undefined` means "as usual":

```ts fragment
const file = await exportRows({
  formatters: {
    createdAt: (value) => new Date(Number(value)).toISOString(),
    total: (value) => `${value} EUR`,
  },
});
```

`formatCell` is asked for every column that has no formatter of its own.

## Formulas {#formula-escaping}

A spreadsheet runs a cell that starts with `=`, `+`, `-` or `@`. If a customer writes `=HYPERLINK(…)` into a note, it would run on the computer of whoever opens the file. So the export puts a `'` before every text that starts with one of these, or with a tab or a line break. Negative numbers stay numbers.

The `'` is a part of the file: a phone number comes as `'+49 555 1234`.

::: danger Switch it off only for programs
Set `escapeFormulas: false` if a program reads the file, never if people open it in a spreadsheet.
:::

## Another format {#format-rows}

With `format: "rows"` you get `columns` with the labels, `columnPaths`, and `rows`, one list of values for each row. Give them to a library that writes Excel files, for example:

```ts fragment
const { columns, rows } = await exportRows({ format: "rows" });
const sheet = XLSX.utils.aoa_to_sheet([columns, ...rows]);
```

`downloadExport` takes only a CSV export. Without a browser, as on a server, it does nothing and returns `false`.

## Let the server write it {#server}

The browser holds the whole file in its memory. For hundreds of thousands of rows, or a file that arrives later, write an [action](https://db.atscript.dev/http/actions) that makes the file on the server and returns its address. Open it in your [listener](./actions#the-action-emit):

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

### The CSV writer alone {#writing-csv-on-the-server}

`@atscript/ui-table/csv` has the writer without the table. Install `@atscript/ui-table` on the server. The writer needs no other package, quotes the values, and treats formulas in the same way:

```ts
import { toCsv } from "@atscript/ui-table/csv";

const orders = [{ id: 7, note: "=1+1" }];

export const csv = toCsv(
  ["No.", "Note"],
  orders.map((order) => [order.id, order.note]),
  { bom: true },
);
```

## Next steps

- [Filters](./filtering): what decides which rows are in the file
- [Select All Matching Rows](./select-all-matching)
- [Labels for Values](./value-labels)
