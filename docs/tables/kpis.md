---
description: KPI tiles above a table, for Vue and React - revenue, orders or costs with one large number each, better or worse than last year or than the period before, a target, and a click that changes the charts.
---

# KPI Tiles

Revenue is €72,476. Is that good? A bare number does not say. A KPI tile does: it shows one large number, and whether it is **better or worse** than before.

::: picture
![Two tiles. Revenue: €72,476, in green +8.6% from €66,713. Shipping cost: €6,987, in yellow +2.8% from €6,795. Above them the two periods and a switch for EUR and CHF.](/pictures/kpis.webp)

This year up to today, and the same days of last year.

1. **What is compared** with what.
2. **The number.** It follows the filters of the table: with "France" set there, it compares France with France.
3. **The change** is green, yellow or red, with an icon and a word for screen readers. More shipping cost [is not good](#better).
4. **The last twelve full months:** a trend, or one lucky month? Under the pointer each month has its amount.
5. **One currency** [at a time](#currencies).

:::

## The page {#page}

Mark the fields as for a [table with totals](./totals#marks): a number that a tile shows is a `@db.column.measure`, the date and the currency are a `@db.column.dimension`.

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

    @meta.label 'Shipping cost'
    @db.column.measure
    @db.amount.currency.ref 'currency'
    shippingCost: decimal
}
```

Put `<AsKpis>` into a table with a [`grouping`](./totals#grouping); the empty one, `{}`, is enough. Let the page start with a period, here this year. Without one there is nothing to compare:

::: vue

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsFilters, AsKpis, AsTableRoot, type KpiTile } from "@atscript/vue-table";

const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
];
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{}"
    :filters="{ soldAt: [{ type: 'eq', value: ['year'] }] }"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <AsFilters />
    <AsKpis compare="year" :tiles="tiles" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-page.tsx
import { AsFilters, AsKpis, AsTableRoot, type KpiTile } from "@atscript/react-table";

const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
];

export const SalesPage = () => (
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={{}}
    defaultFilters={{ soldAt: [{ type: "eq", value: ["year"] }] }}
    defaultFilterFields={["soldAt", "country", "currency"]}
    queryRows={false}
  >
    <AsFilters />
    <AsKpis compare="year" tiles={TILES} />
  </AsTableRoot>
);
```

:::

- **`total` is written as for a [chart](./charts#page).** A field alone takes the total from its annotation, else the sum. `{ fn: "count", field: "*" }` is the number of rows.
- `label` is another name for the tile alone: a [chart](./charts) of the number of rows is still called "Rows by country". To name the rows everywhere, in the tile, the chart and the table, set the [text](/guide/i18n#what-there-is-to-translate) `UI_GROUP_ROW_COUNT` to `"Sales"` instead.
- **`date` names the date to compare by:** a `number.timestamp`, or a date as text, `string.day`, `string.date` or `string.isoDate`. Without it the tiles take the only timestamp, and of several the only one marked `@db.column.dimension`. In a table without a timestamp the same goes for the dates as text. You need it when that leaves more than one.
- **Take four tiles at most.** So many fit in one line, and when everything is important, nothing is. On a phone two stand in a line.
- `queryRows` is `false` because this page shows no rows. Leave it out when an `<AsTable>` stands there too.

## Filters, tiles, charts and table together {#whole-page}

One page that answers most questions about sales: how much, better or worse, when, and where. All parts stand in one `<AsTableRoot>`, so they follow the same filters:

::: picture
![A page with two filters, the tiles Revenue and Shipping cost, a chart by month, a chart by country, and a table with the revenue of each country.](/pictures/kpis-page.webp)

The page for sales.

1. **The filters** work on everything below.
2. **The chosen tile** has a blue border. A click on "Shipping cost" shows that [in the charts](#choose).
3. **The charts.** A click on a bar [filters the page](./charts#click).
4. **The table.** Each country opens its months.

:::

::: vue

```vue
<!-- src/SalesOverview.vue -->
<script setup lang="ts">
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsTableRoot,
  type GroupingTotal,
  type KpiTile,
  type TableGroupingInput,
} from "@atscript/vue-table";
import { ref } from "vue";
import "./sales-overview.css";

const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
];
const grouping: TableGroupingInput = { by: ["country", "soldAt"] };
const total = ref<string | GroupingTotal>("revenue"); // the tile that the user has chosen
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="grouping"
    :filters="{ soldAt: [{ type: 'eq', value: ['year'] }] }"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <div class="sales-page">
      <div class="sales-filters">
        <AsFilters />
      </div>
      <AsKpis v-model:total="total" compare="year" :tiles="tiles" />
      <div class="sales-charts">
        <AsChart by="soldAt" :total="total" />
        <AsChart by="country" :total="total" />
      </div>
      <AsAnalyticalTable label="Sales by country and month" />
    </div>
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-overview.tsx
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsTableRoot,
  type GroupingTotal,
  type KpiTile,
  type TableGroupingInput,
} from "@atscript/react-table";
import { useState } from "react";
import "./sales-overview.css";

const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "shippingCost", better: "less" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
];
const GROUPING: TableGroupingInput = { by: ["country", "soldAt"] };

export function SalesOverview() {
  const [total, setTotal] = useState<string | GroupingTotal>("revenue"); // the chosen tile
  return (
    <AsTableRoot
      url="/api/sales"
      defaultGrouping={GROUPING}
      defaultFilters={{ soldAt: [{ type: "eq", value: ["year"] }] }}
      defaultFilterFields={["soldAt", "country", "currency"]}
      queryRows={false}
    >
      <div className="sales-page">
        <div className="sales-filters">
          <AsFilters />
        </div>
        <AsKpis compare="year" tiles={TILES} total={total} onTotalChange={setTotal} />
        <div className="sales-charts">
          <AsChart by="soldAt" total={total} />
          <AsChart by="country" total={total} />
        </div>
        <AsAnalyticalTable label="Sales by country and month" />
      </div>
    </AsTableRoot>
  );
}
```

:::

**No part has a margin of its own**, and `<AsFilters>` has no element around it. Without CSS of yours they touch each other. These lines give them room:

```css
/* src/sales-overview.css */
.sales-page {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.sales-filters {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 24rem));
}

/* Side by side, and below each other where there is no room */
.sales-charts {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
}
```

The page needs nothing else: its server is one [controller](/guide/server), and its type the one [above](#page).

### Choose a tile for the charts {#choose}

Both charts show the number of the tile that the user clicks. The page holds it in `total`, and gives it to the tiles and to the charts.

The tiles are buttons then. Without `total` they are no buttons. A click sets no filter, so it is not in the [address](./url-state).

It works the other way too: a [click in a chart](./charts#click) filters the page, and the tiles follow. A click on March compares March.

## What to compare with {#compare}

`compare` has no default, because only you know what is fair for your numbers:

| `compare`  | March 2026 is compared with | 1 to 9 October with | Take it for                                                      |
| ---------- | --------------------------- | ------------------- | ---------------------------------------------------------------- |
| `"year"`   | March 2025                  | the same days 2025  | everything with a season: a shop, a hotel, heating               |
| `"before"` | February 2026               | 1 to 9 September    | what grows month by month: a young product, subscriptions        |
| `false`    | nothing                     | nothing             | a number that says enough alone, or that has a [target](#target) |

A shop that compares December with November looks great every year, and one that compares January with December looks lost. That is why the choice is part of your page, and TypeScript reports when it is missing. Two `<AsKpis>` on a page can compare in two ways.

**A period that still runs is compared fairly**, only up to the same day and minute: on 9 October, "this year" is compared with 1 January to 9 October of last year. The large number, too, counts only until now.

**`"before"` takes a period of the same length:** whole months go back by as many months, anything else by its days. So a week is compared with the week before, Monday with Monday. With `"year"` the dates are the same and the weekdays are not.

**A field with days, such as `string.day`, is compared by whole days**, and today counts as one: on 9 October, 1 to 9 October is compared with 1 to 9 September. For a server a date as text is a text, so keep all values in one form: `2026-10-09` for days, and `2026-10-09T12:40:00.000Z`, in UTC, for a `string.isoDate`.

The days are those of the [time zone](./date-filters#time-zone) of the table.

## Good or bad {#better}

More revenue is good, more shipping cost is not. `better` says it:

| `better`  | The change is                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------- |
| `"more"`  | green when the number has grown, yellow when it has fallen by up to 5%, red when it fell more  |
| `"less"`  | the other way round                                                                            |
| _missing_ | grey: right for a number such as the average price, where neither more nor less is good itself |

A change below 0.5% is grey too, as "No change". `tolerance` moves the border between yellow and red: `{ total: "revenue", better: "more", tolerance: 0.1 }` is red only when more than 10% is lost.

For a rule of your own, give the tile a function `status` in place of both. It returns one of the five words of the [status of cells](./customization#status), a word with a text that says why, or nothing for grey:

::: vue

```ts
// src/sales-tiles.ts
import type { KpiTile } from "@atscript/vue-table";

export const revenue: KpiTile = {
  total: "revenue",
  status: ({ value, change }) => {
    if (value < 10_000) return { status: "error", text: "Below the costs of the shop" };
    return change !== null && change > 0 ? "good" : "warning";
  },
};
```

:::

::: react

```ts
// src/sales-tiles.ts
import type { KpiTile } from "@atscript/react-table";

export const revenue: KpiTile = {
  total: "revenue",
  status: ({ value, change }) => {
    if (value < 10_000) return { status: "error", text: "Below the costs of the shop" };
    return change !== null && change > 0 ? "good" : "warning";
  },
};
```

:::

- It gets `value`, `before`, `change` and `target`. A `change` of `0.032` is +3.2%, and one of `-1` is -100%: nothing is left; it is `null` when there is [no percentage](#no-percentage).
- **Amounts are in the main unit**, euros and not cents, also for an [amount stored in cents](./cells#numbers).
- It is asked when there is something to judge by: a number of before, or a target.

## A target {#target}

With a `target` the tile says how much of it is reached, "96% of the target €313,000", in place of the change:

::: vue

```ts
// src/target.ts
import type { KpiTargetFor, KpiTile } from "@atscript/vue-table";

const DAY = 24 * 60 * 60 * 1000;

// We plan 1,100 euros a day, in all countries together.
function plan(of: KpiTargetFor) {
  const { currency, start, end } = of;
  const isPart =
    Object.keys(of.filters).some((field) => !["soldAt", "currency"].includes(field)) ||
    of.search !== "" ||
    of.hasOtherConditions;
  if (isPart || currency !== "EUR") return undefined;
  if (!of.isPeriodKnown || !start || !end) return undefined;
  return ((end - start) / DAY) * 1_100;
}

export const revenue: KpiTile = { total: "revenue", better: "more", target: plan };
```

:::

::: react

```ts
// src/target.ts
import type { KpiTargetFor, KpiTile } from "@atscript/react-table";

const DAY = 24 * 60 * 60 * 1000;

// We plan 1,100 euros a day, in all countries together.
function plan(of: KpiTargetFor) {
  const { currency, start, end } = of;
  const isPart =
    Object.keys(of.filters).some((field) => !["soldAt", "currency"].includes(field)) ||
    of.search !== "" ||
    of.hasOtherConditions;
  if (isPart || currency !== "EUR") return undefined;
  if (!of.isPeriodKnown || !start || !end) return undefined;
  return ((end - start) / DAY) * 1_100;
}

export const revenue: KpiTile = { total: "revenue", better: "more", target: plan };
```

:::

It is a function, as a target belongs to a period, a currency and a choice of rows:

- **`start` and `end` are the period in milliseconds.** A period that still runs ends now, so on 9 October the plan above asks for nine days of October, not for 31. Both are missing when the filter is no single period.
- `better` and `tolerance` work as above: with `better: "more"`, 96% is yellow and 94% is red.

### When there is no target {#no-target}

**Return nothing whenever your target does not fit the rows.** The tile then shows the change, if you `compare`. A target of the whole company fits only all of its sales. With the filter "France", or a search for "bike", it would say "8% of the target", in red, and nothing is wrong. The function hears of all that the user, or an address, leaves out:

| It gets              | Return nothing when                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `filters`            | the user has filtered a field that your target does not know, such as the country. A click in a chart is a filter, too                                                                                                                                 |
| `search`             | it is not `""`: the user has searched                                                                                                                                                                                                                  |
| `hasOtherConditions` | it is `true`: the address has [conditions that no field can hold](./custom-conditions), so they are not in `filters`. The [filters of your page](./forced-scope) do not count: you know them                                                           |
| `currency`           | it is another one than that of your target                                                                                                                                                                                                             |
| `isPeriodKnown`      | it is `false`: the tiles cannot tell which time the number covers. That is so for several periods, one without a beginning, one that is still to come and has no end, one that another filter cuts, and any filter or search in a table without a date |

**It does not hear of rows that the server leaves out for this user**, such as those of other countries for a manager of one. The tiles cannot know of them. So ask for the role in your page, and return nothing, or the target of that country, for such a user.

**When the period is not known, a target has no color.** The tile says "31% of the target", but in grey: 31% of a year can be a good month. Only a [`status`](#better) of yours gives it a color then.

**`isPeriodKnown` only says that the period can be told**, not that it is yours: it is `true` for one month as well as for a year. With a fixed target for a year, compare `start` and `end` with that year and return nothing for any other period, or return the part of the target for the period, as the example above does. Without any filter on the date it is `true` too, and `start` and `end` are missing: the number is that of all time.

## Several currencies {#currencies}

**The tiles show one currency at a time**, and never add euros and dollars up. When there are several, one switch stands above the tiles, **for the tiles and all charts of the table**. The charts then have no switch of their own.

- It starts with the currency that most rows have.
- A currency without rows under the filter stays in its place, but cannot be chosen. If it was the chosen one, the tiles show another until the filter goes.
- More than five currencies are a list in place of buttons.
- **A number without a currency counts all rows**, whatever the switch says. The tile "Sales" says so: "all currencies". When a filter leaves only one, it says "EUR". When a filter on the currency leaves several, it says "EUR, USD", or nothing if the names are too long for the tile.

All currencies side by side are in the line "Total" of the [table with totals](./totals#currencies). Units, such as kilograms and pieces, work in the same way.

## When there is no percentage {#no-percentage}

A wrong percentage is worse than none. Where a comparison would not be fair, the numbers stay and the text above says why:

| It says                                                       | Because                                                                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| "Choose a period to compare it with an earlier one."          | the date has no filter                                                                                                              |
| "Choose its first day as well to compare it."                 | the filter has only an end: "on or before 9 October"                                                                                |
| "Choose one to compare it."                                   | the filter has several periods: March or May                                                                                        |
| "This filter on Sold at cannot be compared."                  | it says no time, such as "is empty"                                                                                                 |
| "There is nothing to compare yet."                            | the period is still to come                                                                                                         |
| "Another filter limits the time, so nothing is compared."     | a [filter of your page](./forced-scope) or from the address cuts one of the two periods. One that cuts nothing off does not disturb |
| "There is nothing in 2025 to compare with."                   | the period before has no rows                                                                                                       |
| "The data begin only on 14 Mar 2025, so nothing is compared." | the table had no rows until a good part of the period before was over. A year against nine months would be a growth that never was  |

A single tile can be without a percentage too:

- **"nothing before"**: only this number had no value then.
- **From zero, or from a loss**, there is no honest percentage. The tile shows the difference as an amount: "+€1,234.00 from €0.00".

Each of these texts has a [code](/api/ui-text-codes#key-figures), for a [translation](/guide/i18n).

## A server that can do less {#servers}

A controller of [Atscript DB](https://db.atscript.dev/api/calendar-buckets) does all of this. Another server may not, and says so in [`/meta`](/api/ui-tables#metaresponse). The tiles then leave a part out:

| The server cannot    | The tiles                                                                            |
| -------------------- | ------------------------------------------------------------------------------------ |
| group by month       | have no line, and are lower. The number, the change and the target stay              |
| count rows           | have none for the number of rows. The others stay                                    |
| search with totals   | show no numbers while the user searches: see [below](#search)                        |
| filter by the `date` | have no change and no line. The [console](/api/errors#tables) says it in development |

It needs a server that can total at all: see the [limits](./totals#limits) of the table with totals. A user who may not see a field [has no tile for it](./hidden-fields#totals).

The small line needs months of the server, and those are only there for a `number.timestamp`. With a date as text the tiles have no line.

### No totals while the user searches {#search}

Some servers, such as most OData services, can search rows, but not total what a search finds. They say so in `/meta` with `aggregateSearch: false`. While there is a search text, the tiles, the [charts](./charts) and the [table with totals](./totals) of the page then ask for nothing. The first of them says "There are no totals while you search.", with a button "Clear search" that leaves the filters. The others show a dash and keep their size. An `<AsTable>` on the same page shows the rows that the search finds.

## Your own content of a tile {#tile}

To change what stands in a tile, keep the frame, the switch and the text above, and write the rest:

::: vue

```vue
<!-- src/PlainTiles.vue -->
<script setup lang="ts">
import { AsKpis, AsStatusBadge, type KpiTile } from "@atscript/vue-table";

const tiles: KpiTile[] = [{ total: "revenue", better: "more" }];
</script>

<template>
  <AsKpis compare="year" :tiles="tiles">
    <template #tile="{ kpi }">
      <span>{{ kpi.label }}</span>
      <strong>{{ kpi.text || "…" }}</strong>
      <AsStatusBadge v-if="kpi.change?.status" v-bind="kpi.change.status">
        {{ kpi.change.text }}
      </AsStatusBadge>
      <span>{{ kpi.change?.note }}</span>
    </template>
  </AsKpis>
</template>
```

:::

::: react

```tsx
// src/plain-tiles.tsx
import { AsKpis, AsStatusBadge, type KpiTile } from "@atscript/react-table";

const TILES: KpiTile[] = [{ total: "revenue", better: "more" }];

export const PlainTiles = () => (
  <AsKpis
    compare="year"
    tiles={TILES}
    renderTile={({ label, text, change }) => (
      <>
        <span>{label}</span>
        <strong>{text || "…"}</strong>
        {change?.status && <AsStatusBadge {...change.status}>{change.text}</AsStatusBadge>}
        <span>{change?.note}</span>
      </>
    )}
  />
);
```

:::

- **A tile can be a button, so put only `<span>` and the like into it**, no `<div>` and no link.
- All texts are finished, in the language of the user. What `kpi` holds is in the reference for [Vue](/api/vue-table-state#kpi) and [React](/api/react-table-state#kpi).
- **Tiles in a card of yours** need no frame: put the class [`as-no-card`](./charts#card) on them or around them.

## Without our look {#own}

`useTableKpis()` gives all of it without an element: the numbers, the changes, the lines and the currencies. Use it in a component inside `<AsTableRoot>`:

::: vue

```vue
<!-- src/KeyFigures.vue -->
<script setup lang="ts">
import { useTableKpis } from "@atscript/vue-table";

const { tiles, period, switches, hasHead, error, refresh, hasNothing, searchNote, clearSearch } =
  useTableKpis({
    compare: "year",
    tiles: [
      { total: "revenue", better: "more" },
      { total: "shippingCost", better: "less" },
    ],
  });
</script>

<template>
  <section v-if="!hasNothing" aria-label="Key figures">
    <header v-if="hasHead">
      <p role="status">{{ period?.text }} {{ period?.note }}</p>
      <select
        v-for="one in switches"
        :key="one.key"
        :aria-label="one.label"
        :value="one.ref"
        @change="one.set(($event.target as HTMLSelectElement).value)"
      >
        <option
          v-for="{ value, text, isDisabled } in one.refs"
          :key="value"
          :value="value"
          :disabled="isDisabled"
        >
          {{ text }}
        </option>
      </select>
    </header>
    <p v-if="searchNote === 'says'" role="status">
      There are no totals while you search.
      <button type="button" @click="clearSearch">Clear search</button>
    </p>
    <p v-if="error" role="alert">
      The key figures did not load. <button type="button" @click="refresh">Try again</button>
    </p>
    <dl v-else>
      <div v-for="{ key, label, exact, text, change, line } in tiles" :key="key">
        <dt>{{ label }}</dt>
        <dd :title="exact">{{ text || "…" }}</dd>
        <dd v-if="change">
          {{ change.status?.text }} <b :class="change.status?.status">{{ change.text }}</b>
          {{ change.note }}
        </dd>
        <svg v-if="line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path :d="line.path" />
        </svg>
      </div>
    </dl>
  </section>
</template>
```

:::

::: react

```tsx
// src/key-figures.tsx
import { useTableKpis } from "@atscript/react-table";

export function KeyFigures() {
  const { tiles, period, switches, hasHead, error, refresh, hasNothing, searchNote, clearSearch } =
    useTableKpis({
      compare: "year",
      tiles: [
        { total: "revenue", better: "more" },
        { total: "shippingCost", better: "less" },
      ],
    });
  if (hasNothing) return null;
  return (
    <section aria-label="Key figures">
      {hasHead && (
        <header>
          <p role="status">
            {period?.text} {period?.note}
          </p>
          {switches.map(({ key, label, ref, refs, set }) => (
            <select key={key} aria-label={label} value={ref} onChange={(e) => set(e.target.value)}>
              {refs.map(({ value, text, isDisabled }) => (
                <option key={value} value={value} disabled={isDisabled}>
                  {text}
                </option>
              ))}
            </select>
          ))}
        </header>
      )}
      {searchNote === "says" && (
        <p role="status">
          There are no totals while you search. <button onClick={clearSearch}>Clear search</button>
        </p>
      )}
      {error ? (
        <p role="alert">
          The key figures did not load. <button onClick={refresh}>Try again</button>
        </p>
      ) : (
        <dl>
          {tiles.map(({ key, label, exact, text, change, line }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd title={exact}>{text || "…"}</dd>
              {change && (
                <dd>
                  {change.status?.text} <b className={change.status?.status}>{change.text}</b>{" "}
                  {change.note}
                </dd>
              )}
              {line && (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path d={line.path} />
                </svg>
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
```

:::

- **Color alone is not enough:** show `change.status.text` too, "Good" or "Error", at least to a screen reader.
- **Draw a switch**, or name the currency with `refText`. The charts of the table follow yours, and hide their own.
- **`hasHead`** is `false` as soon as it is known that the line above the tiles never has a text or a switch: draw no empty line then.
- **`searchNote`** is `"says"` while the user searches a server that [cannot total a search](#search), and your part is the one that says so. `clearSearch()` takes the search text away and leaves the filters.
- **For a line that answers to the pointer**, `kpiPointAt(line, event)` gives the month below it, with its text.
- Everything else, such as `loading` and `hasLines`, is in the reference for [Vue](/api/vue-table-state#usetablekpis) and [React](/api/react-table-state#usetablekpis).

Plain totals without a comparison need no KPI: the line "Total" of the [table with totals](./totals) has them, and [`useTableTotals()`](./own-totals#cards) gives them for a card of yours.

## Next steps

- [Charts](./charts): the same numbers by month and by country
- [Totals per Group](./totals): the table below, with all currencies side by side
- [The status of cells and rows](./customization#status): the same five words in a table
