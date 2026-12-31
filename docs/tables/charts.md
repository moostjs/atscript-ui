---
description: Bars, columns, lines with a trend, donuts and pies above a table, for Vue and React - a click filters the page, with "Others", several currencies, months without rows, keyboard and touch, and no chart library.
---

# Charts

Revenue by month and by country, above your table or on a page of its own. A click on a bar filters the whole page.

::: picture
![Two charts side by side. Revenue by month: columns from January to August 2026. Revenue by country: bars from Germany, the largest, to Switzerland, each with its amount. Both have a switch for EUR and CHF.](/pictures/charts.webp)

The revenue of this year, by month and by country.

:::

One line on the page makes one chart. The server adds up all rows that match the filters. The charts are small and plain on purpose, and need no chart library. When you want another one, such as stacked bars, [the logic works without them](./own-charts).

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
import "./sales-page.css";
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{}"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <div class="sales-charts">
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
import "./sales-page.css";

export const SalesPage = () => (
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={{}}
    defaultFilterFields={["soldAt", "country", "currency"]}
    queryRows={false}
  >
    <AsFilters />
    <div className="sales-charts">
      <AsChart by="soldAt" total="revenue" />
      <AsChart by="country" total="revenue" />
    </div>
  </AsTableRoot>
);
```

:::

A chart has no margin of its own. So the two stand in a grid of yours:

```css
/* src/sales-page.css */
.sales-charts {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
}
```

With [UnoCSS](/guide/installation#unocss) you can write the class `as-page-charts` in place of `sales-charts`, and need no CSS. The [finished stylesheet](/styling/prebuilt-css) does not have it.

This gives two charts side by side, and one below the other on a phone:

- **"Revenue by month"**: columns in the order of time, with an axis. A timestamp is grouped by its [period](./totals#periods), by month if you say nothing.
- **"Revenue by country"**: bars, the longest first, each with its amount.

| Prop                        | Example                                            | Left out                                                                |
| --------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------- |
| `by`                        | `"country"`, `{ field: "soldAt", period: "week" }` | needed without [`byChoices`](#choices)                                  |
| `total`                     | `"revenue"`, `{ fn: "avg", field: "revenue" }`     | the first total of the `grouping`                                       |
| `sort`                      | `"group"`                                          | the largest first: [the order](#order)                                  |
| `limit`                     | `5`                                                | 10 bars or 5 slices, then ["Others"](#others). At most 100, or 8 slices |
| `type`                      | `"line"`, `"donut"`                                | columns for periods, bars for all else: [Which type](#types)            |
| `trend`                     | `true`                                             | no [trend line](#trend)                                                 |
| `label`                     | `"Where we sell"`                                  | the title says the total and the field                                  |
| `byChoices`, `totalChoices` | `["soldAt", "country"]`                            | the user [chooses](#choices) nothing                                    |
| `name`                      | `"main"`                                           | the choice is [not kept](#name)                                         |

- A month that is a text, such as `2026-11`, takes a `period` too: [Months that are a text](#text-periods).
- A field alone as `total` takes the total from its [annotation](./totals#marks), else the sum. For the number of rows write `{ fn: "count", field: "*" }`.
- Each chart is a [card](#card), and has room for [controls of yours](#tools) in its head.
- `queryRows` is `false` because this page shows no rows. Leave it out when an `<AsTable>` stands there too.
- [KPI tiles](./kpis) and [`<AsAnalyticalTable>`](./totals) go into the same table, and follow the same filters: see [the whole page](./kpis#whole-page).

## Which type {#types}

`type` says how the numbers are drawn. The field decides which points there are.

| `type`             | Take it                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `"bars"`           | to compare values: which country sells most. It has room for many of them, and for long names. The default for values                          |
| `"columns"`        | for periods that count one by one: the revenue of each month. The default for periods                                                          |
| `"line"`           | for the way over many periods: up, down, or the same every summer                                                                              |
| `"donut"`, `"pie"` | for the parts of a whole, when there are few: a half comes from Germany. **Better not more than 6 slices**: with more, bars are easier to read |

::: picture
![The same revenue four times: by country as bars, by month as columns, by month as a line with a dashed trend, and by country as a donut with its legend.](/pictures/charts-types.webp)

Bars, columns, a line with its [trend](#trend), and a [donut](#donut).

:::

::: vue

```vue
<template>
  <AsChart by="soldAt" total="revenue" type="line" trend />
  <AsChart by="country" total="revenue" type="donut" />
