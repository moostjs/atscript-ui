# Totals per group

Revenue by country, channel and month; numbers on top; own cards and lists; [charts](charts.md). The server adds up **all** rows of the filter. Groups open level by level, the last level opens its rows.

## 1. Mark the fields

```atscript
// src/sale.as
@db.table 'sales'
export interface Sale {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Country'
    @db.column.dimension // makes groups
    country?: string

    @meta.label 'Sold at'
    @db.column.dimension
    @ui.table.period 'week' // first period of a number.timestamp, default 'month'
    soldAt: number.timestamp

    @meta.label 'Currency'
    @db.column.dimension // needed: revenue refers to it
    currency: db.currencyCode

    @meta.label 'Revenue'
    @db.column.measure // gets totals
    @db.amount.currency.ref 'currency'
    revenue: decimal

    @meta.label 'Parcels'
    @db.column.measure
    @ui.table.total 'avg' // first total, default 'sum'
    parcels: number.int
}
```

- Totals: `sum` `avg` (numbers only) `min` `max` `count` `countDistinct` (the last one also at a dimension). Periods: `hour` `day` `week` `month` `quarter` `year`.
- **The first mark counts for the whole table**: the server then groups only by dimensions. Mark each field with `@ui.valueHelp.distinct` as well, or it has no list of values.
- **An amount or a quantity whose `.ref` field is no dimension is not offered**, with a warning in the console only.
- The server needs nothing else: a table controller of Atscript DB answers at `url`.

## 2. The page

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsAnalyticalTable, AsFilters, AsNumbers, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{ by: ['country', 'soldAt'] }"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <AsNumbers />
    <AsAnalyticalTable label="Sales by group" />
  </AsTableRoot>
</template>
```

```tsx
// src/sales-page.tsx
import { AsAnalyticalTable, AsFilters, AsNumbers, AsTableRoot } from "@atscript/react-table";

const GROUPING = { by: ["country", "soldAt"] };

export const SalesPage = () => (
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={GROUPING}
    defaultFilterFields={["soldAt", "country", "currency"]}
    queryRows={false}
  >
    <AsFilters />
    <AsNumbers />
    <AsAnalyticalTable label="Sales by group" />
  </AsTableRoot>
);
```

`grouping` is a model like `sorters` (`v-model:grouping`; `grouping` + `onGroupingChange`):

| Part     |                                                                                       | Left out                                      |
| -------- | ------------------------------------------------------------------------------------- | --------------------------------------------- |
| `by`     | `["country", { field: "soldAt", period: "month" }]`, from the outside to the inside   | no groups, only the line "Total"              |
| `totals` | `[{ fn: "sum", field: "revenue" }, { fn: "count", field: "*" }]`; `*`: number of rows | one for each measure, then the number of rows |
| `sort`   | `{ total: { fn: "count", field: "*" }, direction: "desc" }`, for all levels           | by the group itself, ascending                |

| #   | Rule                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Give `grouping` from the start, at least `{}`.** Without it `<AsAnalyticalTable>`, `<AsNumbers>` and the functions below stay empty.                                                                  |
| 2   | **`queryRows` = `false` when no `<AsTable>` is there**: no request for rows, the totals load as ever. To wait, for example for a customer id: `blockQuery`, which holds back rows and totals.           |
| 3   | **Several currencies are several lines, never one sum.** The table sorts by an amount only when one currency is left: by a filter, or as a level further up. The header says so itself. Units the same. |
| 4   | The head and the line "Total" stay in view when `<AsAnalyticalTable>` stands in a box with a height, `height: 70vh`. With something else in the same box: a flex column.                                |
| 5   | Filters, search and `forceFilters` count. Periods go by `timeZone` and `weekStart` of the table. Rows without a value are a group of their own, "empty". A month without rows has no group.             |
| 6   | `query()` and actions load the totals again too.                                                                                                                                                        |
| 7   | Rights are those of the server: only rows and fields this user may read. A hidden field in `grouping` is left out and reported by `@fields-dropped` with `source: "model"`.                             |

The user changes groups, periods and totals in the bar (`:bar="false"` takes it away) and in the settings, `showConfigDialog("groups")`. The choice is in the [address](url.md) (`$group`, `$totals`, `$groupSort`) and in [saved views](presets.md) (`grouping`).

**Not possible**: tables with `rows` or a `queryFn`; fields of a related table (make a view that joins, skill `atscript-db`); more than 100 groups in one request (`pageSize`, default 50, then "More groups"); an export of the totals; own widths of the columns. "Open all" stops after 100 groups, another click goes on. On MongoDB a dimension with `@db.column.collate 'nocase'` gives wrong rows for a group: store it with `@normalize.lowercase`.

## Own cards and lists

`useTableTotals(options)` in a component inside the root; no component of ours needed. Vue: refs. React: plain values.

| Option          |                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `totals`        | default: those of the table                                                                          |
| `by`            | `"country"` or `{ field: "soldAt", period: "month" }`: one row for each group. Without it: `numbers` |
| `sort`, `limit` | with `by`; `limit` is 50, at most 100                                                                |
| `ownFilter`     | `false`: the user's filter on the field `by` does not count, so the list keeps all its rows          |

Returns `numbers` (`{ key, text, label, fn, lines, lineCount, roomLines, loading }`), `rows` (`{ key, value, text, cells }`), `totals`, `loading`, `outdated` (old numbers while new ones come), `error`, `more`, `refresh()`. A line is `{ key, text, entry }`: `text` is ready to show, `entry.value` the raw value (**a text for a `decimal`**), `entry.refs` its currency. `cells[i]` belongs to `totals[i]`. `lineCount`: the lines to keep room for in a card, so that nothing below moves when a filter leaves fewer currencies. `roomLines`: the texts to keep the width of; put them, joined by `\n`, into an unseen `::after` (`content: attr(data-room); display: block; height: 0; overflow: hidden; visibility: hidden; white-space: pre`).

```vue
<!-- src/TopCountries.vue -->
<script setup lang="ts">
import { useTableTotals, type GroupingTotal } from "@atscript/vue-table";

