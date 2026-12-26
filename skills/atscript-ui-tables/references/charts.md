# Charts

Bars, and columns over time, of one total by one field. A click filters the whole table. HTML and CSS, no library. For a line or another drawing, keep our logic: [Your own drawing](#your-own-drawing).

The fields need marks as for [totals](totals.md#1-mark-the-fields): `@db.column.dimension` for `by`, `@db.column.measure` for `total`, and a dimension for the currency field.

Vue, React with the same props:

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

| Prop    |                                                                                                                                                    |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `by`    | a field, or `{ field: "soldAt", period: "week" }`. A timestamp alone takes its `@ui.table.period`, else months                                     |
| `total` | a field (its `@ui.table.total`, else the sum), or `{ fn: "avg", field: "revenue" }`; rows: `{ fn: "count", field: "*" }`. Default: the first total |
| `limit` | values before "Others": 10, at most 100. Nothing for periods                                                                                       |
| `type`  | `"bars"` / `"columns"`: only the shape. Default: columns for periods                                                                               |
| `label` | in place of the title "Revenue by month"                                                                                                           |

| #   | Rule                                                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **The table needs a `grouping`; `{}` is enough.** Without it a chart stays empty.                                                                                                                                                                                                                     |
| 2   | **A click writes the filter of the field**, so address, saved views, numbers and rows follow. Do not write a handler, do not keep the choice yourself. A second click takes it back, with the filter that was there before.                                                                           |
| 3   | A filter on the chart's own field that names values, or exactly one of its periods, **marks** bars; the others stay. Any other one ("this year", "contains") **limits** the chart.                                                                                                                    |
| 4   | **One currency (or unit) at a time**, with a switch in the head. It sets no filter. Never add currencies up.                                                                                                                                                                                          |
| 5   | At most **60 columns**: with more, the next longer period that fits, and the title says it ("by week"). Months without rows are 0; for an average, min or max they have no value.                                                                                                                     |
| 6   | "Others" cannot be clicked, nor the column of rows without a time. A bar "empty" (rows without the value) can.                                                                                                                                                                                        |
| 7   | Height: `--as-chart-height` (18em) on the chart or around it, or a box with a height.                                                                                                                                                                                                                 |
| 8   | A field or total this user may not read: **no chart, no title, no message**. The same for a wrong name in `by` / `total`, and without `total` when the `grouping` has none. The name comes in `@fields-dropped` / `onFieldsDropped` with `source: "model"`: look there first when a chart is missing. |

Parts: slot `#head` / `renderHead` (put `id` on the title), `#empty` / `renderEmpty`.

## Your own drawing

**Do not query for a chart yourself**, and do not build it on `useTableTotals`. Two ways, from less to more work:

1. **Another drawing, our frame** (title, currency switch, loading, errors, empty): the default slot of `<AsChart>` in Vue, `children` as a function in React, or `controls: { chart: MyDrawing }` for all charts. It gets `chart`, `type`, `labelledby`, `shown`, `show(point | null)` (type `AsChartDrawingProps`). `AsChartBars` and `AsChartColumns` take the same props: fall back to them for the kind that you do not draw.
2. **All of it**: `const chart = useTableChart({ by, total })` in a component inside the root. Vue: refs, React: values.

`useTableChart` gives:

- `points`: `key`, `text` (`"March 2026"`), `label` (`"€6,900.00"`), `size` (number, **`null` for no value**), `value`, `entry`, `isChosen`, `canChoose`, `isRest` ("Others"), `isEmptyGroup`; `start` and `share` in percent for bars in HTML.
- `choose(point)`: the click. It sets the filter or takes it back. `clear()`, `hasChoice`.
- `refs`, `ref`, `setRef(value)`, `refLabel`: show a switch when `refs.length > 1`.
- `title`, `ticks` (`{ value, text, place }`), `zero`, `period`, `type`.
- `hasNothing`: the user may not see `by` or `total`. Render nothing; `isEmpty` is `false` then, and points never come.
- `error` + `refresh()`, `isEmpty`, `outdated` (old points, newer on their way: pale them), `loading` (`true` with `outdated` too).

A drawing with Chart.js, Vue. Put it into `<AsChart v-slot="drawing" …><LineDrawing v-bind="drawing" /></AsChart>`:

```vue fragment
<!-- src/LineDrawing.vue -->
<script setup lang="ts">
import { useAsChartList, type AsChartDrawingProps } from "@atscript/vue-table";
import { Chart } from "chart.js/auto";
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";

const props = defineProps<AsChartDrawingProps>();
const { points, choose } = props.chart;
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let line: Chart<"line", (number | null)[]> | undefined;

function draw() {
  if (!line) return;
  const isLarge = (key: string) => key === props.shown?.key;
  line.data = {
    labels: points.value.map(({ text }) => text),
    datasets: [
      {
        data: points.value.map(({ size }) => size),
        pointRadius: points.value.map((p) => (p.isChosen || isLarge(p.key) ? 7 : 3)),
      },
    ],
  };
  line.update();
}
onMounted(() => {
  line = new Chart(canvas.value!, {
    type: "line",
    data: { datasets: [] },
    options: { animation: false, maintainAspectRatio: false, events: [] },
  });
  draw();
});
watch([points, () => props.shown], draw);
onBeforeUnmount(() => line?.destroy());

function pointAt(event: Event) {
  const [hit] = line!.getElementsAtEventForMode(event, "index", { intersect: false }, true);
  return hit ? points.value[hit.index]! : null;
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
