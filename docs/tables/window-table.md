---
description: Show thousands of rows in one scrollbar - the height of the table, how rows are loaded while the user scrolls, keyboard and touch, and what is different from a table with pages.
---

# Scroll Thousands of Rows

`<AsWindowTable>` has no pages. The scrollbar goes over all rows, and the table loads those that come into view. It draws only the rows that fit, so 100,000 orders are as fast as 100.

::: vue

```vue
<!-- src/AllOrders.vue -->
<script setup lang="ts">
import { AsFilters, AsTableRoot, AsWindowTable } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders" :filter-fields="['status']">
    <AsFilters />
    <div class="all-orders">
      <AsWindowTable />
    </div>
  </AsTableRoot>
</template>

<style scoped>
.all-orders {
  height: 70vh;
}
</style>
```

:::

::: react

```tsx
// src/all-orders.tsx
import { AsFilters, AsTableRoot, AsWindowTable } from "@atscript/react-table";

export function AllOrders() {
  return (
    <AsTableRoot url="/api/orders" defaultFilterFields={["status"]}>
      <AsFilters />
      <div style={{ height: "70vh" }}>
        <AsWindowTable />
      </div>
    </AsTableRoot>
  );
}
```

:::

## The height

The table fills the box around it. **This box needs a height**, as above. It can also come from the layout of the page, for example `flex: 1; min-height: 0` in a flex column. Without a height, the table shows few rows or none. Or say the height in rows:

| Option      | The table is                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rows`      | exactly so many rows high, also when it is empty. It needs no box with a height, and wins over the next two                                                                     |
| `minRows`   | at least so many, also without such a box. For a dialog that should not become smaller with fewer rows                                                                          |
| `maxRows`   | as high as its rows, but at most so many. Until the first rows are there it has the full height. The box needs no height. If it has a lower one, the table is as low as the box |
| `rowHeight` | the least height of a row, in pixels. Default `32`. A row is higher when its text needs it, but all alike: a cell cannot grow alone                                             |

A box rarely fits a whole number of rows. The last one is then cut off, and the arrow keys bring it into view.

## How the rows are loaded

- The rows come in **blocks** of 100. `blockSize` of `<AsTableRoot>` changes it; `limit` is for pages and means nothing here.
- Scrolling loads the next block early. A jump with the scrollbar waits until the user has rested for 300 ms, so that not every place on the way is loaded. `dragReleaseDebounceMs` changes that.
- A row that is not there yet shows a grey placeholder.
- What is loaded stays, until a filter, a search or a sorting changes. Then the table starts at the top.

Each block is a request of its own, and between two of them somebody may add a row. Then one row can show twice, or not at all, until the next [refresh](./refresh).

## Keyboard and touch {#touch}

| Key                  | Moves to                                                      |
| -------------------- | ------------------------------------------------------------- |
| Arrow up, arrow down | the row above or below                                        |
| Page Up, Page Down   | one screen further                                            |
| Home, End            | the first and the last row of all, also when it is not loaded |
| Space                | selects the row, with `select="multi"`                        |
| Enter                | runs the main action of the row, or selects it                |

On a touch screen, a drag up or down moves the rows, and a drag sideways scrolls a table that is wider than the screen. Whichever comes first counts until the finger is lifted. The scrollbar can be dragged with a finger too.

## What is different from `<AsTable>` {#aswindowtable-—-virtualised}

- **Selecting all rows:** the box in the head is there only when all rows are loaded. For more rows there is [Select All Matching Rows](./select-all-matching).
- **A [column of your own](./display-columns)** cannot be sorted, as the table never has all rows. With [local rows](./local-rows) it can.
- **Cells are used again** for other rows while the user scrolls. A cell of yours that keeps something, such as an opened menu, has to forget it when its row changes: see [Cells of Your Own](./custom-cells).
- `state.results` has only the loaded rows around the view, and not all.

Everything else is the same: filters, sorting, columns, [selection](./selection), [row actions](./actions), and the [slots and functions](./customization) for cells and rows.

## Next steps

- [Pages](./pagination#choosing-a-mode): which of the two to take
- [Refresh and Failures](./refresh#silent-live-refresh): read the rows again, and keep the place
- [Built-in Cells](./cells): simple cells scroll faster
