---
description: Show totals per group in a table, such as the revenue by country, channel and month - which fields can be grouped and totaled, several currencies, periods, and the way from a group to its rows.
---

# Totals per Group

How much did we sell in each country, through which channel, in which month? This table answers it:

::: picture
![A table with the groups country, channel and month. Each row has the revenue, the parcels and the number of rows, and the last line is the total.](/pictures/totals-table.webp)

Sales by country, channel and month.

1. **A group.** A click on Germany opens its channels.
2. **A level further in.** The web shop opens its months.
3. **The last level.** A click on June shows its [single sales](#rows).
4. **One line for each currency.** Francs and euros are [never added up](#currencies).
5. **The total** of all rows that match the filters.

:::

You mark the fields in the type and put one component on the page. You get:

- totals over **all** rows that match the filters, added up by the server
- a line "Total" below, over all of these rows
- a bar and column menus where the user chooses other groups, periods and totals
- one line for each currency, never a sum of euros and dollars

## Mark the fields {#marks}

A sum of ids says nothing. So you say in the type which fields make groups and which are added up:

```atscript
// src/sale.as
@meta.label 'Sale'
@db.table 'sales'
export interface Sale {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Country'
    @db.column.dimension // [!code highlight]
    country?: string

    @meta.label 'Channel'
    @ui.literalLabel 'store', 'Store'
    @ui.literalLabel 'web', 'Web shop'
    @db.column.dimension
    channel: 'store' | 'web'

    @meta.label 'Sold at'
    @db.column.dimension
    soldAt: number.timestamp

    @meta.label 'Currency'
    @db.column.dimension
    currency: db.currencyCode

    @meta.label 'Revenue'
    @db.column.measure // [!code highlight]
    @db.amount.currency.ref 'currency'
    revenue: decimal

    @meta.label 'Parcels'
    @db.column.measure
    parcels: number.int
}
```

| Annotation                | Says                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@db.column.dimension`    | the table can be grouped by this field                                                                                                                                    |
| `@db.column.measure`      | this field can be totaled                                                                                                                                                 |
| `@ui.table.total 'avg'`   | the total that this field starts with: `sum`, `avg`, `min`, `max`, `count` (how many rows have a value) or `countDistinct` (how many different values). Without it, `sum` |
| `@ui.table.period 'week'` | the period that a `number.timestamp` starts with: `hour`, `day`, `week`, `month`, `quarter` or `year`. Without it, `month`                                                |

`@ui.table.total 'countDistinct'` can also stand at a dimension. On a field such as `customerId` it gives a column with the number of customers.

The first two belong to the database: see [Dimensions, Measures and Units](https://db.atscript.dev/api/dimensions). The server then refuses to group by other fields, or to total them.

**Is the type a form too?** Then let the database fill `id` and `soldAt`: hide both with `@ui.form.hidden`, and give the time a `?` and `@db.default.now`, like `createdAt` in [the type of an order](/guide/server#_3-the-type).

::: warning The first mark counts for the whole table
Without any mark, the server can group by nearly every field. With one, it groups only by the marked ones. So mark each field too that offers [its own values in a filter](./filter-pickers#distinct-values): that list is made with groups.
:::

The server needs nothing else. A [table controller](/guide/server) of Atscript DB answers these requests at the address it has already.

## The page {#page}

Give the table a `grouping`, and put `<AsAnalyticalTable>` into it:

::: vue

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import {
  AsAnalyticalTable,
  AsFilters,
  AsTableRoot,
  type TableGroupingInput,
} from "@atscript/vue-table";

const grouping: TableGroupingInput = { by: ["country", "channel", "soldAt"] };
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="grouping"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <AsAnalyticalTable label="Sales by group" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-page.tsx
import {
  AsAnalyticalTable,
  AsFilters,
  AsTableRoot,
  type TableGroupingInput,
} from "@atscript/react-table";

const GROUPING: TableGroupingInput = { by: ["country", "channel", "soldAt"] };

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

:::

- **All parts follow the same filters.** A filter, a search or [a filter of your page](./forced-scope) changes the groups, the line "Total", and the [KPI tiles](./kpis) and [charts](./charts) of the same table.
- **`queryRows` is `false` because this page shows no rows.** The table then does not ask for them. If `<AsTable>` stands on the page as well, leave it out.
- **Tiles and charts above it** need some CSS of yours, as no part has a margin of its own. [The whole page](./kpis#whole-page) has all of them together.
- `label` is the name of the table for screen readers.

### A table that scrolls {#height}

Without a height, the table is as long as its groups. In a box with a height the groups scroll, and the head and the line "Total" stay in view:

```html
<div style="height: 70vh">
  <!-- <AsAnalyticalTable> -->
</div>
```

If something else stands in the same box, make the box a flex column.

## Groups and totals at the start {#grouping}

`grouping` has three parts. What you leave out comes from the type:

| Part     | Example                                                          | Left out                                                              |
| -------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| `by`     | `["country", { field: "soldAt", period: "week" }]`               | no groups: the table shows the line "Total", and offers groups to add |
| `totals` | `[{ fn: "sum", field: "revenue" }, { fn: "count", field: "*" }]` | one total for each measure, then the number of rows                   |
| `sort`   | `{ total: { fn: "sum", field: "parcels" }, direction: "desc" }`  | the groups by their own value, ascending                              |

- **Each entry of `by` is one level**, from the outside to the inside. A timestamp can be there twice, by year and by month.
- **Each entry of `totals` is one column.** A field can have several: its sum and its average. `{ fn: "count", field: "*" }` is the number of rows.
- `sort` counts for all levels.
- Give `grouping` from the start. `{}` is enough for a table that starts without groups. Without it, the table has no totals.
- A field that this user may not see is left out: see [Fields Hidden by Role](./hidden-fields#totals).

::: vue

To hold it in your page, use `v-model:grouping`. What comes back is always complete, with all levels, periods and totals.

:::

::: react

To hold it in your page, use `grouping` with `onGroupingChange`. What comes back is always complete, with all levels, periods and totals.

:::

## What the user can change {#user}

Each group is one level, and **each total is one column**. The user changes both in the bar above the table, at the heads of the columns, or in the settings.

What the user has chosen is in the [address](./url-state) and in [saved views](./presets), if the table has them.

### The bar {#bar}

::: picture
![The bar above the table: the levels Country and Sold at by month, a plus, a button for the totals, two buttons to open and close all groups, and the settings.](/pictures/totals-bar.webp)

The bar on a wide screen, here with two levels.

1. **A level** is a chip. Its menu changes the period and moves the level up or down, its × removes it.
2. **Add a level.**
3. **"Totals"** opens the [list of the totals](#totals-list). A change there works at once.
4. **"Open all"** and **"Close all"** are there with two levels or more.
5. **The [settings](#settings).**

:::

On a phone the bar is one line with three buttons: the groups, the totals and the settings. "Open all" is in the menu of the head "Group".

`:bar="false"` in Vue, `bar={false}` in React, takes the bar away. The menus of the heads stay. For the settings, add a button of yours with `showConfigDialog("groups")`.

### The list of the totals {#totals-list}

Each row is a column of the table, in the same order:

::: picture
![The open list of the totals: Revenue Sum, Parcels Sum and Rows Count, and below it the fields that can be added.](/pictures/totals-list.webp)

The list behind "Totals".

1. **Drag** the row by its grip, or press the grip for "Move up" and "Move down".
2. **The function.** An arrow brings the next one, a press on the word shows all of them: "Sum", "Average", "Minimum", "Maximum", "Count" and "Different values". A finger can also swipe over the word.
3. **Remove** the column.
4. **Add another field.** "Revenue again" adds a second column of the same field, with another function.

:::

- A function that has a column already cannot be chosen twice, and the list says so.
- **The numbers load after the last step.** Somebody who goes from "Sum" to "Maximum" causes one request, not three.
- Without any total, "Show the usual totals" brings back those of the type: one for each measure, and the number of rows.

### The menu of a column {#head}

A click on the head of a total opens its menu:

::: picture
![The open menu of the column Revenue, over the table.](/pictures/totals-menu.webp)

The menu of "Revenue".

1. **"Largest first", "Smallest first"** sort the groups by this total, on all levels.
2. **"Sum", "Average" and the others** give the column another function.
3. **"Another column"** adds a column of the same field, and opens its menu.
4. **"Move left", "Move right"** move the column. The mouse can also drag the head.
5. **"Remove"** takes the column away.

:::

The head "Group" has "First to last", "Last to first", "Open all" and "Close all".

### The settings {#settings}

The tab "Groups and totals" of the [settings](./config-dialog#the-settings) has both lists, and "Sort groups by". Nothing changes in the table before "Apply".

### Keyboard, touch and long names {#access}

- **Order:** the mouse and a finger drag a row of a list by its grip. A press on the grip opens "Move up" and "Move down". With the keyboard, the arrow keys on the grip move the row. Chips and heads are dragged by the mouse alone; their menus do the same for a finger and the keyboard.
- **Function:** with the focus on the word, the left and right arrow keys step, and the down key opens the list.
- **A screen reader** hears each change: "Revenue Average, 2 of 5".
- **A name that is too long** ends with "…". The function beside it always stays. The whole name comes in a small bubble: under a mouse that rests, at the focus of the keyboard, and at a long tap.
- **In a high contrast theme**, as Windows has them, the system chooses the colors. Icons, the chosen entry of a menu and the place where a dragged row goes stay visible.

## From a group to its rows {#rows}

A group of the last level opens its rows, in one of three ways. `groupRows` (in Vue templates `group-rows`) says which:

| Way                              | A click on the group                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `"dialog"`, the default          | opens a dialog with all rows and all columns                                                    |
| [`"inside"`](#rows-inside)       | opens the first five rows below the group, each number under its total, and the way to all rows |
| [`{ open: "page" }`](#rows-page) | goes to a page of yours, by a real link                                                         |

The dialog shows the rows in a [scrolling table](./window-table), with the columns and the sorting of the table around it. The rows match the numbers, as the filters and the search count there too.

::: picture
![A dialog with the title Germany / Store / August 2026, 9 rows, and a table of the single sales.](/pictures/totals-rows.webp)

The sales of one month.

1. **The group**, with all levels above it, and how many rows it has.
2. **"Columns"** changes the columns of the dialog and their sorting.

:::

The columns and their sorting belong to the table around it: they are the same for all groups, stay after the dialog is closed, and are in the [address](./url-state) and in [saved views](./presets).

**A double click or `Enter` on a row** does what it does in a table of its own: it runs the [default action](./row-actions#row-level-default-action) of the row, or your listener. All you give the table around it counts for the rows, too: `main-action`, `action` and `row-actions` (in React `onMainAction`, `onAction` and `rowActions`). For a finger one tap is enough, as there is nothing to select. After an action the totals load again.

To show the rows in a dialog of your own or at another place, see [The rows of a group](./own-totals#group-rows).

### Below the group {#rows-inside}

For a look at a few rows without leaving the table:

::: vue

```vue-html
<AsAnalyticalTable group-rows="inside" />
```

:::

::: react

```tsx
import { AsAnalyticalTable } from "@atscript/react-table";

const totals = <AsAnalyticalTable groupRows="inside" />;
```

:::

::: picture
![The table with totals, sorted by country and channel. Below "Germany" and "Web shop" stand five single sales with number, time, revenue and parcels, then the button "All 69 rows".](/pictures/totals-inside.webp)

The last sales of the web shop in Germany.

1. **A click on the last level** opens its first rows.
2. **A single sale**, with each number under its total.
3. **"All 69 rows"** opens the dialog.

:::

- **What stands there:** the first four columns the table shows, but those of the groups and totals, which say it already. `{ open: "inside", fields: ["orderNo", "status"] }` takes others. On a phone they are the first three, one below the other.
- **The numbers** under a sum, an average, a minimum and a maximum are those of the row, in its own currency. Under a count the cell is empty.
- **How many:** five, or `limit`. The line below, "All 132 rows", opens the dialog; with `href` it is a link to [your page](#rows-page), such as `{ open: "inside", href: "/orders" }`. If only one more is left, it stands there too.
- **Which come first** is the sorting of the table around it, the same as in the dialog. Give it `sorters`, such as the newest first, as the order is up to the server without them.
- **The first text opens the row**, if a double click [does something](./row-actions#row-level-default-action) in this table. When the default action of the server is an address, it is a real link.
- **Open groups stay open** through a new filter, another order and a refresh. "Open all" opens the groups, not their rows; "Close all" closes both.

There is no head to sort by, no selection and no menu of actions: the dialog and the page have these.

### On a page of yours {#rows-page}

A group can lead to a page of your app instead. Its name is then a real link, which can be copied or opened in a new tab:

::: vue

```vue-html
<AsAnalyticalTable :group-rows="{ open: 'page', href: '/orders' }" />
```

:::

::: react

```tsx
import { AsAnalyticalTable } from "@atscript/react-table";

const totals = <AsAnalyticalTable groupRows={{ open: "page", href: "/orders" }} />;
```

:::

The page needs a table of the same rows that is [connected with the router](./url-state). The address says the group, the filters, the search and the sorting, so this table shows the same rows, and its filter bar has a field for each part. The user can go on from there.

- **`href`** is the path of the page. As a function, `({ row, query, state }) => string`, it gives the whole address: `query` is all of the above as a query string, `row` the group. For a table with a [`prefix`](./url-keys) or other keys write the address from `state`, see [Write a link](./url-links#building-links). Without an address (`undefined`), this group opens the dialog.
- **Fixed filters stay out of the address.** The reader can read and change every value in an address, so what the reader must not see or change belongs on the server, not in `forceFilters` of a page. Give the table on the page the same `forceFilters`; without them it shows more rows than the group has. If the filter is no secret and the page does not have it, write `forceFilters: true` beside `href`: then it is in the address. During development the console reminds you to choose.
- **Some groups open the dialog all the same**, as no address means exactly their rows: those without a date in a group by month or year, or the hour that comes twice when the clock changes. So does an address that would be longer than a server takes.
- **Both:** `{ open: "dialog", href: "/orders" }` opens the dialog, with the link "Open as a page" in its head.

The dialog has no column with the actions of a row until you say where: `{ open: "dialog", rowActionsColumn: "last" }`.

## Several currencies and units {#currencies}

Euros and dollars are never added up. When the currency stands in another field (`@db.amount.currency.ref`), each group has **one line for each currency**. The line "Total" does the same. A unit in another field (`@db.unit.ref`) works in the same way: kilograms and pieces are two lines.

- **To sort by an amount, one currency has to be left.** Until then the menu of the head says "Filter by one currency first". After a filter to one currency it sorts. It also does when the currency is a level further up.
- The number of rows has no currency. It can always be sorted by.
- **The field with the currency or unit has to be a dimension.** If it is not marked, the server cannot keep the currencies apart, and the total is not offered. During development the console names the field.
- With a fixed currency, `@db.amount.currency 'EUR'`, there is one line and no such rule.

More on both: [Amounts and Units](https://db.atscript.dev/api/quantities).

## Periods {#periods}

A `number.timestamp` is grouped by hour, day, week, month, quarter or year. A sale at 23:30 can belong to another day in another place. So the periods go by the [time zone and the first day of the week](./date-filters#time-zone) of the table, the same as its filters and its cells.

- A month without sales has no group. A [chart](./charts#periods) shows it as zero.
- Only a `number.timestamp` has periods. A `string.day` or `string.date` is grouped by day only.
- **A time without periods makes no groups:** each moment would be a group of its own. So a `string.isoDate` is not offered, nor a `number.timestamp` when the server has no periods, as with most OData services. Group by a field with the day or the month then. In a [chart](./charts#text-periods), say that it is one. During development the console names a field that your page asks for.

How the database makes them: [Group by Day, Week or Month](https://db.atscript.dev/api/calendar-buckets).

## Rows without a value {#empty}

Sales without a country make a group of their own, "empty", so that the groups together are the total. If some have an empty text `""` in place of a country, these are a group too, "(empty text)". Both open like the others.

In the totals, rows without a value are left out: an average is made of the rows that have one. A total without any value shows nothing in a group.

## Load again {#refresh}

The totals follow each change of the filters. When the data on the server have changed, `query()` loads them again, together with the rows: see [Refresh and Failures](./refresh). After an [action](./actions) the table does it by itself.

If one level does not load, the message stands below its group, with "Try again". The other groups stay.

## Limits {#limits}

- **It needs a server that can total**, with Atscript DB 0.1.257 or newer: an older one offers no totals. A table with [`rows`](./local-rows) or with your own [query function](./query-function#path-b-custom-queryfn) shows no groups and no totals. The console says why during development.
- **Not every server totals what a search finds.** While the user searches there, the page says that there are [no totals](./kpis#search).
- **A field of a related table** cannot make groups. Join both tables in a [view](https://db.atscript.dev/views/joins), and show the view.
- **Groups come 50 at a time**, with "More groups" below. `pageSize` of `<AsAnalyticalTable>` changes the number, up to 100.
- **"Open all" opens 100 groups**, then it says so. Another click goes on. The groups in each of them are a request; three are on their way at the same time. A server that takes [only so many in a second](./export#throttled) gets them a little later.
- **CSV has no totals.** The [export](./export#excel) to Excel can write the groups and the totals, up to 2,000 groups.
- The columns take the width of their numbers. The user cannot change it.
- **On MongoDB**, do not group by a text with `@db.column.collate 'nocase'`: "Berlin" and "berlin" are two groups there, but the filter of each finds the rows of both. Store the text in one form instead, with `@normalize.lowercase`.

## Next steps

- [KPI Tiles](./kpis): a few large numbers above the table, better or worse than before
- [Charts](./charts): the same totals as bars, columns, a line or a donut; a click filters the table
- [Totals in Your Own Design](./own-totals): your own cards, lists and tables with these numbers
- [Totals per Group](https://db.atscript.dev/api/aggregation) in Atscript DB: the same in your code on the server
- [Links to a View](./url-links#groups): a link that opens the table with your groups