</template>
```

:::

::: react

```tsx fragment
<AsChart by="soldAt" total="revenue" type="line" trend />
<AsChart by="country" total="revenue" type="donut" />
```

:::

**Where a type would say something untrue, the chart takes another one.** During development the console says why:

| You ask for                                                                                    | You get | Because                                          |
| ---------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------ |
| a line by a field without periods                                                              | bars    | nothing is between two countries                 |
| a donut or a pie by a time                                                                     | columns | months have an order, which a ring does not show |
| a donut or a pie of an average, a smallest or a largest value, or a number of different values | bars    | they do not add up to a whole                    |

`trend` with bars or without periods draws no trend, and the console says so too.

Two things depend on the numbers of the moment, so there the console says nothing. A donut or a pie with an amount below zero, or with nothing but zeros, is drawn as bars. And a line over more than 60 years, some without sales, is drawn as columns.

### The trend {#trend}

`trend` lays a dashed straight line over columns or a line, the one that is nearest to all of them, and writes in the head what it says: "Trend: +€1,234.00 per month".

- **The present period does not count.** This month is not over, and with only a part of its sales would pull the trend down. The line goes on over it all the same.
- **It needs three other periods with a value.** With fewer there is no trend.
- **The amount is written like the total**, with the digits of its currency or column. Without those it has two decimals at most: "+12.33". A trend that is flat has no sign: "Trend: €0.00 per month".
- It is the trend of what the chart shows. Another filter gives another trend, a click in this chart does not.
- **It looks back and is no forecast.** Few or very different months give a line too.
- A first month that a [filter cuts](#periods) counts with what is left of it. For a fair trend, let the filter begin with a whole month.

### Donut and pie {#donut}

- **The legend beside the ring has a row for each slice**, with its name, percent and amount. A slice too thin to hit has its row there. On a narrow place, such as a phone, the legend stands below.
- **The hole of a donut shows the whole**, or the slice under the pointer, else the chosen one. A pie shows the slice in the head, as the other charts do.
- **The percent are of the whole, with "Others" in it.** Each is rounded by itself, so together they can be 99% or 101%. The amounts beside them are exact. A very small part is "<1%".
- After five values comes "Others". `limit` can make it eight.

### Colors {#colors}

The slices are steps of the main color of your [theme](/styling/theme), the largest with the most contrast, and "Others" is grey. To take your own, set `--as-chart-color-1` to `--as-chart-color-8` on the chart or on something around it, as three numbers:

```css
.sales-charts {
  --as-chart-color-1: 30 64 175;
  --as-chart-color-2: 13 148 136;
  --as-chart-color-3: 217 119 6;
}
```

- **A color belongs to a place, not to a value.** The largest slice has the first one. After a filter this can be another country.
- Set those for a [dark page](/styling/theme#dark-mode) too, with `.dark .sales-charts`.
- Many people do not tell red from green. Take colors that differ in lightness as well.

## The order {#order}

Periods stand in the order of time, and all other values with the largest first. For two cases the chart needs a word from you.

### Months that are a text {#text-periods}

Many servers do not group a time by month, as most OData services do not. They have a field with the month instead: `2026-11`. **Say that it is a month**, and the chart looks and works like one by a timestamp:

::: vue

```vue
<AsChart :by="{ field: 'orderMonth', period: 'month' }" total="revenue" :limit="12" />
```

:::

::: react

```tsx fragment
<AsChart by={{ field: "orderMonth", period: "month" }} total="revenue" limit={12} />
```

:::

::: picture
![Two charts "Revenue by month". The left one has bars with names such as 2026-04, the largest first, and then "Others". The right one says "only the last 12" beside its title, and has columns from September 2025 to August 2026 with an empty place for February.](/pictures/charts-months.webp)

The same months twice.

1. **Without a `period`** they are values like countries: the largest comes first, and after ten comes "Others".
2. **With it** they stand in the order of time. February had no sales and keeps its place. There are older months, and the title says so.

:::

The names are those of the language, such as "November 2026". A line or a [trend](#trend) works too. A click filters by the text of the field.

| `period`    | The field holds                                            |
| ----------- | ---------------------------------------------------------- |
| `"day"`     | `2026-11-30`, `20261130`, or a `string.day`, `string.date` |
| `"month"`   | `2026-11`, `202611`                                        |
| `"quarter"` | `2026-Q4`, `2026Q4`, `20264`                               |
| `"year"`    | `2026`                                                     |

- **Whole numbers work like texts.** Weeks and hours do not.
- **The chart cannot know it by itself.** `202611` can be November 2026, or week 11 of 2026.
- **`limit` is how many months at most, counted from the last one.** Without it there are 60.
- A value that is no month, such as `open`, stands behind the months as it is. If no value is one, the chart shows them as values, and during development the console says so.

### Values in their own order {#sort}

Stars, price classes or fiscal periods have an order of their own. `sort="group"` keeps it:

::: vue

```vue
<AsChart by="stars" total="reviews" sort="group" />
```

:::

::: react

```tsx fragment
<AsChart by="stars" total="reviews" sort="group" />
```

:::

- **The order is that of the values in the database**, from the first to the last. For a code with a name, such as `N` for "New", it is that of the code.
- **With more values than `limit`, the last ones stay**, and the title says "only the last 10". There is no "Others".
- The bar "empty" stands last.
- A donut and a pie always begin with the largest value.

## Let the user choose {#choices}

"Revenue by month" answers one question. **Name the fields, and the user asks the next one in the same chart:** the title becomes a button with a small menu.

::: picture
![The chart "Revenue by month" with the open menu of its title. Under By stand "Sold at Month", which is chosen, Country and Channel, under Shows stand Revenue, which is chosen, and Parcels.](/pictures/charts-choices.webp)

1. **The title** says what the chart shows now, and opens the menu.
2. **By** has the fields of `byChoices`, a timestamp with its period.
3. **Shows** has the totals of `totalChoices`.

:::

::: vue

```vue
<!-- src/MainChart.vue -->
<script setup lang="ts">
import { AsChart, type ChartByChoice } from "@atscript/vue-table";

