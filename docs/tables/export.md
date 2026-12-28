---
description: Download all rows of a table's filter as an Excel or a CSV file - with a dialog for the user, real numbers and dates, names or IDs, totals, groups and the filters.
---

# Export

A button inside `<AsTableRoot>` opens a dialog that is ready to go. A second press on "Export", or Enter, downloads **all** rows that match the filter and the search, with the visible columns:

::: vue

```vue
<script setup lang="ts">
import { AsExportButton, AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsExportButton format="xlsx" filename="orders" totals filters />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsExportButton, AsTable, AsTableRoot } from "@atscript/react-table";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders">
    <AsExportButton format="xlsx" filename="orders" totals filters />
    <AsTable />
  </AsTableRoot>
);
```

:::

- The props are what [the dialog](./export-dialog) starts with. The user can change the kind of file, how names are written, the totals and single columns. `format="xlsx"` is a real [Excel file](#excel). Without `format` it is [CSV](#csv).
- **[`totals`](#totals) needs a field to add up**, marked with `@db.column.measure` in the type. Without one there is no line "Total", the dialog does not offer it, and during development the console says why.
- For one fixed file set [`direct`](#direct): the button then exports at once.
- The filter, the search, the sorting and `forceFilters` of that moment count, [selected rows](./selection) do not.
- Rows and columns that a user may not see are not in the file, as the server does not send them.

### Where the button stands {#toolbar}

Anywhere inside `<AsTableRoot>`. It is as wide as its text, and it says "3,000 of 12,345 rows" while it runs, so give it a line that can wrap, such as one with the filters:

::: vue

```vue
<script setup lang="ts">
import { AsExportButton, AsFilters, AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders" :filter-fields="['status', 'due']">
    <div class="toolbar">
      <AsFilters />
      <AsExportButton class="export" format="xlsx" filename="orders" />
    </div>
    <AsTable />
  </AsTableRoot>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.export {
  margin-inline-start: auto; /* at the end of the line */
}
</style>
```

:::

::: react

```tsx
import { AsExportButton, AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" defaultFilterFields={["status", "due"]}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
      <AsFilters />
      <AsExportButton
        style={{ marginInlineStart: "auto" }} // at the end of the line
        format="xlsx"
        filename="orders"
      />
    </div>
    <AsTable />
  </AsTableRoot>
);
```

:::

`class`, `id` and `data-…` go to the element around the button. A message, such as why there is no file, stands beside it.

## Without the dialog {#direct}

With `direct` the button exports at once what its props say, and has "Cancel" beside it while it runs:

::: vue

```vue fragment
<AsExportButton direct format="xlsx" filename="orders" />
```

:::

::: react

```tsx fragment
<AsExportButton direct format="xlsx" filename="orders" />
```

:::

## A button of your own {#own-button}

`useTableExport()` exports without a button and a dialog. It takes [all options](#options) as well:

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
        format: "xlsx",
        filename: "orders",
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

Put it inside `<AsTableRoot>`. Outside of it, give the function the table: in Vue `useTableExport(context)` with the result of `useTableContext()`, in React `useTableExport(table)` with the handle of [`useTable`](./state#from-outside).

## Options {#options}

All are optional. They are props of `<AsExportButton>` too, except the last two:

| Option                     | Default     | What it does                                                                                                                              |
| -------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `format`                   | `"csv"`     | `"xlsx"` for an [Excel file](#excel), `"rows"` for [lists of values](#format-rows)                                                        |
| `filename`                 | `"export"`  | the ending is added                                                                                                                       |
| `columns`                  | `"visible"` | the visible columns in their order, or [a list of paths](#columns)                                                                        |
| `values`                   | `"cell"`    | names as text, as ID, or both: [what stands in a column](#values)                                                                         |
| `totals`, `filters`        | `false`     | with Excel: [the totals](#totals) and [a sheet with the filters](#filters)                                                                |
| `content`                  | `"rows"`    | with Excel: also [the groups](#groups)                                                                                                    |
| `maxGroups`                | `2000`      | stops after so many groups                                                                                                                |
| `csv`                      |             | [settings for CSV](#csv)                                                                                                                  |
| `formatters`, `formatCell` |             | [other values](#formatters) for one column, or for all                                                                                    |
| `maxRows`                  |             | stops after so many rows. An Excel file then says so in its last line. A CSV file does not: compare `rowCount` of the result with `total` |
| `pageSize`                 | `1000`      | rows in one request                                                                                                                       |
| `concurrency`              | `3`         | requests at the same time: [how many](#requests)                                                                                          |
| `signal`                   |             | cancels at once, with all requests on their way. `exportRows` then fails with an error whose `name` is `"AbortError"`                     |
| `onProgress`               |             | is called with `(done, total)` after each page. `progress` has the same. `total` is missing until the first answer                        |

- One export runs at a time. A second call fails until the first one has ended, so hide or disable your button while `exporting` is `true`.
- If one request fails, the whole export fails, and there is no half file.
- It is not a snapshot. If orders are added or deleted while it runs, one may be missing or be there twice. The key of the table is added to the sorting, so that equal rows do not change places by themselves.
- **A server may give fewer rows at once than asked for.** The export then asks for the others in smaller pages, as long as the answers have a `count`. Without one, a short page is the last one: set `pageSize` to the limit of your server.
- Your own [query function](./query-function#path-b-custom-queryfn) is called for several pages at the same time.

### How many requests {#requests}

The rows come in pages of `pageSize`. The first page goes alone, as it brings the number of rows, then `concurrency` of them are on their way at the same time.

With [groups](#groups), each group that has groups in it is a request: a table with three levels can need 40. They go in bundles: `concurrency` of them together, and the next ones when these are answered. A client that makes one request of calls made together, such as a `$batch` of OData, sends each bundle as one. `content: "both"` loads rows and groups side by side, `concurrency` of each.

Without a connection the button is [off](./offline). An export that loses it on the way ends, says so, and saves nothing.

### A server with a limit {#throttled}

Some servers allow only so many requests in a second and answer the others with the status 429. The export then waits and asks again: after 1, 2 and 4 seconds, or after the time that the server names, 10 seconds at most. While it waits, it asks for no other page or group. A wait of more than two seconds is said in place of the progress, on the button and in the dialog: "The server is busy, waiting…" (`UI_SERVER_BUSY`). A cancel works at once. If the server still refuses after the third time, the export fails with its error.

- The time comes from [`params.retryAfter`](https://db.atscript.dev/http/errors) in an entry of the error, in seconds. With it, a 502, 503 or 504 is asked again too. A `queryFn` or a client of your own can throw such an error: `{ status: 429, errors: [{ path: "", message: "Busy", params: { retryAfter: 5 } }] }`.
- The names that codes have in their dictionary wait too. If the server still refuses, the export goes on [without them](#missing-texts).
- [Groups](./totals), [key figures](./kpis) and [charts](./charts) wait in the same way. After two seconds the page says so once: in the line below the bar with "Open all" when groups wait, else above the tiles or the first chart that waits. For your own markup it is `busyNote` of [`useTableKpis()`](/api/vue-table-state#usetablekpis), `useTableChart()` and `useTableTotals()`, and `note` of `useTableGroups()`.
- Nothing that writes is ever sent twice.
- To meet the limit less often, set `concurrency` to 1, or `maxGroups` to fewer groups.

## The columns {#columns}

`columns: ["id", "due", "total"]` writes these, in this order, whether they are visible or not. Take paths of the table's own columns. Any other field, such as one with `@ui.table.exclude`, comes out **empty**, unless [`alwaysSelected`](./extra-fields#alwaysselected) asks for it. In development the console names such paths.

[Columns that the server does not know](./display-columns) are left out, until a [formatter](#formatters) says what to write.

## Names, IDs, stored values {#values}

`values` says what a file has of a value, for all columns or by path:

|                           | a customer         | a status | an amount in cents | a moment, in CSV   |
| ------------------------- | ------------------ | -------- | ------------------ | ------------------ |
| `"cell"`, as in the table | `Ada Lovelace (7)` | `Paid`   | `19.99`            | `2026-10-05 12:30` |
| `"label"`, the text alone | `Ada Lovelace`     | `Paid`   | `19.99`            | `2026-10-05 12:30` |
| `"raw"`, as it is stored  | `7`                | `paid`   | `1999`             | `1791203400000`    |

```ts fragment
const file = await exportRows({
  format: "xlsx",
  values: { customerId: ["raw", "label"], status: "raw" },
});
```

Two of them make two columns, here "Customer ID" and "Customer". A path that is not named is a `"cell"`. In an Excel file dates stay dates and numbers stay numbers with all three. A [formatter](#formatters) is not asked for a column that is named as `"raw"`.

### When a name cannot be read {#missing-texts}

A dictionary may not answer, or the user may not read it. The file is saved all the same, with the codes alone in that column, and the user is told: the dialog stays open and names the columns. With `direct` the message stands beside the button. `missingTexts` of the result has the paths of these columns, for a [button of your own](#own-button).

## What is written {#cell-values}

| Value                                               | In Excel                                                                        | In CSV                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| a fixed value, a boolean                            | the [label](./value-labels), "Yes" or "No"                                      | the same                                                              |
| a [reference](./filter-pickers#dictionary-bindings) | the text as in the cell: "Ada Lovelace (7)"                                     | the same                                                              |
| a number                                            | a number, shown with its digits and [unit](./cells#numbers)                     | `1250.5`, without the unit                                            |
| an amount                                           | a number, shown as `EUR 1,250.50`                                               | `1250.5`                                                              |
| an amount [in cents](./cells#numbers)               | the same in the main unit                                                       | `19.99` for `1999`. A formatter gets `1999`                           |
| a day, `string.day`                                 | a date, in the style of the reader's Excel                                      | `2026-10-05`                                                          |
| a moment, `number.timestamp`                        | a date with its time, in the [time zone](./date-filters#time-zone) of the table | `2026-10-05 12:30`, in the same time zone: [dates in CSV](#csv-dates) |
| a list                                              | the texts with ", " between them                                                | the same                                                              |
| an object                                           | JSON                                                                            | the same                                                              |
| nothing                                             | an empty cell                                                                   | an empty field                                                        |

**Beside each amount whose currency is in another field stands a column with that currency**, unless it is exported anyway. So nobody adds euros to dollars unseen. A unit in another field has the same.

[Cells of your own](./custom-cells) have no part in this.

### Other values {#formatters}

A formatter gets the value, the column and the row. What it returns is written, and `undefined` means "as usual":

```ts fragment
const file = await exportRows({
  format: "xlsx",
  formatters: {
    profit: (value, column, row) => Number(row.total) - Number(row.cost),
    weight: (value) => ({ value: Number(value) / 1000, format: { unit: "kg", digits: 1 } }),
    // The server has seconds here.
    paidAt: (value) => new Date(Number(value) * 1000),
  },
});
```

`{ value, format }` is a number or a date with [its format in Excel](/api/ui-table#createxlsx), and a `Date` is a day with its time. A CSV file has the value alone, and a `Date` as any other moment: `2026-10-05 12:30`. For another form return a text, such as `date.toISOString()`. `formatCell` is asked for every column that has no formatter of its own.

## Excel {#excel}

The header stays in place and has the filter buttons of Excel. Numbers and dates are real ones, so that Excel can sort and add them. A number with more than 15 digits is a text, as Excel would change the last ones.

The browser writes the file. The code for it, about 8 KB compressed, is loaded with the first export to Excel. If that fails, `exportRows` rejects with an [`ExportError`](/api/vue-table-state#usetableexport) whose `code` is `"writerNotLoaded"`, and the next call loads it again. Safari does so only after the page was loaded anew.

### Totals {#totals}

With `totals: true` the line "Total" stands below the rows, one for each currency. If there are several, a weight or a number of pieces has a line of its own, as it is not of one currency. The line has the columns that are marked with [`@db.column.measure`](./totals#marks), each with its usual total: a line "Average" follows if one of them has `@ui.table.total 'avg'`.

The numbers come from the database, over **all** rows of the filter. They are no formulas: an average cannot be added up. An empty row stands before them, so that sorting in Excel leaves them in their place. The table needs no `grouping` for this, only a server that can total.

### Groups {#groups}

On a table with [totals per group](./totals), `content: "groups"` writes the groups and their totals in place of the rows, and `content: "both"` two sheets. Every level of the `grouping` is loaded, also what the user has not opened. Excel can fold them.

More than 2,000 groups are not loaded. The file then says so, and those of the first level come first. `maxGroups` changes the number. Many groups are [many requests](#requests).

The file has the groups as the user has set them. If the user has taken all levels away, `"both"` writes the rows alone.

### While the user searches {#search}

Some servers, such as most OData services, can search rows, but not [total what a search finds](./kpis#search). While there is a search text, the export has the rows alone then, and says below them "There are no totals while you search." With `content: "groups"` there is nothing to write: `exportRows` rejects with an `ExportError` whose `code` is `"noTotals"`. The dialog says the same sentence and exports the rows.

### Filters {#filters}

With `filters: true` the last sheet says what the user had set: the filters in words, the search, when it was exported, and how many rows there are. What your page sets itself with [`forceFilters`](./forced-scope) is not written.

### Limits {#limits}

- An Excel file takes 1,048,476 rows, 100 fewer than a sheet of Excel holds: the totals and a note stand below them. With more, `exportRows` rejects after the first request with an `ExportError` whose `code` is `"tooManyRows"`, unless `maxRows` is set.
- A cell holds 32,767 characters. A longer text is cut and ends with "…"; `cutTexts` of the result says how many were.
- Dates before March 1900 are texts.
- It writes no formulas, colors or pictures, and it does not read Excel files.

## CSV {#csv}

| Setting          | Default | What it does                                                                                 |
| ---------------- | ------- | -------------------------------------------------------------------------------------------- |
| `bom`            | `false` | `true` writes a mark at the start of the file. Without it, Excel shows "Müller" as "MÃ¼ller" |
| `delimiter`      | `","`   | Excel expects `";"` in countries that write `1,5`                                            |
| `escapeFormulas` | `true`  | [formulas](#formula-escaping) become texts                                                   |

```ts fragment
const file = await exportRows({ filename: "orders", csv: { bom: true } });
```

### Dates {#csv-dates}

**A CSV file has a moment as `2026-10-05 12:30` in the [time zone](./date-filters#time-zone) of the table, and only `values: "raw"` writes its milliseconds.** In the dialog, "ID" is about names, so dates stay readable there.

Spreadsheets read this as a date, and as a text it still sorts by time. Seconds are there if they are not zero: `2026-10-05 12:30:07`. A day is `2026-10-05`. For a program that needs the exact number, name the column:

```ts fragment
const file = await exportRows({ values: { createdAt: "raw" } });
```

### Formulas {#formula-escaping}

A spreadsheet runs a cell of a CSV file that starts with `=`, `+`, `-` or `@`. If a customer writes `=HYPERLINK(…)` into a note, it would run on the computer of whoever opens the file. So the export puts a `'` before every text that starts with one of these, or with a tab or a line break. Negative numbers stay numbers.

The `'` is a part of the file: a phone number comes as `'+49 555 1234`. An Excel file needs none: a text is always a text there.

::: danger Switch it off only for programs
Set `escapeFormulas: false` if a program reads the file, never if people open it in a spreadsheet.
:::

## Another format {#format-rows}

With `format: "rows"` you get `columns` with the labels, `columnPaths`, and `rows`, one list of values for each row, for a file of another kind. TypeScript knows from the `format` in the call that `rows` is there:

```ts fragment
const { columns, rows } = await exportRows({ format: "rows" });
const lines = [columns, ...rows].map((cells) => cells.join("\t"));
```

`downloadExport` takes CSV and Excel exports. Without a browser, as on a server, it does nothing and returns `false`.

## Next steps

- [The Export Dialog](./export-dialog): what the user can change, and how to keep the choice
- [Export on the Server](./export-server): for hundreds of thousands of rows, or a file that arrives later
- [Filters](./filtering): what decides which rows are in the file
- [Labels for Values](./value-labels)
