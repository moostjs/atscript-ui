# Export

`<AsExportButton format="xlsx" filename="orders" totals filters />` inside `<AsTableRoot>` downloads **all** rows of the filter, the search and `forceFilters`, in the table's sorting, with the visible columns, and shows progress and "Cancel". Without `format` it is CSV. Selected rows play no part. Props are the options below; events `@exported` / `onExported` (result) and `@error` / `onError`; the default slot / `children` replaces the text of the button.

A button of your own:

```vue
<!-- src/ExportButton.vue, inside <AsTableRoot> -->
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
      format: "xlsx",
      filename: "orders",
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

React: the same hook, `exporting` and `progress` are plain values; keep the `AbortController` in `useRef<AbortController>(null)`, `failed` in `useState`. Outside of the table: `useTableExport(table)` with the handle, in Vue `useTableExport(context)`.

| Option                              | Default                                                |                                                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format`                            | `"csv"`                                                | `"xlsx"`; or `"rows"`: `{ columns, columnPaths, rows }`, lists of values for a file of another kind                                                                                        |
| `filename`                          | `"export"`                                             | the ending is added                                                                                                                                                                        |
| `columns`                           | `"visible"`                                            | a list of paths of the table's own columns, in this order, shown or not. Another field is **empty** unless `alwaysSelected` loads it                                                       |
| `totals`, `filters`                 | `false`                                                | Excel: the line "Total" below, one per currency (with several, other units on lines of their own); a sheet with the user's filters (never `forceFilters`)                                  |
| `content`, `maxGroups`              | `"rows"`, `2000`                                       | Excel: `"groups"` of the table's `grouping`, or `"both"`                                                                                                                                   |
| `csv`                               | `{ bom: false, delimiter: ",", escapeFormulas: true }` | without `bom: true` Excel shows "MÃ¼ller"; `delimiter: ";"` for Excel in countries that write `1,5`                                                                                        |
| `formatters`                        |                                                        | `{ createdAt: (value, column, row) => … }`; `undefined` keeps the usual value. It may return a `Date` or `{ value, format: { currency, unit, digits, date } }`; CSV writes the value alone |
| `formatCell`                        |                                                        | the same for all columns without a formatter                                                                                                                                               |
| `maxRows`                           |                                                        | stops there. An Excel file says so in its last line, a CSV file **does not**: compare `rowCount` of the result with `total`                                                                |
| `pageSize`, `concurrency`           | `1000`, `3`                                            | rows in a request, and requests at the same time after the first one. A `queryFn` of the app is called several times at once                                                               |
| `signal`, `onProgress(done, total)` |                                                        | a cancel ends the export at once, with all requests; `exportRows` rejects with the `name` `"AbortError"`                                                                                   |

- One export at a time: a second call rejects. One failed request fails the whole export, no half file.
- **Excel**: numbers and dates are real ones, moments in the table's time zone. An amount whose currency is in another field has a column with that currency beside it. The code of the writer loads with the first export; no library is needed.
- `totals` come from the database for the columns with `@db.column.measure`, over all rows of the filter, and need no `grouping`; `content: "groups"` needs one.
- `ExportError` with `code`: `"tooManyRows"` (over 1,048,576) or `"writerNotLoaded"` (offline: call again, Safari needs a page reload; new deployment: reload). `<AsExportButton>` words both.
- **In CSV a `number.timestamp` is milliseconds**: `createdAt: (value) => new Date(Number(value))`. Amounts are bare numbers without currency, those in cents in the main unit (`19.99`); labels, Yes / No and the texts of codes as in the cell; lists joined by ", ".
- Cells of your own play no part. A [display column](columns.md#a-column-the-server-does-not-have) needs a formatter to be in the file.
- In CSV texts that start with `=`, `+`, `-`, `@` get a `'` in front, against formulas that run on the computer of the reader; `+49 …` too. `escapeFormulas: false` only for a file that a program reads. Excel files need none of this.
- `downloadExport` takes CSV and Excel, and returns `false` without a browser.

**Hundreds of thousands of rows** are for the server: an action with `@DbAction` that writes the file and returns its address, opened in the listener with `location.assign((result.data as { url: string }).url)`. Never `processor: "custom"`: the server does not hear of that. An action of the table does not get the filter; one for [all matching rows](selection.md#all-matching-rows) does. The writers alone, on a server:

```ts
import { createXlsx } from "@atscript/ui-table/xlsx";
import { typedSheet } from "@atscript/ui-table/typed-sheet";
import { Order } from "./order.as";

export async function writeOrders(pages: AsyncIterable<Order[]>): Promise<Blob> {
  // The currency of an amount has to be in the rows. Pass `locale`, and `t` for another language.
  const { columns, row } = typedSheet(Order, ["id", "due", "total"], { locale: "en-US" });
  const book = createXlsx({ timeZone: "Europe/Amsterdam" });
  const sheet = book.sheet("Orders", columns);
  for await (const orders of pages) await sheet.add(orders.map(row));
  return book.finish();
}
```

CSV: `toCsv(header, rows, { bom: true })` of `@atscript/ui-table/csv`.
