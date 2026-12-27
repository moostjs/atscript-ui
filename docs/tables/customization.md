---
description: Replace parts of a table with your own - single cells and headers, what stands in place of the rows, the look of a row, dialogs and menus.
---

# Replace Parts of a Table

`<AsTable>` looks and works as it is. This page shows what you can replace, from one cell to a dialog. The rest keeps
working around it: selection, keyboard, sorting, actions.

| You want to change                                 | Take                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| colors, spacing, icons                             | the [theme](/styling/theme). Try it out in the [Theme Builder](https://vunor.atscript.dev/theme-builder) |
| one column of one table                            | [a cell or a header for it](#slots), on this page                                                        |
| a column in all tables, or all dates               | [Cells of Your Own](/tables/custom-cells)                                                                |
| the text for "no rows", errors, loading            | [around the rows](#around-the-rows), on this page                                                        |
| what is good or bad: an overdue order, a low stock | [the status of cells and rows](#status), on this page                                                    |
| a window with the key facts of a customer          | [Quick View of a Record](/tables/quick-view)                                                             |
| the class of a row, or which rows can be selected  | [functions for a row](#row-hooks), on this page                                                          |
| a dialog, the column menu, the row actions         | [the `controls` map](#controls-map-controls), on this page                                               |
| the parts of a table with totals                   | [Totals in Your Own Design](/tables/own-totals#parts)                                                    |
| everything: cards, a list, a `<table>` of yours    | [Your Own Table UI](/tables/own-ui)                                                                      |

## A cell and a header of one column {#slots}

::: vue

The slot `#cell-<path>` is what goes **into** the `<td>`, and `#header-<path>` what goes into the `<th>`. The table makes
the element around it:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTable>
      <template #cell-id="{ value, row }">
        <RouterLink :to="`/orders/${value}`">{{ value }} ({{ row.status }})</RouterLink>
      </template>
      <template #header-due="{ column }">
        <abbr title="The day the money should be here">{{ column.label }}</abbr>
      </template>
    </AsTable>
  </AsTableRoot>
</template>
```

`#cell-…` gets `value`, `row` and `column`, `#header-…` gets `column`. Do not put a `<td>` or `<th>` into a slot: the
browser then has a cell in a cell.

:::

::: react

`cells` has what goes **into** the `<td>` of a column, by its path, and `headers` what goes into the `<th>`. The table
makes the element around it:

```tsx
// src/OrdersPage.tsx
import { AsTable, AsTableRoot, defineCells, type AsHeaders } from "@atscript/react-table";
import { Link } from "react-router";
import type { Order } from "./order.as";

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

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders">
    <AsTable cells={cells} headers={headers} />
  </AsTableRoot>
);
```

`defineCells` gives `value` and `row` their types. Make both objects outside of your component, or in `useMemo`: new
functions at every render make all cells render again. In development the console names a key that is no column.

:::

- For a class or an alignment of the `<td>` itself, use
  [`@ui.table.classes`](/tables/annotations), or a [cell component](/tables/custom-cells), which makes its own `<td>`.
- An own header still has the width and can be dragged. Its label, the sort arrow and the menu are yours to show.
- `row` has the fields of the visible columns only. For others, see [Fields a Cell Needs](/tables/extra-fields).
- The path `__actions` is the column of the row actions. Its header is empty until you give it one.

## Around the rows {#around-the-rows}

::: vue

More slots of `<AsTable>` and `<AsWindowTable>`:

| Slot                | Gets                                               | Shown                                                          |
| ------------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| `#empty`            | `searchTerm`, `hasActiveFilters`, `onClearFilters` | when nothing matches                                           |
| `#error`            | `error`, `retry`                                   | when the request failed                                        |
| `#query-loading`    | –                                                  | over the table while it loads                                  |
| `#last-row`         | –                                                  | below the `<table>`, in the box that scrolls. `<AsTable>` only |
| `#selection-banner` | see the [API](/api/vue-table#astable)              | [select all matching rows](/tables/select-all-matching)        |
| `#cell-__select`    | see [Selection](/tables/selection)                 | in place of the checkbox of a row                              |
| `#header-__select`  | see [Selection](/tables/selection)                 | in place of the checkbox in the header                         |

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTable>
      <template #empty="{ hasActiveFilters, onClearFilters }">
        <p>No orders here.</p>
        <button v-if="hasActiveFilters" type="button" @click="onClearFilters">Show all</button>
      </template>
      <template #error="{ error, retry }">
        <div role="alert">
          <p>The orders did not load: {{ error.message }}</p>
          <button v-if="retry" type="button" @click="retry">Try again</button>
        </div>
      </template>
    </AsTable>
  </AsTableRoot>
</template>
```

:::

::: react

More props of `<AsTable>` and `<AsWindowTable>`:

| Prop                    | Gets                                                                        | Shown                                                          |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `renderEmpty`           | `searchTerm`, `hasActiveFilters`, `clearFilters`                            | when nothing matches                                           |
| `renderError`           | `error`, `retry`                                                            | when the request failed                                        |
| `loadingIndicator`      | an element, no function                                                     | over the table while it loads                                  |
| `lastRow`               | an element, no function                                                     | below the `<table>`, in the box that scrolls. `<AsTable>` only |
| `renderSelectionBanner` | [`UseAsSelectionBannerReturn`](/api/react-table-state#useasselectionbanner) | [select all matching rows](/tables/select-all-matching)        |
| `renderSelectCell`      | see [Selection](/tables/selection)                                          | in place of the checkbox of a row                              |
| `renderSelectHeader`    | see [Selection](/tables/selection)                                          | in place of the checkbox in the header                         |

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export const Orders = () => (
  <AsTableRoot url="/api/orders">
    <AsTable
      renderEmpty={({ hasActiveFilters, clearFilters }) => (
        <>
          <p>No orders here.</p>
          {hasActiveFilters && <button onClick={clearFilters}>Show all</button>}
        </>
      )}
      renderError={({ error, retry }) => (
        <div role="alert">
          <p>The orders did not load: {error.message}</p>
          {retry && <button onClick={retry}>Try again</button>}
        </div>
      )}
    />
  </AsTableRoot>
);
```

:::

`retry` is missing when the table could not read its columns: then only a new table helps, for example after the user has
loaded the page again.

## The status of cells and rows {#status}

An overdue order, a product that runs low: say which values are good or bad on this page, and the table shows it with a color and an icon. There are five: `good`, `warning`, `error`, `info` and `neutral`.

```atscript
// src/order.as
export interface Order {
    @meta.id
    id: number

    status: 'open' | 'paid' | 'overdue'

    // How many of the product are left.
    stock: number
}
```

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, type CellStatusMap, type UiStatus } from "@atscript/vue-table";
import type { Order } from "./order.as";

const STATUSES: Record<string, UiStatus> = { paid: "good", overdue: "error" };

const cellStatus: CellStatusMap<Order> = {
  status: (row) => STATUSES[row.status],
  stock: (row) => (row.stock < 10 ? { status: "warning", text: "Running low" } : undefined),
};
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTable
      :cell-status="cellStatus"
      :row-status="(row) => (row.status === 'overdue' ? 'error' : undefined)"
    />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/OrdersPage.tsx
import { AsTable, AsTableRoot, type CellStatusMap, type UiStatus } from "@atscript/react-table";
import type { Order } from "./order.as";

const STATUSES: Record<string, UiStatus> = { paid: "good", overdue: "error" };

const cellStatus: CellStatusMap<Order> = {
  status: (row) => STATUSES[row.status],
  stock: (row) => (row.stock < 10 ? { status: "warning", text: "Running low" } : undefined),
};

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders">
    <AsTable<Order>
      cellStatus={cellStatus}
      rowStatus={(row) => (row.status === "overdue" ? "error" : undefined)}
    />
  </AsTableRoot>
);
```

:::

::: picture
![A table of orders. Paid ones have a green badge with an icon. Overdue ones have a red date with an icon, a red line at the left side and a pale red background.](/pictures/tables-status.webp)

A page that has a status for "paid" and for a date in the past: the badge and the date by `cellStatus`, the mark of the row by `rowStatus`.

:::

- **`cellStatus`** has a function for each column that needs one, by its path. A choice (`'open' | 'paid'`) and a boolean become a badge with the icon and the label, a number or any other text gets the color and the icon beside it. A list keeps its chips.
- **`CellStatusMap<Order>`** knows the columns of the model, `"address.city"` too: a misspelt one is an error in your editor. For [columns of your own](/tables/display-columns), name their keys: `CellStatusMap<Order, "margin">`.
- **`null`** in place of a function switches a column off: `{ ...cellStatus, stock: null }`.
- **`rowStatus`** puts a mark at the side of the row, for each status in another style of line. A screen reader does not say it, so show the column that it comes from, too.
- **`text`** says why: it is the tooltip, and what a screen reader says. Without it, the icon of a number says "Warning" or "Error".
- **No answer** leaves the cell or the row as it is, and so does a function that [throws](#a-row-function-that-throws).

The functions are called for the rows on the page only, and again when a row has changed. A column without a function costs nothing. They get the fields of the visible columns and the key; `alwaysSelected` [adds others](/tables/extra-fields#alwaysselected).

They work in `<AsTable>` and `<AsWindowTable>`. The export has the texts without the status.

### In a cell of your own {#status-own-cells}

A cell of yours, by a [slot or function](#slots) or a [component](/tables/custom-cells), looks the way you write it. It can ask for the same answer, and show it in our badge:

::: vue

```vue
<!-- src/StockCell.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { AsStatusBadge, useCellText, useTableContext } from "@atscript/vue-table";

const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { state } = useTableContext();
const { cellText } = useCellText();
const info = computed(() => state.cellStatus(props.row, props.column));
</script>

<template>
  <td>
    <AsStatusBadge v-if="info" v-bind="info">{{ cellText(row, column) }} left</AsStatusBadge>
    <template v-else>{{ cellText(row, column) }}</template>
  </td>
</template>
```

:::

::: react

```tsx
// src/stock-cell.tsx
import {
  AsStatusBadge,
  useCellStatus,
  useCellText,
  type AsCellComponentProps,
} from "@atscript/react-table";

export function StockCell({ row, column, cellProps }: AsCellComponentProps) {
  const info = useCellStatus(row, column);
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>{info ? <AsStatusBadge {...info}>{text} left</AsStatusBadge> : text}</td>
  );
}
```

:::

`<AsStatusBadge status="error">Overdue</AsStatusBadge>` also works anywhere else on a page, without a table.

## Functions for a row {#row-hooks}

Three props of `<AsTable>` and `<AsWindowTable>` are called for each row, with the row and `{ index, selected }`:

| Prop            | Returns                                                             |
| --------------- | ------------------------------------------------------------------- |
| `rowClass`      | classes for the `<tr>`                                              |
| `rowAttrs`      | attributes for the `<tr>`                                           |
| `rowSelectable` | `true`, `false`, or a text that says why the row cannot be selected |

For a row that is good or bad, take [`rowStatus`](#status): it has a look already.

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTable
      select="multi"
      :row-class="(row) => ({ 'is-shipped': row.status === 'shipped' })"
      :row-attrs="(row) => ({ 'data-status': row.status })"
      :row-selectable="(row) => (row.status === 'shipped' ? 'Shipped already' : true)"
    />
  </AsTableRoot>
</template>
```

`rowClass` may return all that `:class` takes: a text, a list, an object.

:::

::: react

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export const Orders = () => (
  <AsTableRoot url="/api/orders">
    <AsTable
      select="multi"
      rowClass={(row) => (row.status === "shipped" ? "is-shipped" : undefined)}
      rowAttrs={(row) => ({ "data-status": row.status })}
      rowSelectable={(row) => (row.status === "shipped" ? "Shipped already" : true)}
    />
  </AsTableRoot>
);
```

They may be new functions at every render: only rows with another answer render again.

:::

`rowAttrs` adds attributes, but cannot change those of the table: its own `id`, `role`, `aria-*`, `data-*`, `class` and
`style` win. More on `rowSelectable` is in [Selection](/tables/selection#per-row-selectability).

### A function that throws {#a-row-function-that-throws}

All rows are shown, and only the row in question goes without the answer:

| Function                                                   | The row, or its cell                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `rowClass`, `rowAttrs`                                     | has no extra class or attributes                                                     |
| `cellStatus`, `rowStatus`                                  | has no status                                                                        |
| `rowSelectable`                                            | cannot be selected                                                                   |
| `rowValueFn`                                               | stands for itself, as without the function                                           |
| `sortValue` of a [display column](/tables/display-columns) | is sorted like one without a value                                                   |
| `enabled` of an [own action](/tables/row-actions)          | does not have the action                                                             |
| `href` of an own action, also an empty address             | has the action without a link: it runs `onInvoke`. Without `onInvoke` it is left out |
| `status`, `target` of a [KPI tile](/tables/kpis)           | is a tile, which stays grey, or shows its change                                     |
| [`@ui.table.fn.*`](/tables/annotations)                    | has no such class, style or attribute. The fixed ones of the type stay               |

::: vue

The error goes to `app.config.errorHandler`, or to the console without one, once for each message.

:::

::: react

The error goes to `reportError`, so `window.onerror` and your error tracker hear of it, once for each message. No error
boundary does.

:::

## Dialogs, menus and controls {#controls-map-controls}

`controls` of `<AsTableRoot>` replaces a whole component. Name **only what you replace**:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, type TAsTableControls } from "@atscript/vue-table";
import ConfirmDialog from "./ConfirmDialog.vue";

const controls: TAsTableControls = { confirmDialog: ConfirmDialog };
</script>

<template>
  <AsTableRoot url="/api/orders" :controls="controls">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, type AsTableControls } from "@atscript/react-table";
import { ConfirmDialog } from "./ConfirmDialog";

const controls: AsTableControls = { confirmDialog: ConfirmDialog };

export const Orders = () => (
  <AsTableRoot url="/api/orders" controls={controls}>
    <AsTable rowActionsColumn="last" />
  </AsTableRoot>
);
```

:::

| Key                | Replaces                                                                               |
| ------------------ | -------------------------------------------------------------------------------------- |
| `confirmDialog`    | the question before an action                                                          |
| `actionFormDialog` | the form of an [action that needs input](/tables/actions)                              |
| `filterDialog`     | the dialog with the filter of one column                                               |
| `configDialog`     | the [settings](/tables/config-dialog): columns, filters, sorting                       |
| `presetDialog`     | the dialog that manages [saved views](/tables/presets)                                 |
| `rowActions`       | the cell with the actions of a row                                                     |
| `headerCell`       | the label of a column with its arrow and its menu                                      |
| `columnMenu`       | the menu of a column                                                                   |
| `filterField`      | one field of the [filter bar](/tables/filtering)                                       |
| `filterInput`      | the value of one condition in the filter dialog                                        |
| `filterValueHelp`  | the list of values in the filter dialog                                                |
| `residualFilter`   | the chip of a [condition no field can hold](/tables/custom-conditions)                 |
| `fieldsSelector`   | the lists of columns and filters in the settings                                       |
| `sortersConfig`    | the list of the sorting in the settings                                                |
| `groupingConfig`   | the groups and totals in the settings: [what it gets](/tables/own-totals#settings-tab) |
| `groupRowsDialog`  | the dialog with the [rows of a group](/tables/own-totals#group-rows)                   |
| `exportDialog`     | the [dialog of the export button](/tables/export-dialog)                               |
| `quickView`        | the window of a [quick view](/tables/quick-view#own-window)                            |
| `chart`            | the drawing of every [chart](/tables/own-charts#drawing)                               |

How to write them is in [Dialogs of Your Own](/tables/own-dialogs). `null` for a dialog leaves it out.
Without the first two, an action that asks or has a form does not run: after a second without a dialog it counts as
cancelled, and the console says so in development. Set `null` only if a dialog of yours elsewhere in the table does the work.

The bigger dialogs are loaded when they are opened for the first time. One that you give in `controls` is in the file that
imports it, so it is there at once. This works with ours too: the form of an action is `AsActionFormDialog`, from
`@atscript/vue-table/as-action-form-dialog` or `@atscript/react-table/as-action-form-dialog`. After you have replaced a
part, you can [leave out its styles](/guide/bundle-optimization).

## No header {#headless}

`headless` shows the rows without a header, for a small list in a card. The columns keep their widths:

::: vue

```vue fragment
<AsTable headless />
```

:::

::: react

```tsx fragment
<AsTable headless />
```

:::

The user then has no sorting, no filter menu and no way to change the columns. Hiding the header with CSS instead leaves
it there for screen readers and the keyboard.

## Next steps

- [Cells of Your Own](/tables/custom-cells)
- [Dialogs of Your Own](/tables/own-dialogs)
- [Your Own Table UI](/tables/own-ui)