const byChoices: ChartByChoice[] = [
  { field: "soldAt", period: "month" },
  "country",
  { by: "channel", type: "donut" },
];
const totalChoices = ["revenue", "parcels"];
</script>

<template>
  <AsChart name="main" :by-choices="byChoices" :total-choices="totalChoices" />
</template>
```

:::

::: react

```tsx
// src/main-chart.tsx
import { AsChart, type ChartByChoice } from "@atscript/react-table";

const BY: ChartByChoice[] = [
  { field: "soldAt", period: "month" },
  "country",
  { by: "channel", type: "donut" },
];
const TOTALS = ["revenue", "parcels"];

export const MainChart = () => <AsChart name="main" byChoices={BY} totalChoices={TOTALS} />;
```

:::

- **The chart starts with the first of each list**, or with `by` and `total` when you name them too. You can give one of the two lists alone.
- **You decide what is in the menu.** Take the fields that answer a question about your business, five at most. Two periods of one timestamp are two entries: `{ field: "soldAt", period: "quarter" }`.
- **`type`, `sort`, `limit` and `trend` of the chart count for each field they fit.** So `type="line"` draws the months as a line, and the countries as bars. A choice can have its own, as the donut above.
- **A total can have a name of yours**, in the menu and in the title: `{ total: "amount", label: "Revenue" }` says "Revenue by month". Without a `label` it is called after its field, and the number of rows "Rows". The [address and saved views](#name) keep the total itself, so another name breaks no link.
- **The filters stay.** A user who clicks November and then chooses "Country" sees the countries of November. Back at the months, November is still marked, and a second click on it brings the filter of before back.
- A field that [this user may not see](./hidden-fields) is not in the menu. With only one left, the title is plain text again.
- A chart with `byChoices` always has the [full height](#size), so nothing below it moves. Only a donut or a pie needs more on a phone, where its legend is below.
- Leave the `label` of the chart out: it would stay the same with each choice.

::: tip Tiles that choose the total
With [KPI tiles](./kpis#choose) that say what the charts show, give the charts `byChoices` alone. The user would have two controls for one thing.
:::

### Keep the choice {#name}

With a `name` the choice is in the [address](./url-state) of the page, `$chart.main=country`, and in [saved views](./presets#aspects). A reload, the Back button and a link to a colleague then show the same chart. Give each chart of a table a name of its own. Without a name the chart starts anew each time.

- The address needs [your router](./url-state). While the chart is as at the start, there is nothing in it.
- An address may name a field that you no longer offer, or that this user may not see. The chart then shows its start.

### From your code {#held-choice}

::: vue

`v-model:by` and `v-model:total` hold the choice in your page. When your page writes another value, the chart shows that. It can also be a field that is not in the menu.

```vue
<!-- src/HeldChart.vue -->
<script setup lang="ts">
import { AsChart, type GroupingField } from "@atscript/vue-table";
import { ref } from "vue";