const parcels: GroupingTotal = { fn: "sum", field: "parcels" };
const { rows } = useTableTotals({
  by: "country",
  totals: [parcels],
  sort: { total: parcels, direction: "desc" },
  limit: 5,
});
</script>

<template>
  <p v-for="row in rows" :key="row.key">{{ row.text }}: {{ row.cells[0]?.lines[0]?.text }}</p>
</template>
```

**A chart is no work for this function**: `<AsChart>` or `useTableChart()`, [charts.md](charts.md).

## Own table of groups

`useTableGroups({ pageSize })`: `rows` is a flat list of what can be seen. By `kind`: `"group"` (`level`, `text`, `cells`, `canOpen`, `open`, `loading`, `isEmpty`, `pathText`), `"more"` and `"failed"` (a button that calls `loadMore(row)`). Also `total` (`cells`, or `null`), `totals` (heads: `text`, `direction`, `issue` + `reason` when it cannot be sorted), `toggle(row)`, `openAll()`, `closeAll()`, `sortBy(total | "group")`, `filterOf(row)`, `refresh()`, `error`, `isEmpty`, `message` for `role="status"`.

Other groups from code: Vue `state.grouping.value = { ...state.grouping.value!, by: [{ field: "channel" }] }`, React `table.set({ grouping: { … } })`. `state.dimensions` and `state.measures` are the columns to offer.

A bar of your own: `useAsGroupingBar()`, in both. It gives two lists of one kind, `levels` and `totals`: `rows` (`id` as the key, `label`, `index`, `canMoveUp`, `canMoveDown`, `dragging`, `drop`), `addable` + `add(field)`, `remove(id)`, `move(id, -1 | 1)`, `getDragProps(row)` for the mouse on a chip or a head, `getGripProps(row)` for a grip (finger and arrow keys; `touch-action: none`, `data-as-row` on the row). Levels: `period`, `periodText`, `periods`, `setPeriod(id, period)`. Totals: one row is one column, so a field can be there several times; `fns`, `setFn(id, fn)`, `step(id, -1 | 1)`, `addAnother(id)`. Also `sort` and `message` (for `role="status"`). The same over a copy, for the tab in the settings: `useAsGroupingConfig(model)` in Vue, `useAsGroupingConfig({ value, onChange })` in React.

## Change ours

| Vue                                        | React                    | Gets                                                                   |
| ------------------------------------------ | ------------------------ | ---------------------------------------------------------------------- |
| `#group`                                   | `renderGroup`            | `row`, `text`                                                          |
| `#total`                                   | `renderTotal`            | `row` (`null` in the line "Total"), `total`, `column`, `entry`, `text` |
| `#rows`: first cell at the last level      | `renderRows`             | `row`, `text`, `filter`, `open()`                                      |
| default slot of `<AsNumbers>`, in a `<dl>` | `children` as a function | `label`, `fn`, `lines`, `loading`                                      |

- **The rows of a group elsewhere**: `controls: { groupRowsDialog: null }` and `@open-rows="(row, filter) => …"` / `onOpenRows`. Then, in a component **inside** the same root, with `:key` / `key` = `row.key`: `const table = useAsGroupRowsTable(() => props.filter)` and `<AsTableRoot v-bind="table">` in Vue, `useAsGroupRowsTable(filter)` and `<AsTableRoot table={table}>` in React. Filter, search, columns and sorting are in it.
- `controls.groupRowsDialog` as a component gets props, unlike the other dialogs: `row`, `filter`, `open` (`update:open` / `onOpenChange`), `onCloseAutoFocus`.
- `controls.groupingConfig`: the tab in the settings. Vue `v-model`, React `value`, `onChange`.

Docs: https://ui.atscript.dev/tables/totals, https://ui.atscript.dev/tables/own-totals.
