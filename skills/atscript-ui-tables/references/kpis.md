# KPI tiles

A few numbers above a table, each better or worse than before: revenue, orders, costs. **Do not build a card with a bare total**, and do not calculate a percentage yourself.

The fields need marks as for [totals](totals.md#1-mark-the-fields): `@db.column.measure` for a number, `@db.column.dimension` for the `number.timestamp` and the currency.

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsTableRoot,
  type GroupingTotal,
  type KpiTile,
} from "@atscript/vue-table";
import { ref } from "vue";
import "./sales-page.css"; // the gaps: see below

const tiles: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: "parcels" }, // no verdict: grey
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
];
const total = ref<string | GroupingTotal>("revenue");
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{ by: ['country', 'soldAt'] }"
    :filters="{ soldAt: [{ type: 'eq', value: ['year'] }] }"
    :filter-fields="['soldAt', 'country', 'currency']"
    :query-rows="false"
  >
    <div class="sales-page">
      <div class="sales-filters"><AsFilters /></div>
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

**No part has an outer margin, and `<AsFilters>` has no element around it.** Without CSS of the app they touch each other:

```css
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
.sales-charts {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
}
```

Tiles alone need only `:grouping="{}"`.

React: `<AsKpis total={total} onTotalChange={setTotal} compare="year" tiles={TILES} />`, `defaultFilters`, `defaultGrouping={{}}`.

| Prop      |                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compare` | **required, no default**: `"year"` (same days last year; anything with a season), `"before"` (the period before; what grows month by month), `false`. If you cannot tell, ask                                                               |
| `tiles`   | `total` as in `<AsChart>`; `label`; `better`: `"more"` / `"less"`; `tolerance`; `status`; `target`                                                                                                                                          |
| `date`    | only when the table has several, and not exactly one of them is marked `@db.column.dimension`: a `number.timestamp`, or a date as text (`string.day`, `string.date`, `string.isoDate`), which is taken by itself only without any timestamp |
| `total`   | the chosen tile. With it, or its listener, the tiles are buttons; without both they are none                                                                                                                                                |

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Start the page with a period** in the filter of the date. Without one nothing is compared, and the tiles say so.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2   | **Set `better` only where it is true.** More revenue is good, more shipping cost is not, a higher average price is neither: leave it out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 3   | Worse by up to `tolerance` (0.05) is a warning, by more an error. A rule of your own: `status: ({ value, before, change, target }) => "good"`, or `{ status, text }`; `before` and `change` can be `null`. It is asked only with something to compare with.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 4   | **Amounts in `status` and `target` are euros, not cents**, also where the field holds cents.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | `target: ({ currency, start, end, isPeriodKnown, filters, search, hasOtherConditions }) => number or undefined`. **Return nothing where the target does not fit the rows**: another currency, a filter on a field it does not know (country), a search, `hasOtherConditions`, `!isPeriodKnown`. **It does not hear of rows the server hides from this user: ask for the role in the page.** Else 8% of the target of the company stands there in red for France. A running period ends now, so reckon by `end - start`. `isPeriodKnown` is also `true` for one month: with a fixed yearly target compare `start` and `end` with your year, or return the part for the period. |
| 6   | While `isPeriodKnown` is `false` (several periods, an open or a cut one; without a date any filter or search), `better` gives a target no color. Only the `status` of the tile does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 7   | **One currency for the tiles and all charts of the table**, with one switch above the tiles. Do not add a second one. A number without a currency counts all rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 8   | A missing percentage is no error: no period, several, one cut by `forceFilters`, no rows before, or data that begin too late. The text above says why. From zero or a loss the tile shows the difference as an amount.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 9   | At most four tiles. Which one is chosen is state of the page, not in the address.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 10  | A field that this user may not see: no tile. With none left: nothing at all.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

A server without periods (`/meta` has no `bucketUnits`), or a date as text: no small lines, all else stays. A `string.day` is compared by whole days, today included. Keep a `string.isoDate` in UTC (`…Z`): the server compares texts.

`aggregateSearch: false` in `/meta` (many OData services): while the user searches, tiles, charts and `<AsAnalyticalTable>` ask for nothing. The first one says so with a button "Clear search", the others show a dash. In own markup, also `useTableTotals()`: `searchNote` (`"says"`: write it here; `"quiet"`: another part does) and `clearSearch()`.

**Own content**: slot `#tile="{ kpi }"` / `renderTile={(kpi) => …}`, only `<span>` and the like, as the tile can be a button. `kpi.label`, `text` (`""` before the first number), `exact`, `refText` (`"EUR"`, `"all currencies"`), `change?.text`, `change?.note`, `change?.status` (`{ status, text }`, fits `<AsStatusBadge>`), `line?.path`, `isChosen`, `loading`.

**Own markup**: `useTableKpis({ tiles, compare })` in a component inside the root. `tiles` as above, `period` (`text`, `note`, `lines`), `switches` (`label`, `refs`, `ref`, `set(value)`), `error` + `refresh()`, `hasHead`: `false` when `period` and `switches` stay empty, `hasNothing`: render nothing. **Show `change.status.text` too, not the color alone, and draw the switch**: the charts have none then. `line.path` is for `viewBox="0 0 100 100"`; `kpiPointAt(line, event)` gives the month under the pointer.

Plain totals without a comparison: the line "Total" of [`<AsAnalyticalTable>`](totals.md), or `useTableTotals()`.

Docs: https://ui.atscript.dev/tables/kpis.
