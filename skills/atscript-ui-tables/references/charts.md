# Charts

Bars, columns, a line with a trend, a donut or a pie, of one total by one field. A click filters the whole table. No chart library: **do not add one for these five.** For stacked bars, years over each other and the like, keep our logic: [Your own drawing](#your-own-drawing).

The fields need marks as for [totals](totals.md#1-mark-the-fields): `@db.column.dimension` for `by`, `@db.column.measure` for `total`, and a dimension for the currency field.

Vue, React with the same props:

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsChart, AsFilters, AsTableRoot } from "@atscript/vue-table";
import "./sales-page.css"; // the grid: see below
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
      <AsChart by="soldAt" total="revenue" type="line" trend />
      <AsChart by="country" total="revenue" type="donut" />
    </div>
  </AsTableRoot>
</template>
```

A chart has no outer margin. The grid of two charts:

```css
.sales-charts {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
}
```

With UnoCSS the class `as-page-charts` does the same without CSS; the pre-built stylesheet does not have it. Filters, tiles, charts and the table on one page: [kpis.md](kpis.md).

| Prop                                |                                                                                                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `by`                                | a field, or `{ field: "soldAt", period: "week" }`. A timestamp alone takes its `@ui.table.period`, else months. **A month that is a text (`2026-11`, `202611`): `{ field: "orderMonth", period: "month" }`**, see rule 9 |
| `total`                             | a field (its `@ui.table.total`, else the sum), or `{ fn: "avg", field: "revenue" }`; rows: `{ fn: "count", field: "*" }`. Default: the first total                                                                       |
| `sort`                              | `"group"`: values in their own order (stars, price classes, fiscal periods) in place of the largest first. Bars and columns only                                                                                         |
| `limit`                             | values before "Others": 10, at most 100; donut and pie 5, at most 8. With `sort="group"` and for the periods of a text: so many of the last ones, no "Others". Nothing for the periods of a timestamp                    |
| `type`                              | `"bars"` / `"columns"` / `"line"` / `"donut"` / `"pie"`. Default: columns for periods, else bars                                                                                                                         |
| `trend`                             | dashed straight line over columns or a line, with its text: "Trend: +€1,234.00 per month"                                                                                                                                |
| `label`                             | in place of the title "Revenue by month"                                                                                                                                                                                 |
| `byChoices`, `totalChoices`, `name` | the user chooses the field and the total at the title: [below](#the-user-chooses)                                                                                                                                        |

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **The table needs a `grouping`; `{}` is enough.** Without it a chart stays empty.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2   | **A click writes the filter of the field**, so address, saved views, numbers and rows follow. Do not write a handler, do not keep the choice yourself. A second click takes it back, with the filter that was there before.                                                                                                                                                                                                                                                                    |
| 3   | A filter on the chart's own field that names values, or exactly one of its periods, **marks** bars; the others stay. Any other one ("this year", "contains") **limits** the chart.                                                                                                                                                                                                                                                                                                             |
| 4   | **One currency (or unit) at a time**, with a switch in the head. It sets no filter. Never add currencies up. With [KPI tiles](kpis.md) in the table their switch is the one for all charts.                                                                                                                                                                                                                                                                                                    |
| 5   | At most **60 columns**: with more, the next longer period that fits, and the title says it ("by week"). Months without rows are 0; for an average, min or max they have no value.                                                                                                                                                                                                                                                                                                              |
| 6   | "Others" cannot be clicked, nor the column of rows without a time. A bar "empty" (rows without the value) can.                                                                                                                                                                                                                                                                                                                                                                                 |
| 7   | Height: `--as-chart-height` (18em) on the chart or around it, or a box with a height. Few bars take less, and keep it with a filter.                                                                                                                                                                                                                                                                                                                                                           |
| 8   | A field or total this user may not read: **no chart, no title, no message**. The same for a wrong name in `by` / `total`, and without `total` when the `grouping` has none. The name comes in `@fields-dropped` / `onFieldsDropped` with `source: "model"`: look there first when a chart is missing.                                                                                                                                                                                          |
| 9   | **A server without periods (`bucketUnits` missing in `/meta`, most OData services): group by its field with the month, and always say the `period`.** Without it months are sorted by amount. Texts and whole numbers: `day`, `month`, `quarter`, `year`; a `string.day` / `string.date`: `day`. Then all is as for a timestamp: columns, "November 2026", zero for a month without rows, line, trend. At most 60; older ones are missing, and the title says "only the last 12" (`moreText`). |

## The user chooses

"Can the user switch the chart from months to countries?" Yes, without a control of the app: the title becomes a button with a menu "By" and "Shows".

```vue
<AsChart
  name="main"
  :by-choices="[{ field: 'soldAt', period: 'month' }, 'country', { by: 'stars', sort: 'group' }]"
  :total-choices="['revenue', 'quantity']"
/>
```

- It starts with the first of each list, or with `by` / `total`. Either list works alone. **Name the fields by hand**, five at most; there is no "all fields".
- A total can have its own name in the menu and the title: `{ total: "amount", label: "Revenue" }`, `{ total: { fn: "count", field: "*" }, label: "Orders" }`. Address and saved views keep the total, not the name. A text of the app: translate it yourself.
- `type`, `sort`, `limit`, `trend` of the chart count for each field they fit; a choice can have its own. A line by country is drawn as bars, without a message.
- **`name`: the choice is in the address (`$chart.main=country`, `country/quantity`, `soldAt:quarter`, `/avg(price)`) and in saved views** (`charts: { main: { by: "country" } }`). One name per chart. Without it the choice is gone after a reload. The start is never written, and what the chart does not offer is ignored.
- Saved views need `@atscript/moost-ui-presets` in the same version; an older server gets the views without the charts.
- The page can hold it: Vue `v-model:by`, `v-model:total`; React `by` + `onByChange`, `total` + `onTotalChange`. Without a listener `by` is the start alone, and a change of it by the page still counts.
- With tiles that choose the total (`v-model:total` of `<AsKpis>`) leave `totalChoices` out. Leave the `label` of the chart out too.
- Own head or `useTableChart`: `byChoices`, `totalChoices` (`key`, `label`, `period`, `isChosen`), `setBy(key)`, `setTotal(key)`.

## Which type

Which `type`: values to compare: bars. Periods one by one: columns. A way over many periods: line. Parts of a whole: donut, **with at most 6 slices**.

| Asked for                                               | Drawn as | Message in the console |
| ------------------------------------------------------- | -------- | ---------------------- |
| `line` by a field without a period                      | bars     | yes                    |
| `donut`, `pie` by a period                              | columns  | yes                    |
| `donut`, `pie` of `avg`, `min`, `max`, `countDistinct`  | bars     | yes                    |
| `donut`, `pie` with a negative amount, or all of them 0 | bars     | no: it is the data     |
| `trend` with bars, or without periods                   | no trend | yes                    |

- **Trend:** the present period does not count, as it is not over; it needs three others with a value. It is no forecast: do not call it one. The amount has the digits of its currency or column, else two decimals at most; a flat one has no sign.
- **Long names** end with "…"; the whole one comes in a bubble at hover, at the focus and at a long tap. Do not add a `title`.
- **Percent** are rounded one by one, together 99 to 101. Do not "correct" them; the amounts are exact.
- **Colors of the slices:** `--as-chart-color-1` … `-8`, three numbers (`37 99 235`), also for `.dark`. A color belongs to the place (largest first), not to the value: do not promise "Germany is blue".

Parts:

- **Controls of the app that belong to one chart** (columns or line, which total): slot `#tools` / `renderTools`, never a row above the chart. Two or more choices: `<span class="as-segment" role="group" aria-label="…">` with `<button type="button" class="as-segment-btn" :aria-pressed="…">`; a segment with one button switches something on.
- **A chart is a card already.** In a card of the app put the class `as-no-card` on it or on anything around it; no CSS against the border.
- Slot `#head` / `renderHead` replaces all of the head, `#tools` too (put `id` on the title, and `trend?.label` in an element with the id `trendId`). `#empty` / `renderEmpty`: the text without rows.

## Your own drawing

**Do not query for a chart yourself**, and do not build it on `useTableTotals`. Two ways, from less to more work:

1. **Another drawing, our frame** (title, currency switch, loading, errors, empty): the default slot of `<AsChart>` in Vue, `children` as a function in React, or `controls: { chart: MyDrawing }` for all charts. It gets `chart`, `type`, `labelledby`, `shown`, `show(point | null)`, `trendId` (type `AsChartDrawingProps`). `AsChartBars`, `AsChartColumns`, `AsChartLine` and `AsChartPie` take the same props: fall back to them for the types that you do not draw. `controls.chart` gets **all five types**.
2. **All of it**: `const chart = useTableChart({ by, total })` in a component inside the root. Vue: refs, React: values.

`useTableChart` gives:

- `points`: `key`, `text` (`"March 2026"`), `label` (`"€6,900.00"`), `size` (number, **`null` for no value**), `value`, `entry`, `isChosen`, `canChoose`, `isRest` ("Others"), `isEmptyGroup`, `isNoPeriod` (a text among months that is none: no step of a line); `start` and `share` in percent for bars in HTML; `part` (percent of the whole or `null`) and `partText`.
- `pointCount`: rows to keep the height of for bars below each other, so that nothing moves when a filter leaves fewer.
- `choose(point)`: the click. It sets the filter or takes it back. `clear()`, `hasChoice`.
- `refs`, `ref`, `setRef(value)`, `refLabel`: show a switch when `refs.length > 1`.
- `title`, `moreText` ("only the last 12" or `undefined`: write it beside the title), `ticks` (`{ value, text, place }`; columns and line only), `zero`, `period`, `type` (what to draw; **take this one, not your option**).
- `trend` (`{ from, to, perStep, label }`), `whole` (`{ value, label }`): `undefined` where there is none.
- For an SVG with `viewBox="0 0 100 100"`, from the same package: `chartLine(points)` (`path`, `dots`), `chartSlices(points, hole?)` (`key`, `path`). Slices: `data-key` on each path; `onSliceClick`, `onSlicePointermove`, `onSlicePointerleave` (React `onSlicePointerMove`, `onSlicePointerLeave`) of `useAsChartList` on the `<svg>`; the list is the legend.
- `hasNothing`: the user may not see `by` or `total`. Render nothing; `isEmpty` is `false` then, and points never come.
- `error` + `refresh()`, `isEmpty`, `outdated` (old points, newer on their way: pale them), `loading` (`true` with `outdated` too).

Each year as a line of its own, with Chart.js, Vue. Put it into the slot, and give longer periods to ours (more than 60 months come by quarter):

```vue
<AsChart v-slot="drawing" :by="{ field: 'soldAt', period: 'month' }" total="revenue">
  <YearsDrawing v-if="drawing.chart.period.value === 'month'" v-bind="drawing" />
  <AsChartColumns v-else v-bind="drawing" />
</AsChart>
```

```vue fragment
<!-- src/YearsDrawing.vue -->
<script setup lang="ts">
import { useAsChartList, type AsChartDrawingProps, type ChartPoint } from "@atscript/vue-table";
import { Chart } from "chart.js/auto";
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";

const props = defineProps<AsChartDrawingProps>();
const { points, choose } = props.chart;
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const COLORS = ["#2563eb", "#f59e0b", "#64748b", "#94a3b8", "#b6c2d1", "#cbd5e1"];
let picture: Chart<"line", (number | null)[]> | undefined;

// the newest year first, twelve places each; `value` is "2026-03-01"
const years = computed(() => {
  const all = new Map<string, (ChartPoint | undefined)[]>();
  for (const point of points.value) {
    if (point.isEmptyGroup) continue;
    const [year, month] = String(point.value).split("-") as [string, string];
    if (!all.has(year)) all.set(year, Array.from({ length: 12 }));
    all.get(year)![Number(month) - 1] = point;
  }
  return [...all].reverse();
});

function draw() {
  if (!picture) return;
  const isLarge = (p?: ChartPoint) => p && (p.isChosen || p.key === props.shown?.key);
  picture.data = {
    labels: Array.from({ length: 12 }, (_, month) => String(month + 1)),
    datasets: years.value.map(([label, months], ago) => ({
      label,
      data: months.map((point) => point?.size ?? null),
      borderColor: COLORS[ago],
      backgroundColor: COLORS[ago],
      pointRadius: months.map((point) => (isLarge(point) ? 7 : 3)),
    })),
  };
  picture.update();
}
onMounted(() => {
  picture = new Chart(canvas.value!, {
    type: "line",
    data: { datasets: [] },
    options: { animation: false, maintainAspectRatio: false, events: [] },
  });
  draw();
});
watch([years, () => props.shown], draw);
onBeforeUnmount(() => picture?.destroy());

function pointAt(event: Event) {
  const [hit] = picture!.getElementsAtEventForMode(event, "nearest", { intersect: false }, true);
  return (hit && years.value[hit.datasetIndex]?.[1][hit.index]) ?? null;
}
function onClick(event: Event) {
  const point = pointAt(event);
  if (point) choose(point);
}
// a canvas has nothing for keys and screen readers: a hidden list of buttons has
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  chart: props.chart,
  show: props.show,
});
</script>

<template>
  <div style="position: relative; min-height: 0">
    <canvas
      ref="canvas"
      aria-hidden="true"
      @pointermove="show(pointAt($event))"
      @pointerleave="show(null)"
      @click="onClick"
    />
    <div ref="list" class="visually-hidden" v-bind="listProps" :aria-labelledby="labelledby">
      <button v-for="point in points" :key="point.key" v-bind="getOptionProps(point)" />
    </div>
  </div>
</template>
```

React: the same with `useEffect`; `useAsChartList({ chart, show })` needs no ref, and `listProps` / `getOptionProps(point)` are spread. The whole code: https://ui.atscript.dev/tables/own-charts.

- **Handle the pointer on your element, not with `onHover` of Chart.js** (`events: []`): it repeats the last hover at each `update()`, and the point stays marked after the pointer has left.
- **Accessibility is your work in an own drawing.** Without the list, nobody without a mouse can use the chart. The focused point comes back as `shown`: make it visible in the picture, and write `shown.text` and `shown.label` as text. In way 2, `useAsChartShown(points)` gives `shown` and `show`.
- When the drawing is HTML, its points are the `<button>`s themselves, in `points` order, and `listProps` does the pointer too.
- Names below columns: `chartNames(points)` gives those that have room.
- Several totals or currencies in one picture: `useTableTotals({ by, totals })`, see [totals.md](totals.md#own-cards-and-lists). Then gaps, "Others" and the click are yours.
