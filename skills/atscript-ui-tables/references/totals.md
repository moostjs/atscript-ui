# Totals per group

Revenue by country, channel and month; own cards and lists. Large numbers on top are [KPI tiles](kpis.md); pictures: [charts](charts.md). The server adds up **all** rows of the filter. Groups open level by level, the last level opens its rows.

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
- The type is a form too: `@ui.form.hidden` at `id` and `soldAt`, and `@db.default.now` with `?` at `soldAt`. The database fills them.
- **No level:** a `string.isoDate`, and a `number.timestamp` where the server has no periods (most OData services): each moment would be a group. It is left out, with a warning in the console. Take a `string.day` or a field with the month.
- A group or a chart shows a code with today's text of its dictionary, arranged as the field's `@ui.valueLabel` says; the text in the row is not used.
- **The first mark counts for the whole table**: the server then groups only by dimensions. Mark each field with `@ui.valueHelp.distinct` as well, or it has no list of values.
- **An amount or a quantity whose `.ref` field is no dimension is not offered**, with a warning in the console only.
- The server needs nothing else: a table controller of Atscript DB answers at `url`, from version 0.1.257 on; an older one offers no totals.

## 2. The page

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsAnalyticalTable, AsFilters, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{ by: ['country', 'soldAt'] }"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <AsAnalyticalTable label="Sales by group" />
  </AsTableRoot>
</template>
```

```tsx
// src/sales-page.tsx
import { AsAnalyticalTable, AsFilters, AsTableRoot } from "@atscript/react-table";

const GROUPING = { by: ["country", "soldAt"] };