const by = ref<string | GroupingField>("country");
</script>

<template>
  <button type="button" @click="by = 'channel'">Where do they buy?</button>
  <AsChart v-model:by="by" :by-choices="['country', 'channel']" total="revenue" />
</template>
```

:::

::: react

`by` with `onByChange`, and `total` with `onTotalChange`, hold the choice in your page. When your page sets another value, the chart shows that. It can also be a field that is not in the menu.

```tsx
// src/held-chart.tsx
import { AsChart, type GroupingField } from "@atscript/react-table";
import { useState } from "react";

const BY = ["country", "channel"];

export function HeldChart() {
  const [by, setBy] = useState<string | GroupingField>("country");
  return (
    <>
      <button type="button" onClick={() => setBy("channel")}>
        Where do they buy?
      </button>
      <AsChart by={by} onByChange={setBy} byChoices={BY} total="revenue" />
    </>
  );
}
```

:::

## The size {#size}

A chart takes the width that it gets, and its drawing is 18em high. Bars that need less are only as high as their rows. They keep that height when a filter leaves fewer, so that nothing below them moves. Set another height with the token `--as-chart-height`, on the chart or on something around it:

```html
<div style="--as-chart-height: 12em">
  <!-- <AsChart> -->
</div>
```

A trend does not make it higher. **In a box with a height the chart fills the box.** Give each chart its own box then: two directly in one are both as high as all of it.

**Side by side in a grid, all charts of a line are equally high**, and with the title in one line their drawings begin at the same height.

A donut or a pie in a narrow place, with its legend below, is at least 27em high.

## The card {#card}

A chart has a border, a background and some room inside. **To take that away, put the class `as-no-card` on the chart**, or once on anything around it. Do that when the chart stands in a card of your own:

```html
<section class="my-card as-no-card">
  <!-- <AsChart> -->
</section>
```

Without the frame the background of your page or of your card shows through. With [UnoCSS](/guide/installation#unocss) you can change the look of all charts in [one place](/styling/shortcuts#overriding-a-built-in-as-shortcut), the shortcut `as-card`.

## Controls of your own {#tools}

Buttons that belong to one chart, such as "Columns" and "Line", stand in its head:

::: vue

```vue
<!-- src/MonthChart.vue -->
<script setup lang="ts">
import { AsChart } from "@atscript/vue-table";
import { ref } from "vue";

const type = ref<"columns" | "line">("columns");
</script>

