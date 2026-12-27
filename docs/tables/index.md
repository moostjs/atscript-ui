---
description: Tables made from an annotated type and an address, for Vue and React, in our look or as cards and lists of your own design - filters, sorting, paging, selection, actions, and which page to read for which task.
---

# Tables

`<AsTable>` shows the rows of an address on your server as a table that users can filter, sort, search and rearrange. You write no list of columns: the type of the record says which columns there are, and the server says what this user may do.

**The table is logic first; the look is yours.** Columns, queries, filters, sorting, pages, selection, actions, saved views and totals live in a public state, with composables and hooks around it. `<AsTable>` is one look on top of them. Keep it, [replace one cell](./custom-cells), or [write all the markup yourself](./own-ui): the logic stays the same.

::: picture
![A table of orders with a filter bar above it. Status is filtered to Open, the largest total stands first, and two rows are selected.](/pictures/tables-index.webp)

The open orders, the largest first, with two of them selected.

:::

```text
 /api/orders/meta ──▶ <AsTableRoot>  ──▶ <AsTable>, <AsFilters>, parts of your own
 /api/orders/pages ─▶ holds the state     show it and change it
```

::: vue

```vue
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders">
      <AsFilters />
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

- **`<AsTableRoot>`** loads the columns and the rows, and holds what the user has chosen: filters, sorting, page, selection. It shows no table itself.
- **What stands inside it** shows this state: `<AsTable>` page by page, `<AsWindowTable>` for thousands of rows in one scrollbar, `<AsAnalyticalTable>` for totals per group, the filter bar, a search box of yours.

The server is one controller of [Atscript DB](https://db.atscript.dev/http/setup), as in [A Server for Tables and Forms](/guide/server). Another one works too: [Rows from Your Own Server](./query-function).

## Start

- [Your First Table](./hello-world): a page with filters, settings and pages
- [The State of a Table](./state): what it holds, and how your code reads and changes it
- [Table Annotations](./annotations): all annotations that a table reads

## Rows

- [Pages](./pagination) or [one long scrollbar](./window-table)
- [Sorting](./sorting) and [Search](./search)
- [Refresh and Failures](./refresh): load again, refresh on a timer, say what went wrong
- [Filters the User Cannot Remove](./forced-scope): the orders of one customer
- [Rows You Already Have](./local-rows): a table without a server

## Filters

- [Filters](./filtering): the bar, the dialog, and what a user can type
- [Date Filters](./date-filters): "last 7 days", in the time zone of the user
- [Pick Filter Values from a List](./filter-pickers) and [Labels for Values](./value-labels)
- [Filter Controls of Your Own](./own-filters)
- [Conditions No Field Can Hold](./custom-conditions): "large and paid, or small and open"

## Columns and cells

- [Columns](./config-dialog): order, width, and which are shown
- [Built-in Cells](./cells) and [Cells of Your Own](./custom-cells)
- [Good or Bad](./customization#status): an overdue order in red, with an icon
- [Fields a Cell Needs](./extra-fields)
- [Columns the Server Does Not Know](./display-columns)

## Totals

- [Totals per Group](./totals): the revenue by country, channel and month, down to the single rows
- [KPI Tiles](./kpis): large numbers, better or worse than last year, or than a target
- [Filters, tiles, charts and table together](./kpis#whole-page): a whole page to copy
- [Charts](./charts): bars, columns, lines with a trend, donuts; a click filters the page
- [Totals in Your Own Design](./own-totals): the same numbers in your cards, lists and tables
- [Your Own Chart](./own-charts): any chart library, with our data and filters

## Actions and selection

- [Actions](./actions): buttons that run on the server
- [Who May Do What](./action-availability), [Actions That Are Links](./action-links), [Actions of One Screen](./row-actions), [Your Own Action Button](./run-actions)
- [Selection](./selection) and [Select All Matching Rows](./select-all-matching)
- [Export](./export): an Excel or a CSV file of all pages

## Links and saved views

- [The Table in the Address](./url-state), [Links to a View](./url-links), [Other Keys in the Address](./url-keys)
- [Saved Views](./presets), [How They Behave](./preset-rules), [On the Server](./server-presets), [Without a Server](./browser-presets)
- [Settings of the User](./app-prefs): language, time zone, density
- [Fields Hidden by Role](./hidden-fields)

## Your design

- [Replace Parts of a Table](./customization) and [Dialogs of Your Own](./own-dialogs)
- [Your Own Table UI](./own-ui): cards, a list, a `<table>` with your markup
- [Your Design, Our Logic](/guide/your-design): a table on a wide screen, cards on a phone

## The app around it

- [Edit Forms and Concurrent Changes](./edit-form-occ)
- [Routes and Menu from Your Models](./model-routes)