export const SalesPage = () => (
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={GROUPING}
    defaultFilterFields={["soldAt", "country", "currency"]}
    queryRows={false}
  >
    <AsFilters />
    <AsAnalyticalTable label="Sales by group" />
  </AsTableRoot>
);
```

`grouping` is a model like `sorters` (`v-model:grouping`; `grouping` + `onGroupingChange`):

| Part     |                                                                                       | Left out                                              |
| -------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `by`     | `["country", { field: "soldAt", period: "month" }]`, from the outside to the inside   | no groups: the line "Total", and an offer to add some |
| `totals` | `[{ fn: "sum", field: "revenue" }, { fn: "count", field: "*" }]`; `*`: number of rows | one for each measure, then the number of rows         |
| `sort`   | `{ total: { fn: "count", field: "*" }, direction: "desc" }`, for all levels           | by the group itself, ascending                        |

| #   | Rule                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Give `grouping` from the start, at least `{}`.** Without it `<AsAnalyticalTable>`, `<AsKpis>`, `<AsChart>` and the functions below stay empty.                                                                    |
| 2   | **`queryRows` = `false` when no `<AsTable>` is there**: no request for rows, the totals load as ever. To wait, for example for a customer id: `blockQuery`, which holds back rows and totals.                       |
| 3   | **Several currencies are several lines, never one sum.** The table sorts by an amount only when one currency is left: by a filter, or as a level further up. The menu of the header says so itself. Units the same. |
| 4   | The head and the line "Total" stay in view when `<AsAnalyticalTable>` stands in a box with a height, `height: 70vh`. With something else in the same box: a flex column.                                            |
| 5   | Filters, search and `forceFilters` count. Periods go by `timeZone` and `weekStart` of the table. Rows without a value are a group of their own, "empty". A month without rows has no group.                         |
| 6   | `query()` and actions load the totals again too.                                                                                                                                                                    |
| 7   | Rights are those of the server: only rows and fields this user may read. A hidden field in `grouping` is left out and reported by `@fields-dropped` with `source: "model"`.                                         |

**What the user can change, without a line of code:**

- In the bar: groups as chips, "Totals" as a list where **one row is one column** (`Revenue ‹ Sum ›`: arrows, swipe, or a press for all functions; "Revenue again" for a second column of the same field). `:bar="false"` / `bar={false}` takes it away; then give the page a button with `showConfigDialog("groups")`.
- At the head of a total: a menu with "Largest first", "Smallest first", the functions, "Another column", "Move left", "Move right", "Remove". **Do not build your own for these.**
- In the settings, `showConfigDialog("groups")`: both lists and "Sort groups by", applied with "Apply". Its tabs are groups and filters. The columns and sorters of the rows of a group open from the button "Columns" in their dialog, or with `showConfigDialog("columns", ["columns", "sorters"])`.

The choice is in the [address](url.md) (`$group`, `$totals`, `$groupSort`) and in [saved views](presets.md) (`grouping`).

**Not possible**: tables with `rows` or a `queryFn`; fields of a related table (make a view that joins, skill `atscript-db`); more than 100 groups in one request (`pageSize`, default 50, then "More groups"); an export of the totals; own widths of the columns. "Open all" stops after 100 groups, another click goes on. On MongoDB a dimension with `@db.column.collate 'nocase'` gives wrong rows for a group: store it with `@normalize.lowercase`.

## Own cards and lists

`useTableTotals(options)` in a component inside the root; no component of ours needed. Vue: refs. React: plain values.

| Option          |                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `totals`        | default: those of the table                                                                          |
| `by`            | `"country"` or `{ field: "soldAt", period: "month" }`: one row for each group. Without it: `numbers` |
| `sort`, `limit` | with `by`; `limit` is 50, at most 100                                                                |
| `ownFilter`     | `false`: the user's filter on the field `by` does not count, so the list keeps all its rows          |

Returns `numbers` (`{ key, text, label, fn, lines, lineCount, roomLines, loading }`), `rows` (`{ key, value, text, cells }`), `totals`, `loading`, `outdated` (old numbers while new ones come), `error`, `more`, `refresh()`, `searchNote` + `clearSearch()` ([a search without totals](kpis.md)): at `"says"` write that there are none, with a button. A line is `{ key, text, entry }`: `text` is ready to show, `entry.value` the raw value (**a text for a `decimal`**), `entry.refs` its currency. `cells[i]` belongs to `totals[i]`. `lineCount`: the lines to keep room for in a card, so that nothing below moves when a filter leaves fewer currencies. `roomLines`: the texts to keep the width of; put them, joined by `\n`, into an unseen `::after` (`content: attr(data-room); display: block; height: 0; overflow: hidden; visibility: hidden; white-space: pre`).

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

**A chart is no work for this function**: `<AsChart>` or `useTableChart()`, [charts.md](charts.md). Nor is "better or worse than last year": `<AsKpis>` or `useTableKpis()`, [kpis.md](kpis.md).

## Own table of groups

`useTableGroups({ pageSize })`: `rows` is a flat list of what can be seen. By `kind`: `"group"` (`level`, `text`, `cells`, `canOpen`, `open`, `loading`, `isEmpty`, `pathText`), `"more"` and `"failed"` (a button that calls `loadMore(row)`). Also `total` (`cells`, or `null`), `totals` (heads: `text`, `direction`, `issue` + `reason` when it cannot be sorted), `toggle(row)`, `openAll()`, `closeAll()`, `sortBy(total | "group", direction?)`, `filterOf(row)`, `linkOf(row, { href })`, `refresh()`, `error`, `isEmpty`, `message` for `role="status"`.

`useTableGroups({ singleRows: { limit, fields } })`: groups of the last level have `canOpen: true`, and `rows` also has `"row"` (`facts` with `label` and `text`, `cells`, `row`, `opens`, `href`; give its click and double click to `openRow(row, event)`) and `"rows"` (`shown`, `count` for "All 132 rows").

Other groups from code: Vue `state.grouping.value = { ...state.grouping.value!, by: [{ field: "channel" }] }`, React `table.set({ grouping: { … } })`. `state.dimensions` and `state.measures` are the columns to offer.

### A bar or settings of your own

`useAsGroupingBar()` works on the table at once. `useAsGroupingConfig(model)` in Vue, `useAsGroupingConfig({ value, onChange })` in React, gives the same over a copy, for `controls.groupingConfig`. So one component with a prop `lists` (type `AsGroupingLists`) fits both places. Whole examples: https://ui.atscript.dev/tables/own-totals#own-list.

- `levels` and `totals`, two lists of one kind: `rows` (`id`, `label`, `index`, `canMoveUp`, `canMoveDown`, `dragging`, `drop`), `addable` (`{ field, label, again }`) + `add(field)`, `canAdd`, `remove(id)`, `move(id, -1 | 1)`.
- Levels: `period`, `periodText`, `periods`, `setPeriod(id, period)`.
- Totals: `text` ("Revenue Average"), `fns` (`{ value, label, taken }`), `setFn(id, fn)`, `step(id, -1 | 1)`, `addAnother(id)`, `addUsual()`.
- `sort` (`by`, `direction`, `choices`, `set(by, direction)`), `pathText`, `message` (for `role="status"`).

| Rule                                                                    |                                                                                                                                                                         |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Key by `id`, never by `key` or `field`**                              | a field can be there twice, and `key` changes with the function. The heads of `useTableGroups()` have the same `id`                                                     |
| Drag by a grip: `getGripProps(row)` on a button                         | needs `touch-action: none` on it and `data-as-row` = `row.id` on the row. Finger, mouse, and arrow up / down. In Vue give the button the focus again after an arrow key |
| Drag a whole chip or head: `getDragProps(row)`                          | mouse only. Offer `move()` in a menu or with buttons too                                                                                                                |
| After `remove(id)`                                                      | focus the row whose id it returns                                                                                                                                       |
| Many quick steps                                                        | `step()` asks the server once, after the last one; `setFn()` at once                                                                                                    |
| Mark the place of a drag with a border, not with a background or shadow | high contrast themes take those away, and show a `transparent` border                                                                                                   |

**Names that are cut off**, on the whole page: `useAsFullNames()` once in the component, `data-as-name` on the text that ends with "…", `data-as-name-box` on its row. The whole name then comes at hover, at the focus and at a long tap. Without our styles, `.as-name-bubble` needs `position: fixed; pointer-events: none`. Menus open at `click`, not at `pointerdown`.

## Change ours

| Vue                                   | React         | Gets                                                                   |
| ------------------------------------- | ------------- | ---------------------------------------------------------------------- |
| `#group`                              | `renderGroup` | `row`, `text`                                                          |
| `#total`                              | `renderTotal` | `row` (`null` in the line "Total"), `total`, `column`, `entry`, `text` |
| `#rows`: first cell at the last level | `renderRows`  | `row`, `text`, `filter`, `href` (when it leads to a page), `open()`    |

