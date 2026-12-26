---
description: Use any chart library, such as Chart.js, or your own drawing with the data and filters of a table - useTableChart for Vue and React gives points, axis, currencies, loading and the click that filters.
---

# Your Own Chart

Our [charts](./charts) are small on purpose. All that is hard about them is apart from the drawing, and yours to use: the queries, the months without rows, "Others", one currency at a time, the texts, and the click that sets the filter. Draw a line, a pie or a map with it, with any library.

| You want                                                             | Take                                                |
| -------------------------------------------------------------------- | --------------------------------------------------- |
| another drawing, with our title, currency switch, loading and errors | [the drawing of `<AsChart>`](#drawing)              |
| every element from you                                               | [`useTableChart()`](#own)                           |
| several totals in one picture                                        | [`useTableTotals({ by })`](./own-totals#by-a-field) |

The examples use the type `Sale` of [Charts](./charts#marks), and draw with [Chart.js](https://www.chartjs.org). Any other library works in the same way.

## Another drawing {#drawing}

`<AsChart>` gives your component the chart, and keeps the rest: title, switch, loading, errors and "no data". Here the revenue is a line:

::: vue

```vue fragment
<!-- src/LineDrawing.vue -->
<script setup lang="ts">
import { useAsChartList, type AsChartDrawingProps } from "@atscript/vue-table";
import { Chart } from "chart.js/auto";
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";

const props = defineProps<AsChartDrawingProps>();
const { points, ticks, choose } = props.chart;

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let line: Chart<"line", (number | null)[]> | undefined;

function draw() {
  if (!line) return;
  const all = points.value;
  const axis = ticks.value;
  line.data = {
    labels: all.map(({ text }) => text),
    datasets: [
      {
        data: all.map(({ size }) => size),
        borderColor: "#2563eb",
        pointBackgroundColor: all.map(({ isChosen }) => (isChosen ? "#f59e0b" : "#2563eb")),
        pointRadius: all.map(({ key, isChosen }) => (isChosen || key === props.shown?.key ? 7 : 3)),
      },
    ],
  };
  line.options = {
    animation: false,
    maintainAspectRatio: false,
    events: [], // the template has them
    plugins: { legend: { display: false } },
    scales: {
      y: {
        afterBuildTicks: (scale) => (scale.ticks = axis.map(({ value }) => ({ value }))),
        ticks: { callback: (value) => axis.find((tick) => tick.value === value)?.text },
      },
    },
  };
  line.update();
}

/** The month under the pointer. */
function pointAt(event: Event) {
  const [hit] = line!.getElementsAtEventForMode(event, "index", { intersect: false }, true);
  return hit ? points.value[hit.index]! : null;
}

function onClick(event: Event) {
  const point = pointAt(event);
  if (point) choose(point); // [!code highlight]
}

onMounted(() => {
  line = new Chart(canvas.value!, { type: "line", data: { datasets: [] } });
  draw();
});
watch([points, ticks, () => props.shown], draw);
onBeforeUnmount(() => line?.destroy());

// For the keyboard and for screen readers: see below.
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  chart: props.chart,
  show: props.show,
});
</script>

<template>
  <div class="line-drawing">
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

<style>
.line-drawing {
  position: relative;
  min-height: 0;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
```

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsChart, AsTableRoot } from "@atscript/vue-table";
import LineDrawing from "./LineDrawing.vue";
</script>

<template>
  <AsTableRoot url="/api/sales" :grouping="{}" :query-rows="false">
    <AsChart v-slot="drawing" by="soldAt" total="revenue">
      <LineDrawing v-bind="drawing" />
    </AsChart>
  </AsTableRoot>
</template>
```

:::

::: react

```tsx fragment
// src/line-drawing.tsx
import { useAsChartList, type AsChartDrawingProps } from "@atscript/react-table";
import { Chart } from "chart.js/auto";
import { useEffect, useRef, type MouseEvent } from "react";
import "./line-drawing.css";

export function LineDrawing({ chart, labelledby, shown, show }: AsChartDrawingProps) {
  const { points, ticks, choose } = chart;
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Chart<"line", (number | null)[]>>(null);

  useEffect(() => {
    const line = new Chart(canvas.current!, { type: "line", data: { datasets: [] } });
    drawn.current = line as Chart<"line", (number | null)[]>;
    return () => line.destroy();
  }, []);

  useEffect(() => {
    const line = drawn.current!;
    line.data = {
      labels: points.map(({ text }) => text),
      datasets: [
        {
          data: points.map(({ size }) => size),
          borderColor: "#2563eb",
          pointBackgroundColor: points.map(({ isChosen }) => (isChosen ? "#f59e0b" : "#2563eb")),
          pointRadius: points.map(({ key, isChosen }) => (isChosen || key === shown?.key ? 7 : 3)),
        },
      ],
    };
    line.options = {
      animation: false,
      maintainAspectRatio: false,
      events: [], // the canvas below has them
      plugins: { legend: { display: false } },
      scales: {
        y: {
          afterBuildTicks: (scale) => (scale.ticks = ticks.map(({ value }) => ({ value }))),
          ticks: { callback: (value) => ticks.find((tick) => tick.value === value)?.text },
        },
      },
    };
    line.update();
  }, [points, ticks, shown]);

  /** The month under the pointer. */
  function pointAt({ nativeEvent }: MouseEvent) {
    const [hit] = drawn.current!.getElementsAtEventForMode(
      nativeEvent,
      "index",
      { intersect: false },
      true,
    );
    return hit ? points[hit.index]! : null;
  }

  function onClick(event: MouseEvent) {
    const point = pointAt(event);
    if (point) choose(point); // [!code highlight]
  }

  // For the keyboard and for screen readers: see below.
  const { listProps, getOptionProps } = useAsChartList({ chart, show });
  return (
    <div className="line-drawing">
      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerMove={(event) => show(pointAt(event))}
        onPointerLeave={() => show(null)}
        onClick={onClick}
      />
      <div {...listProps} className="visually-hidden" aria-labelledby={labelledby}>
        {points.map((point) => (
          <button key={point.key} {...getOptionProps(point)} />
        ))}
      </div>
    </div>
  );
}
```

```css
/* src/line-drawing.css */
.line-drawing {
  position: relative;
  min-height: 0;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
```

```tsx
// src/sales-page.tsx
import { AsChart, AsTableRoot } from "@atscript/react-table";
import { LineDrawing } from "./line-drawing";

export const SalesPage = () => (
  <AsTableRoot url="/api/sales" defaultGrouping={{}} queryRows={false}>
    <AsChart by="soldAt" total="revenue">
      {(drawing) => <LineDrawing {...drawing} />}
    </AsChart>
  </AsTableRoot>
);
```

:::

- **`choose(point)` is the way back.** It writes the filter of the field, and takes it away when the point is chosen already. The new points come with `isChosen`. A click on "Others" does nothing.
- **`show(point)`** lets the head name a point: "March 2026: €6,900.00". `shown` is this point, else the chosen one. So you need no tooltip.
- **`ticks` are round numbers with short texts**, `€1.2M`. Bars have none, as their amounts stand beside them.

### For all charts

`chart` in the [`controls`](./customization#controls-map-controls) of the table is the drawing of every `<AsChart>` in it. Ours can take a part of the work. This one draws lines over time, and leaves the bars to `<AsChartBars>`:

::: vue

```vue
<!-- src/SalesDrawing.vue -->
<script setup lang="ts">
import { AsChartBars, type AsChartDrawingProps } from "@atscript/vue-table";
import LineDrawing from "./LineDrawing.vue";

const props = defineProps<AsChartDrawingProps>();
</script>

<template>
  <LineDrawing v-if="type === 'columns'" v-bind="props" />
  <AsChartBars v-else v-bind="props" />
</template>
```

```vue
<!-- src/SalesCharts.vue -->
<script setup lang="ts">
import { AsChart, AsTableRoot } from "@atscript/vue-table";
import SalesDrawing from "./SalesDrawing.vue";
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{}"
    :controls="{ chart: SalesDrawing }"
    :query-rows="false"
  >
    <AsChart by="soldAt" total="revenue" />
    <AsChart by="country" total="revenue" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-charts.tsx
import { AsChart, AsChartBars, AsTableRoot, type AsChartDrawingProps } from "@atscript/react-table";
import { LineDrawing } from "./line-drawing";

const SalesDrawing = (props: AsChartDrawingProps) =>
  props.type === "columns" ? <LineDrawing {...props} /> : <AsChartBars {...props} />;

const controls = { chart: SalesDrawing };

export const SalesCharts = () => (
  <AsTableRoot url="/api/sales" defaultGrouping={{}} controls={controls} queryRows={false}>
    <AsChart by="soldAt" total="revenue" />
    <AsChart by="country" total="revenue" />
  </AsTableRoot>
);
```

:::

## Everything from you {#own}

`useTableChart()` is `<AsChart>` without its elements. This one has a title, a select for the currency, and all states of its own. It draws with the same `LineDrawing`:

::: vue

```vue
<!-- src/RevenueChart.vue -->
<script setup lang="ts">
import { useAsChartShown, useTableChart } from "@atscript/vue-table";
import { useId } from "vue";
import LineDrawing from "./LineDrawing.vue";

const chart = useTableChart({ by: { field: "soldAt", period: "month" }, total: "revenue" });
const { points, title, type, refs, ref: currency, refLabel } = chart;
const { outdated, error, isEmpty, hasNothing } = chart;
const { shown, show } = useAsChartShown(points);
const id = useId();
</script>

<template>
  <section v-if="!hasNothing">
    <h2 :id="id">{{ title }}</h2>
    <label v-if="refs.length > 1">
      {{ refLabel }}
      <select :value="currency" @change="chart.setRef(($event.target as HTMLSelectElement).value)">
        <option v-for="{ value, text } in refs" :key="value" :value="value">{{ text }}</option>
      </select>
    </label>
    <p v-if="error" role="alert">
      The chart did not load. <button type="button" @click="chart.refresh">Try again</button>
    </p>
    <p v-else-if="isEmpty">No sales in this time.</p>
    <template v-else-if="points.length">
      <p>{{ shown ? `${shown.text}: ${shown.label}` : "Choose a month" }}</p>
      <LineDrawing
        :style="{ height: '18em', opacity: outdated ? 0.6 : 1 }"
        v-bind="{ chart, type, shown, show, labelledby: id }"
      />
    </template>
    <p v-else>Loading…</p>
  </section>
</template>
```

:::

::: react

```tsx
// src/revenue-chart.tsx
import { useAsChartShown, useTableChart } from "@atscript/react-table";
import { useId } from "react";
import { LineDrawing } from "./line-drawing";

export function RevenueChart() {
  const chart = useTableChart({ by: { field: "soldAt", period: "month" }, total: "revenue" });
  const { points, title, type, refs, ref: currency, refLabel, setRef } = chart;
  const { shown, show } = useAsChartShown(points);
  const id = useId();

  function picture() {
    if (chart.error) {
      return (
        <p role="alert">
          The chart did not load. <button onClick={chart.refresh}>Try again</button>
        </p>
      );
    }
    if (chart.isEmpty) return <p>No sales in this time.</p>;
    if (points.length === 0) return <p>Loading…</p>;
    return (
      <>
        <p>{shown ? `${shown.text}: ${shown.label}` : "Choose a month"}</p>
        <div style={{ display: "grid", height: "18em", opacity: chart.outdated ? 0.6 : 1 }}>
          <LineDrawing {...{ chart, type, shown, show, labelledby: id }} />
        </div>
      </>
    );
  }

  if (chart.hasNothing) return null;
  return (
    <section>
      <h2 id={id}>{title}</h2>
      {refs.length > 1 && (
        <label>
          {refLabel}{" "}
          <select value={currency} onChange={(event) => setRef(event.target.value)}>
            {refs.map(({ value, text }) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      )}
      {picture()}
    </section>
  );
}
```

:::

Put it inside `<AsTableRoot>` with a [`grouping`](./totals#grouping), like `<AsChart>`. The options are its props: `by`, `total`, `type`, `limit` and `label`.

**`hasNothing`** is `true` when this user may not see the field or the total. There is never a point then, so leave out the whole chart, with its title. `<AsChart>` does the same.

### What it gives {#points}

**`points`**, in the order to draw them:

| Field                    | What it is                                                                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                    | For your list. It stays with its value when new numbers come                                                                                    |
| `text`                   | `"DE"`, `"March 2026"`, "Others", in the language of the user                                                                                   |
| `value`                  | `"DE"`, `"2026-03-01"`: the first day of the period. `null` for rows without a value, `undefined` for "Others"                                  |
| `label`                  | The amount as a text: `"€20,880.50"`, or "no value"                                                                                             |
| `size`                   | The amount as a number, to draw with. **It can be `null`**: an average of no rows is not zero. To calculate, take `entry.value`                 |
| `entry`                  | The value from the server with its currency: `{ value: "20880.50", refs: { currency: "EUR" } }`. A `decimal` is a text, so that no cent is lost |
| `isChosen`, `canChoose`  | The filter chooses it; a click can set a filter                                                                                                 |
| `isRest`, `isEmptyGroup` | "Others"; the rows without a value                                                                                                              |
| `start`, `share`         | For a drawing in HTML: where the bar begins and how long it is, in percent of the axis. It is right for amounts below zero too                  |

**The rest of the chart:**

| Member                          | What it is                                                                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `period`               | `"Revenue by week"`, `"week"`. The period can be longer than you asked for: [at most 60](./charts#periods)                         |
| `ticks`, `zero`                 | The round numbers of the axis, `{ value, text, place }`. Places are in percent                                                     |
| `choose(point)`, `clear()`      | Sets the filter, or takes it back                                                                                                  |
| `hasChoice`                     | Something is chosen, perhaps a value inside of "Others". Pale the points that are not                                              |
| `refs`, `ref`, `setRef()`       | The currencies or units, `{ value, text }`; the one that shows; another one. **The points have one currency at a time**            |
| `loading`, `outdated`           | Numbers are on their way; the same, and old points are there meanwhile. `loading` is `true` in both cases, so ask `outdated` first |
| `error`, `refresh()`, `isEmpty` | It did not load; ask again; nothing matches                                                                                        |
| `hasNothing`                    | This user may not see the field or the total, or there is no total: leave out the chart                                            |

The whole list is in the reference for [Vue](/api/vue-table-state#usetablechart) and [React](/api/react-table-state#usetablechart).

## Keyboard and screen readers {#accessibility}

`<AsChart>` does this for its own bars. A picture on a canvas has nothing that a key or a screen reader can reach. **So put a list of buttons beside it**, one for each point, as `LineDrawing` does:

- **`useAsChartList()`** gives the attributes and handlers for this list. It is one stop of the Tab key, the arrow keys go through the points, Enter and Space choose.
- **Nobody sees the list, so show where it is.** With `show`, the point with the focus becomes `shown`: make it larger in the picture, and write its name and amount as text.
- **The list needs a name:** `aria-labelledby` with the id of your title.
- **Hide the picture** from screen readers with `aria-hidden`. The list says the same.
- **Color alone is not enough** to tell the chosen point. Change its size or shape too.

**When you draw with HTML**, make the points themselves the buttons, and put `listProps` on the element around them. Then the pointer works as well: the point under it is `shown`, and a finger can slide over narrow columns. In this list, nothing else may have the role `option`.

For the names below columns, `chartNames(points)` picks a few that have room: the first, the last, and some between. `at` is the place in percent, and `rank` says which to leave out first when the chart is narrow: 3, then 2.

A canvas does not follow your CSS either. For a dark mode, read the colors with `getComputedStyle()`, and draw again when the mode changes.

## Next steps

- [Charts](./charts): what ours do, and the limits that yours has too
- [Totals in Your Own Design](./own-totals): cards, and tables with groups that open
- [The State of a Table](./state): other filters from your code