<template>
  <AsChart by="soldAt" total="revenue" :type="type">
    <template #tools>
      <span class="as-segment" role="group" aria-label="Kind of chart">
        <button
          type="button"
          class="as-segment-btn"
          :aria-pressed="type === 'columns'"
          @click="type = 'columns'"
        >
          Columns
        </button>
        <button
          type="button"
          class="as-segment-btn"
          :aria-pressed="type === 'line'"
          @click="type = 'line'"
        >
          Line
        </button>
      </span>
    </template>
  </AsChart>
</template>
```

:::

::: react

```tsx
// src/month-chart.tsx
import { AsChart } from "@atscript/react-table";
import { useState } from "react";

export function MonthChart() {
  const [type, setType] = useState<"columns" | "line">("columns");
  return (
    <AsChart
      by="soldAt"
      total="revenue"
      type={type}
      renderTools={() => (
        <span className="as-segment" role="group" aria-label="Kind of chart">
          <button
            type="button"
            className="as-segment-btn"
            aria-pressed={type === "columns"}
            onClick={() => setType("columns")}
          >
            Columns
          </button>
          <button
            type="button"
            className="as-segment-btn"
            aria-pressed={type === "line"}
            onClick={() => setType("line")}
          >
            Line
          </button>
        </span>
      )}
    />
  );
}
```

:::

- **`as-segment` with `as-segment-btn` looks like the switch of the currencies.** The button with `aria-pressed="true"` is marked. Take a segment with a single button for something to switch on and off. The finished stylesheet has both classes.
- **Several controls need no element around them.** They stand in a line, and go on in the next one when there is no room.
- The title and the currencies are the first line of the head, your controls the second, with the amount under the pointer beside them. On a chart narrower than 30em, bars and slices have their amounts only in their rows.
- The Tab key goes to the currencies, then to your controls, then to the bars.

## What a click does {#click}

**A click on a bar, a column, a point, a slice or its row in the legend sets the filter of the field**, as if the user had set it in the filter bar. So everything on the page follows: the other charts, the numbers, the groups, the rows, the [address](./url-state) and the [saved views](./presets).

::: picture
![After a click on Germany: its bar is marked and the others are paler, the filter Country has the value Germany, and the chart by month has other columns.](/pictures/charts-click.webp)

After a click on "Germany".

1. **The chosen bar.** The others stay, a little paler. A click on another one takes that in place of the first.
2. **The filter** is set.
3. **The other chart** now shows Germany alone.

:::

- **A second click on the same bar takes the filter away.** A filter that was there before the first click comes back.
- **Several bars** are chosen in the filter bar: "DE" and "FR" there mark both bars. A click in the chart then chooses that one alone.
- **The name and the amount** of the bar under the pointer stand in the head of the chart, else those of the chosen one.

**With the keyboard**, a chart is one stop of the Tab key. The arrow keys go from bar to bar: up and down in bars and in a legend, left and right in columns and lines. Home and End go to the first and the last one. Enter or Space chooses. A screen reader reads each bar as "DE: €20,880.50", a slice with its percent, and "selected" on a chosen one.

**A name that is too long** ends with "…". The whole name comes in a small bubble: under a mouse that rests, at the focus of the keyboard, and at a long tap. A screen reader always reads it in full.

**With a finger**, a tap on a bar or a slice chooses it. Columns and the points of a line can be narrow, so the user can press, slide to the right one and lift: the head names the column under the finger.

### A filter on the field of the chart {#own-filter}

A filter on the same field can choose bars, or it can limit the chart:

| The filter says                                    | The chart                                                       |
| -------------------------------------------------- | --------------------------------------------------------------- |
| one value or several: country is "DE" or "FR"      | keeps all bars, and marks these                                 |
| exactly one of its periods: "March 2026" in months | keeps all columns, and marks this one                           |
| all else: "this year", "contains", "is not"        | shows only what matches. A click then chooses from what is left |

[Filters of your page](./forced-scope) limit it in any case.

## "Others" {#others}

After the largest ten values, in a donut or a pie after five, one bar "Others" has all that is left. The server adds it up, so it is right for an average too. It cannot be clicked: the filter bar can find a value that is in it. `limit` changes how many. If only one value is left, it stands there with its own name, but a donut or a pie never has more than eight values besides "Others".

Rows without a country have a bar of their own, "empty". A click on it finds these rows.

## Several currencies or units {#currencies}

Euros and dollars never share an axis. **A chart shows one currency at a time**, and has a small switch in its head when there are more. It starts with the one that most rows have. When a link or a view has already chosen a bar, it starts with a currency of the chosen rows.

The switch belongs to this chart. It sets no filter, and does not change the other charts. After a filter to one currency there is no switch. With [KPI tiles](./kpis#currencies) in the same table, their switch is the one for all charts. Units, such as kilograms and pieces, work in the same way.

The field with the currency or unit has to be a dimension, as for [every total](./totals#currencies).

## Periods {#periods}

- **Months without sales stand there as zero.** An average, a smallest or a largest value has nothing to show for them, so their place stays empty and says "no value". A line has a gap there.
- **At most 60 periods.** When the time is too long for days, the chart takes weeks, or the next period that fits. The title says so: "Revenue by week". A click then chooses a week. Of more than 60 years it shows the last 60, and the title says "only the last 60".
- **A filter can cut a period.** With "from March 15" the first column has only the second half of March, and a click on it chooses just that half.
- Rows without a time stand last, as "empty". It cannot be clicked, and no line leads to it.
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

| Slot             | Replaces                                                             | Gets                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `#head`          | the title, the amount under the pointer and the switch of currencies | `title`, `moreText`, `id`, `shown`, `refs`, `ref`, `setRef()`, `trend`, `trendId`, `byChoices`, `totalChoices`, `setBy()`, `setTotal()` |
| `#tools`         | nothing: your [controls](#tools) come into the head                  | nothing                                                                                                                                 |
| `#empty`         | the text when nothing matches                                        | nothing                                                                                                                                 |
| the default slot | the drawing: see [Another drawing](./own-charts#drawing)             | `chart`, `type`, `labelledby`, `shown`, `show()`, `trendId`                                                                             |

:::

::: react

| Prop          | Replaces                                                             | Gets                                                                                                                                    |
| ------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `renderHead`  | the title, the amount under the pointer and the switch of currencies | `title`, `moreText`, `id`, `shown`, `refs`, `ref`, `setRef()`, `trend`, `trendId`, `byChoices`, `totalChoices`, `setBy()`, `setTotal()` |
| `renderTools` | nothing: your [controls](#tools) come into the head                  | nothing                                                                                                                                 |
| `renderEmpty` | the text when nothing matches                                        | nothing                                                                                                                                 |
| `children`    | the drawing: see [Another drawing](./own-charts#drawing)             | `chart`, `type`, `labelledby`, `shown`, `show()`, `trendId`                                                                             |

:::

With a head of your own there are no tools: the whole line is yours. A title of yours in the head needs the `id`: it names the chart for screen readers. With a [trend](#trend), write `trend.label` there too, in an element with `trendId` as its id: it describes the chart. `trend` is `undefined` when there is none. Write `moreText` beside the title: it is "only the last 12" when there are older months, else `undefined`. With [choices](#choices) the menu is yours too: see [Choices of the user](./own-charts#choices).

## Limits {#limits}

- **One total in each chart.** For stacked bars, or two years as two lines, draw [your own chart](./own-charts) with our logic.
- **At most 100 bars, 60 periods and 8 slices.** For more values use a [table with totals](./totals), which loads more groups on demand.
- **It needs a server that can total**, as the table with totals does: see [Limits](./totals#limits) there.
- A chart cannot be saved as a picture. The browser can print it, in its colors.

## Next steps

- [KPI Tiles](./kpis): a few large numbers above the charts. A click on one shows it in the charts
- [Your Own Chart](./own-charts): another drawing, or any chart library, with our data and filters
- [Totals per Group](./totals): the same numbers as a table that opens
- [Totals in Your Own Design](./own-totals): cards and tables of your own
