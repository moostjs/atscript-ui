# Export

`useTableExport()` reads **all** rows of the filter, the search and `forceFilters`, page by page in the table's sorting, and writes the visible columns as CSV. Selected rows play no part. [Totals](totals.md) cannot be exported: the file has the single rows.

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
      filename: "orders.csv",
      csv: { bom: true }, // else Excel shows "MÃ¼ller"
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

| Option                              | Default                                                |                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `columns`                           | `"visible"`                                            | a list of paths of the table's own columns, in this order, shown or not. Another field is **empty** unless `alwaysSelected` loads it |
| `filename`                          | `"export.csv"`                                         |                                                                                                                                      |
| `csv`                               | `{ bom: false, delimiter: ",", escapeFormulas: true }` | `delimiter: ";"` for Excel in countries that write `1,5`                                                                             |
| `formatters`                        |                                                        | `{ createdAt: (value, column, row) => … }`; `undefined` keeps the usual value                                                        |
| `formatCell`                        |                                                        | the same for all columns without a formatter                                                                                         |
| `maxRows`                           |                                                        | stops there. **The file does not say so**: compare `rowCount` of the result with `total`                                             |
| `pageSize`                          | `500`                                                  | rows in a request                                                                                                                    |
| `signal`, `onProgress(done, total)` |                                                        | a cancel ends the export at once, with the request on its way; `exportRows` rejects with the `name` `"AbortError"`                   |
| `format`                            | `"csv"`                                                | `"rows"`: `{ columns, columnPaths, rows }`, lists of values for a library that writes Excel files                                    |

- One export at a time: a second call rejects. One failed request fails the whole export, no half file.
- **A `number.timestamp` comes as milliseconds**: `createdAt: (value) => new Date(Number(value)).toISOString()`. Amounts are bare numbers without currency, those in cents in the main unit (`19.99`); labels, Yes / No and the texts of codes as in the cell; lists joined by ", ".
- Cells of your own play no part. A [display column](columns.md#a-column-the-server-does-not-have) needs a formatter to be in the file.
- Texts that start with `=`, `+`, `-`, `@` get a `'` in front, against formulas that run on the computer of the reader; `+49 …` too. `escapeFormulas: false` only for a file that a program reads.
- `downloadExport` takes only CSV and returns `false` without a browser.

**Hundreds of thousands of rows** are for the server: an action with `@DbAction` that writes the file and returns its address, opened in the listener with `location.assign((result.data as { url: string }).url)`. Never `processor: "custom"`: the server does not hear of that. An action of the table does not get the filter; one for [all matching rows](selection.md#all-matching-rows) does. The writer alone, on a server: `toCsv(header, rows, { bom: true })` of `@atscript/ui-table/csv`.
