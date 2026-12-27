---
description: The dialog of the export button - what the user can change, the preview of the file, progress, how the last choice is kept, and a dialog of your own.
---

# Export Dialog

[`<AsExportButton>`](./export) opens a dialog with the settings of the export. It starts with the props of the button and is ready to go: a second press on "Export", or Enter, writes the file.

The user sees how many rows there are and which filters are set, and can change:

| Setting  | Choices                                                                                                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File     | Excel, CSV                                                                                                                                                                                                              |
| Contents | Rows, [Groups](./export#groups), Both. Only in a table with a `grouping`                                                                                                                                                |
| Names    | How a [reference](./filter-pickers#dictionary-bindings) such as a customer is written: as in the table, Name, ID, or Name and ID in two columns. Only if a column has one. [Dates](./export#csv-dates) stay as they are |
| Also     | [Totals](./export#totals) below, a [sheet with the filters](./export#filters). Totals only if the server has some                                                                                                       |
| Columns  | Switches single columns off, and sets how each name is written. A status is written as its text or as its code. To add or move a column, the user changes the [table](./config-dialog)                                  |

Below that stand the first rows of the file, as they will be written. They come from the rows and groups that the table has loaded, so the dialog asks the server for nothing.

- **While it runs**, the dialog can be hidden. The button then shows how far it is, and opens it again.
- **While the user searches**, a server may have [no totals](./export#search). Contents and totals can then not be chosen, and the dialog says why. They come back with the end of the search.
- **The export goes on** if the user goes to another page of your app meanwhile, and the file comes when it is ready. If it fails by then, React calls `onError`, and in Vue the error goes to `app.config.errorHandler`. It ends when the browser tab is closed or loaded anew.
- **An amount [in cents](./cells#numbers)** is always written in the main unit. The file name gets the date, and a CSV file the [mark](./export#csv) with which Excel reads "Müller" right.
- **The code of the dialog** is loaded with the first press on the button.
- With more than 20,000 rows it says that this takes longer, and with more than [an Excel file takes](./export#limits) it says so before the export.

## The last choice {#choice}

The dialog remembers what the user has chosen until the browser tab is closed. It says so, with a button back to your settings. Columns that were switched off are there again the next time, as a missing column is easily overlooked.

**Two buttons share one choice** if they are for the same type of rows and have the same `format`, `content`, `totals`, `filters`, `values` and `filename`, also on two pages of your app. Another `filename` is enough to give a button a choice of its own. So keep the name the same from day to day: the dialog adds the date by itself.

To keep the choice longer, take it with `v-model:choice` in Vue, or with `choice` and `onChoiceChange` in React. It is plain data that you can save as JSON, and `undefined` when the user goes back to your settings:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { AsExportButton, type ExportSettings } from "@atscript/vue-table";

const choice = ref<ExportSettings>();
</script>

<template>
  <AsExportButton v-model:choice="choice" format="xlsx" filename="orders" />
</template>
```

:::

::: react

```tsx
import { useState } from "react";
import { AsExportButton, type ExportSettings } from "@atscript/react-table";

export function OrdersExport() {
  const [choice, setChoice] = useState<ExportSettings>();
  return (
    <AsExportButton choice={choice} onChoiceChange={setChoice} format="xlsx" filename="orders" />
  );
}
```

:::

## A dialog of your own {#own-dialog}

`useAsExportDialog()` has all of it without our look: the settings, the columns, the preview and `run()`. See [Vue](/api/vue-table-state#useasexportdialog) and [React](/api/react-table-state#useasexportdialog). Put your component into [`controls`](./customization#controls-map-controls) as `exportDialog`, and `<AsExportButton>` opens it. It gets `exporter` and the choice ([Vue](/api/vue-table#tastablecontrols), [React](/api/react-table#astablecontrols)), and `exporter.open` says whether to show it. `exportDialog: null` is the same as [`direct`](./export#direct) for all buttons of the table.

## Next steps

- [Export](./export): what stands in the file, and all options
- [Names, IDs, stored values](./export#values): the same choice in your code
