---
description: Bar charts and columns over time above a table, for Vue and React - a click filters the page, with "Others", several currencies, months without rows, keyboard and touch, and no chart library.
---

# Charts

Revenue by month and by country, above your table or on a page of its own. A click on a bar filters the whole page.

```text
Revenue by country                    [ EUR | CHF | USD ]
DE      ████████████████████████████████      €20,880.50
FR      ███████████████████                   €12,310.00
NL      ███████                                €4,105.20
Others  █████                                  €3,020.00
```

One line on the page makes one chart. The server adds up all rows that match the filters. The charts are small and plain on purpose: HTML and CSS, no chart library. When you want another one, such as a line, [the logic works without them](./own-charts).

## The type {#marks}

Mark the fields as for a [table with totals](./totals#marks): `@db.column.dimension` for what the bars stand for, `@db.column.measure` for what they show.

```atscript
// src/sale.as
@db.table 'sales'
export interface Sale {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Country'
    @db.column.dimension
    country?: string

    @meta.label 'Sold at'
    @db.column.dimension
    soldAt: number.timestamp

    @meta.label 'Currency'
    @db.column.dimension
    currency: db.currencyCode

    @meta.label 'Revenue'
    @db.column.measure
    @db.amount.currency.ref 'currency'
    revenue: decimal
}
```

## The page {#page}

Put `<AsChart>` into a table with a [`grouping`](./totals#grouping). The empty one, `{}`, is enough:

::: vue

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsChart, AsFilters, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{}"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <div class="as-page-charts">
      <AsChart by="soldAt" total="revenue" />
      <AsChart by="country" total="revenue" />
    </div>
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-page.tsx
import { AsChart, AsFilters, AsTableRoot } from "@atscript/react-table";

export const SalesPage = () => (
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={{}}
    defaultFilterFields={["soldAt", "country", "currency"]}
    queryRows={false}
  >
    <AsFilters />
    <div className="as-page-charts">
      <AsChart by="soldAt" total="revenue" />
      <AsChart by="country" total="revenue" />
    </div>
  </AsTableRoot>
);
```

:::

This gives two charts side by side, and one below the other on a phone:

- **"Revenue by month"**: columns in the order of time, with an axis. A timestamp is grouped by its [period](./totals#periods), by month if you say nothing.
- **"Revenue by country"**: bars, the longest first, each with its amount.

| Prop    | Example                                            | Left out                                                          |
| ------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| `by`    | `"country"`, `{ field: "soldAt", period: "week" }` | needed                                                            |
| `total` | `"revenue"`, `{ fn: "avg", field: "revenue" }`     | the first total of the `grouping`                                 |
| `limit` | `5`                                                | 10 bars, then ["Others"](#others). At most 100                    |
| `type`  | `"columns"`, `"bars"`                              | columns for periods, bars for all else. It changes only the shape |
| `label` | `"Where we sell"`                                  | the title says the total and the field                            |

- A field alone as `total` takes the total from its [annotation](./totals#marks), else the sum. For the number of rows write `{ fn: "count", field: "*" }`.
- `queryRows` is `false` because this page shows no rows. Leave it out when an `<AsTable>` stands there too. `<AsNumbers>` and `<AsAnalyticalTable>` go into the same table, and follow the same filters.

### The size {#size}

A chart takes the width that it gets, and its drawing is 18em high. Set another height with the token `--as-chart-height`, on the chart or on something around it. In a box with a height the drawing fills the box:

```html
<div style="--as-chart-height: 12em">
  <!-- <AsChart> -->
</div>
```

`as-page-charts` is a class of ours for two charts next to each other. The [finished stylesheet](/styling/prebuilt-css) does not have it: write a grid of your own there.

## What a click does {#click}

**A click on a bar sets the filter of its field**, as if the user had set it in the filter bar. So everything on the page follows: the other charts, the numbers, the groups, the rows, the [address](./url-state) and the [saved views](./presets).

- **In its own chart the other bars stay**, a little paler. A click on another bar takes that one in place of the first.
- **A second click on the same bar takes the filter away.** A filter that was there before the first click comes back.
- **Several bars** are chosen in the filter bar: "DE" and "FR" there mark both bars. A click in the chart then chooses that one alone.
- **The name and the amount** of the bar under the pointer stand in the head of the chart, else those of the chosen one.

**With the keyboard**, a chart is one stop of the Tab key. The arrow keys go from bar to bar: up and down in bars, left and right in columns. Home and End go to the first and the last one. Enter or Space chooses. A screen reader reads each bar as "DE: €20,880.50", with "selected" on a chosen one.

**With a finger**, a tap on a bar chooses it. Columns can be narrow, so the user can press, slide to the right one and lift: the head names the column under the finger.

### A filter on the field of the chart {#own-filter}

A filter on the same field can choose bars, or it can limit the chart:

| The filter says                                    | The chart                                                       |
| -------------------------------------------------- | --------------------------------------------------------------- |
| one value or several: country is "DE" or "FR"      | keeps all bars, and marks these                                 |
| exactly one of its periods: "March 2026" in months | keeps all columns, and marks this one                           |
| all else: "this year", "contains", "is not"        | shows only what matches. A click then chooses from what is left |

[Filters of your page](./forced-scope) limit it in any case.

## "Others" {#others}

After the largest ten values, one bar "Others" has all that is left. The server adds it up, so it is right for an average too. It cannot be clicked: the filter bar can find a value that is in it. `limit` changes the ten. If only one value is left, it stands there with its own name.

Rows without a country have a bar of their own, "empty". A click on it finds these rows.

## Several currencies or units {#currencies}

Euros and dollars never share an axis. **A chart shows one currency at a time**, and has a small switch in its head when there are more. It starts with the one that most rows have. When a link or a view has already chosen a bar, it starts with a currency of the chosen rows.

The switch belongs to this chart. It sets no filter, and does not change the other charts. After a filter to one currency there is no switch. Units, such as kilograms and pieces, work in the same way.

The field with the currency or unit has to be a dimension, as for [every total](./totals#currencies).

## Periods {#periods}

- **Months without sales stand there as zero.** An average, a smallest or a largest value has nothing to show for them, so their place stays empty and says "no value".
- **At most 60 columns.** When the time is too long for days, the chart takes weeks, or the next period that fits. The title says so: "Revenue by week". A click then chooses a week. Of more than 60 years it shows the last 60.
- **A filter can cut a period.** With "from March 15" the first column has only the second half of March, and a click on it chooses just that half.
- Rows without a time stand last, as "empty". This column cannot be clicked.
- The periods go by the [time zone and the first day of the week](./date-filters#time-zone) of the table.

## Loading and errors {#states}

After a change of a filter the old bars stay, paler, until the new ones are there. `query()` and [actions](./actions) load the charts again too: see [Refresh and Failures](./refresh). If a chart does not load, a message with "Try again" stands in its place. The rest of the page goes on.

When no row matches, the chart says "No matching values". To say something else, replace this text:

::: vue

```vue
<AsChart by="country" total="revenue">
  <template #empty>No sales in this time.</template>
</AsChart>
```

:::

::: react

```tsx fragment
<AsChart by="country" total="revenue" renderEmpty={() => "No sales in this time."} />
```

:::

**A user who may not see the field or the total gets no chart at all**, not even the title. Nor does anybody when a name in `by` or `total` is wrong, or when you leave out `total` and the table has none. When a chart is missing, listen to [`fieldsDropped`](./hidden-fields#totals): its report names the field.

## Change a part {#parts}

::: vue

| Slot             | Replaces                                                             | Gets                                              |
| ---------------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| `#head`          | the title, the amount under the pointer and the switch of currencies | `title`, `id`, `shown`, `refs`, `ref`, `setRef()` |
| `#empty`         | the text when nothing matches                                        | nothing                                           |
| the default slot | the bars or columns: see [Another drawing](./own-charts#drawing)     | `chart`, `type`, `labelledby`, `shown`, `show()`  |

:::

::: react

| Prop          | Replaces                                                             | Gets                                              |
| ------------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| `renderHead`  | the title, the amount under the pointer and the switch of currencies | `title`, `id`, `shown`, `refs`, `ref`, `setRef()` |
| `renderEmpty` | the text when nothing matches                                        | nothing                                           |
| `children`    | the bars or columns: see [Another drawing](./own-charts#drawing)     | `chart`, `type`, `labelledby`, `shown`, `show()`  |

:::

A title of yours in the head needs the `id`: it names the chart for screen readers. Colors come from the [theme](/styling/theme).

## Limits {#limits}

- **Bars and columns only, one total in each chart.** For a line, stacked bars or two years side by side, draw [your own chart](./own-charts) with our logic.
- **At most 100 bars and 60 columns.** For more values use a [table with totals](./totals), which loads more groups on demand.
- **It needs a server that can total**, as the table with totals does: see [Limits](./totals#limits) there.
- A chart cannot be saved as a picture. The browser can print it, in its colors.

## Next steps

- [Your Own Chart](./own-charts): another drawing, or any chart library, with our data and filters
- [Totals per Group](./totals): the same numbers as a table that opens
- [Totals in Your Own Design](./own-totals): cards and tables of your own