- **Where a group of the last level leads**: `:group-rows` / `groupRows` of `<AsAnalyticalTable>`. `"dialog"` (default); `"inside"`: the first 5 rows open below the group, each number under its total, then "All 132 rows" to the dialog, or with `{ open: "inside", href, limit?, fields? }` to the page (give the table `sorters`: they decide which rows come first); `{ open: "page", href: "/orders" }`: a real link to a page of the app with the group, filters, search and sorters in its address (the table there needs the router connection), and the dialog where no address says exactly these rows; `{ open: "dialog", href?, rowActionsColumn? }`: a link in the head of the dialog, a column for row actions; `null`: only the event. `href` can be a function `({ row, query, state }) => string | undefined`. **`forceFilters` of the table are not in the address** (everybody can read and change it): give the table of the page the same ones, or write `forceFilters: true` beside `href`. Own markup: `useTableGroups().linkOf(row, { href })` gives `{ href, follow(event), go() }` or `undefined`.
- **The rows of a group elsewhere**: `controls: { groupRowsDialog: null }` and `@open-rows="(row, filter) => …"` / `onOpenRows`. Then, in a component **inside** the same root, with `:key` / `key` = `row.key`: `const table = useAsGroupRowsTable(() => props.filter)` and `<AsTableRoot v-bind="table">` in Vue, `useAsGroupRowsTable(filter)` and `<AsTableRoot table={table}>` in React. Filter, search, columns and sorting are in it; the last two are shared with the table around it, in both directions. Its `rowActions`, its main action and its `action` listener count for these rows, too, and an action there loads the totals again; the same in our dialog.
- `controls.groupRowsDialog` as a component gets props, unlike the other dialogs: `row`, `filter`, `link`, `rowActionsColumn`, `open` (`update:open` / `onOpenChange`), `onCloseAutoFocus`.
- `controls.groupingConfig`: the tab in the settings. Vue `v-model`, React `value`, `onChange`; with [`useAsGroupingConfig`](#a-bar-or-settings-of-your-own).

Docs: https://ui.atscript.dev/tables/totals, https://ui.atscript.dev/tables/own-totals.
