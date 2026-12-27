---
description: Choose which columns a table shows at the start, their order and width, let users change them in the settings or by dragging, and fill a wide table with one column.
---

# Columns: Order, Width, Visibility

A table shows all columns of the type, in the order of its fields. You choose what it starts with, and users change it: they drag a head to another place, pull its edge, hide a column in its menu, and bring it back in the settings.

## The columns at the start {#start}

Give the table a list of paths. It is the choice and the order in one:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot
    v-slot="{ showConfigDialog }"
    url="/api/orders"
    :column-names="['id', 'due', 'status', 'total']"
  >
    <button type="button" @click="showConfigDialog('columns')">Columns</button>
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot, useTableContext } from "@atscript/react-table";

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders" defaultColumnNames={["id", "due", "status", "total"]}>
      <ColumnsButton />
      <AsTable />
    </AsTableRoot>
  );
}

function ColumnsButton() {
  const table = useTableContext();
  return (
    <button type="button" onClick={() => table.showConfigDialog("columns")}>
      Columns
    </button>
  );
}
```

:::

- A field inside an object has a path with a dot: `shipTo.city`.
- A path that the server does not know is left out, and the console names it during development. So is a field [hidden by role](./hidden-fields).
- An empty list means all columns.
- For the same order on all pages, write [`@ui.table.order`](./annotations#ui-table-—-static-column-annotations) into the type.

What the user changes is gone after a reload. To keep it, offer [saved views](./presets), or hold `columnNames` and `columnWidths` [in your page](./state#models-your-page-holds) and store them.

::: warning Columns are asked for
The table asks the server for the visible columns only. A hidden one is no secret, though: everybody who may read the table can ask for it. See [Fields Hidden by Role](./hidden-fields).
:::

## The settings

`showConfigDialog(tab)` opens our dialog. It is a part of `<AsTableRoot>`, you only need a button. Without a name it opens the columns, or the groups on a page that shows [only groups](./totals#page).

::: picture
![The dialog "Table Settings" with the tabs Columns, Filters and Sorters, a search box, and a list of five columns. Four are ticked.](/pictures/tables-settings.webp)

The tab for the columns.

1. **The tabs**, each with how many are chosen.
2. **The grip** drags a column to its place.
3. **A tick** shows the column.
4. **"Apply"** changes the table. Until then nothing happens.

:::

| Tab         | What the user does there                                                                                                                     |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `"groups"`  | on a [table with totals](./totals#settings): chooses and orders the groups and the totals, their periods and functions, and sorts the groups |
| `"columns"` | shows, hides and orders the columns                                                                                                          |
| `"filters"` | chooses which columns have an input in the [filter bar](./filtering). **Hiding an input keeps its filter**; a small number tells of it       |
| `"sorters"` | [sorts by several columns](./sorting). Those of [`forceSorters`](./forced-scope#force-sorters) are shown, but locked                         |

### Which tabs it has {#tabs}

The settings show the tabs that belong together:

| Opened with                                           | Tabs                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `"groups"`                                            | groups, filters                                                                             |
| `"columns"` or `"sorters"`                            | columns, filters, sorters                                                                   |
| `"filters"` or no name                                | columns, filters, sorters. With `queryRows` `false` on a table with totals: groups, filters |
| `showConfigDialog("columns", ["columns", "sorters"])` | those you name                                                                              |

The user drags a row by its grip, with the mouse, a pen or a finger, or moves it with its buttons. In the lists of groups and totals, a press on the grip opens "Move up" and "Move down". Near the upper or lower edge the list scrolls by itself. Escape during a drag ends only the drag.

Nothing changes in the table before "Apply". "Cancel" and Escape throw the changes away. Everything in it works with the keyboard and on a [touch screen](/styling/touch). Dragging a head is made for the mouse, so keep a button for the settings on the page.

On a page with groups only, the columns and the sorting are those of the [rows of a group](./totals#rows): a button with `showConfigDialog("columns")` opens them.

To write your own dialog, see [The settings](./own-dialogs#settings).

## Width {#width}

Without `@ui.table.width` the width follows from the column: a long `@expect.maxLength`, a long label of a value or a long head make it wider, up to 24.6 times the size of the text. There is room for a whole head, for numbers up to `1,234,567.00`, and for amounts such as `CHF 1,234,567.00`. These widths grow with the text of your table.

If a column is too narrow or too wide, say the width yourself, with any CSS length. `em` grows with the text of the table, `px` always stays the same:

```atscript
// src/order.as
export interface Order {
    @meta.label 'No.'
    @ui.table.width '6em'
    id: number

    @meta.label 'Due'
    @ui.table.width '12em'
    due: string.day
}
```

The user pulls the edge of a head, down to 48 pixels (`columnMinWidth`). A double click on the edge makes the column as wide as the longest text that is on the screen. So does "Fit width" in the menu of the column, also on a touch screen. "Reset width" there brings back yours. A width that the user has chosen is in pixels, also in a [saved view](./presets).

If the columns need more than there is, the table scrolls sideways. A text that does not fit ends with "…".

## Fill a wide table {#filling-a-wide-table}

A table that is wider than its columns has an empty rest at the right. One column can take it:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Note'
    @ui.table.fill
    @ui.table.width '16em'
    note?: string
}
```

- The width of this column is then its smallest one. All others keep theirs.
- If the user hides it, the next visible column with `@ui.table.fill` takes over, else the empty rest is back.
- Give each column a length such as `240px` or `12em`. With `auto`, `fit-content` or a bare `0` in one of them, the table squeezes its columns on a narrow screen.
- The annotation holds for the type it stands in. A field that [refers to this one](./annotations#by-reference) does not fill its own table.

## Allow less {#allow-less}

Props of `<AsTable>` and `<AsWindowTable>` take away what the user should not change:

| Vue                    | React                 | Then                                        |
| ---------------------- | --------------------- | ------------------------------------------- |
| `:reorderable="false"` | `reorderable={false}` | no head can be dragged                      |
| `:resizable="false"`   | `resizable={false}`   | no edge can be pulled                       |
| `:column-menu="{ … }"` | `columnMenu={{ … }}`  | the menu has only the entries that you name |

The entries are `sort`, `filters`, `hide` and `resetWidth`. **Name all that you want to keep:** `{ sort: true }` leaves only the sorting, and `{}` takes away the menu. `resetWidth` stands for both entries of the width, "Fit width" and "Reset width". "Fit width" is there only while columns can be resized. The settings are not limited by this. Without a button for them, nobody gets there.

A table [without a head](./customization#headless) has none of these.

## Next steps

- [Saved Views](./presets): the user keeps several sets of columns
- [Built-in Cells](./cells): what a column shows
- [Columns the Server Does Not Know](./display-columns): one more column
