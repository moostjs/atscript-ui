---
description: Use any chart library, such as Chart.js, or your own drawing with the data and filters of a table - useTableChart for Vue and React gives points, axis, trend, currencies, loading and the click that filters.
---

# Your Own Chart

Our [charts](./charts) are small on purpose. All that is hard about them is apart from the drawing, and yours to use: the queries, the months without rows, "Others", one currency at a time, the trend, the texts, and the click that sets the filter.

**When is a chart library worth it?** Not for bars, a line or a donut: ours have those, and add no library to your page. Take one for a picture that we do not draw, such as stacked bars, a map, or the years as lines over each other. The last one is the example here.

| You want                                                             | Take                                                |
| -------------------------------------------------------------------- | --------------------------------------------------- |
| other colors, another height, another title                          | [our charts](./charts#colors)                       |
| buttons of yours beside the title, or no frame                       | [our charts](./charts#tools)                        |
| another drawing, with our title, currency switch, loading and errors | [the drawing of `<AsChart>`](#drawing)              |
| every element from you                                               | [`useTableChart()`](#own)                           |
| a line or a ring in an SVG of your own                               | [the shapes](#shapes)                               |
| several totals in one picture                                        | [`useTableTotals({ by })`](./own-totals#by-a-field) |

The examples use the type `Sale` of [Charts](./charts#marks), and draw with [Chart.js](https://www.chartjs.org). Any other library works in the same way.

## Another drawing {#drawing}

Is this summer better than the last one? A line over all months does not show it well. Here each year is a line of its own, from January to December. `<AsChart>` gives your component the chart, and keeps the rest: title, switch, loading, errors and "no data".

::: vue

```vue fragment
<!-- src/YearsDrawing.vue -->
<script setup lang="ts">
import { useAsChartList, type AsChartDrawingProps, type ChartPoint } from "@atscript/vue-table";
import { Chart } from "chart.js/auto";
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";

const props = defineProps<AsChartDrawingProps>();
const { points, ticks, choose } = props.chart;

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(2000, month).toLocaleDateString(undefined, { month: "short" }),
);
/** The newest year, the one before, and older ones. */
const COLORS = ["#2563eb", "#f59e0b", "#64748b", "#94a3b8", "#b6c2d1", "#cbd5e1"];

/** The points of each year, the newest first: twelve places, one for each month. */
const years = computed(() => {
  const all = new Map<string, (ChartPoint | undefined)[]>();
  for (const point of points.value) {
    if (point.isEmptyGroup) continue; // sales without a date
    const [year, month] = String(point.value).split("-") as [string, string]; // "2026-03-01"
    if (!all.has(year)) all.set(year, Array.from({ length: 12 }));
    all.get(year)![Number(month) - 1] = point;
  }
  return [...all].reverse();
});

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let picture: Chart<"line", (number | null)[]> | undefined;

function draw() {
  if (!picture) return;
  const axis = ticks.value;
  picture.data = {
    labels: MONTHS,
    datasets: years.value.map(([year, months], ago) => ({
      label: year,
      data: months.map((point) => point?.size ?? null),
      borderColor: COLORS[ago],
      backgroundColor: COLORS[ago],
      pointRadius: months.map((point) =>
        point && (point.isChosen || point.key === props.shown?.key) ? 7 : 3,
      ),
    })),
  };
  picture.options = {
    animation: false,
    maintainAspectRatio: false,
    events: [], // the template has them
    scales: {
      y: {
        afterBuildTicks: (scale) => (scale.ticks = axis.map(({ value }) => ({ value }))),
        ticks: { callback: (value) => axis.find((tick) => tick.value === value)?.text },
      },
    },
  };
  picture.update();
}

/** The month next to the pointer. */
function pointAt(event: Event) {
  const [hit] = picture!.getElementsAtEventForMode(event, "nearest", { intersect: false }, true);
  return (hit && years.value[hit.datasetIndex]?.[1][hit.index]) ?? null;
}

function onClick(event: Event) {
  const point = pointAt(event);
  if (point) choose(point); // [!code highlight]
}

onMounted(() => {
  picture = new Chart(canvas.value!, { type: "line", data: { datasets: [] } });
  draw();
});
watch([years, ticks, () => props.shown], draw);
onBeforeUnmount(() => picture?.destroy());

// For the keyboard and for screen readers: see below.
const { listProps, getOptionProps } = useAsChartList({
  list: useTemplateRef("list"),
  chart: props.chart,
  show: props.show,
});
</script>

<template>
  <div class="years-drawing">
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
.years-drawing {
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
import { AsChart, AsChartColumns, AsTableRoot } from "@atscript/vue-table";
import YearsDrawing from "./YearsDrawing.vue";
</script>

<template>
  <AsTableRoot url="/api/sales" :grouping="{}" :query-rows="false">
    <AsChart v-slot="drawing" :by="{ field: 'soldAt', period: 'month' }" total="revenue">
      <YearsDrawing v-if="drawing.chart.period.value === 'month'" v-bind="drawing" />
      <AsChartColumns v-else v-bind="drawing" />
    </AsChart>
  </AsTableRoot>
</template>
```

:::

::: react

```tsx fragment
// src/years-drawing.tsx
import { useAsChartList, type AsChartDrawingProps, type ChartPoint } from "@atscript/react-table";
import { Chart } from "chart.js/auto";
import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import "./years-drawing.css";

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(2000, month).toLocaleDateString(undefined, { month: "short" }),
);
/** The newest year, the one before, and older ones. */
const COLORS = ["#2563eb", "#f59e0b", "#64748b", "#94a3b8", "#b6c2d1", "#cbd5e1"];

/** The points of each year, the newest first: twelve places, one for each month. */
function yearsOf(points: readonly ChartPoint[]) {
  const all = new Map<string, (ChartPoint | undefined)[]>();
  for (const point of points) {
    if (point.isEmptyGroup) continue; // sales without a date
    const [year, month] = String(point.value).split("-") as [string, string]; // "2026-03-01"
    if (!all.has(year)) all.set(year, Array.from({ length: 12 }));
    all.get(year)![Number(month) - 1] = point;
  }
  return [...all].reverse();
}

export function YearsDrawing({ chart, labelledby, shown, show }: AsChartDrawingProps) {
  const { points, ticks, choose } = chart;
  const years = useMemo(() => yearsOf(points), [points]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Chart<"line", (number | null)[]>>(null);

  useEffect(() => {
    const picture = new Chart(canvas.current!, { type: "line", data: { datasets: [] } });
    drawn.current = picture as Chart<"line", (number | null)[]>;
    return () => picture.destroy();
  }, []);

  useEffect(() => {
    const picture = drawn.current!;
    picture.data = {
      labels: MONTHS,
      datasets: years.map(([year, months], ago) => ({
        label: year,
        data: months.map((point) => point?.size ?? null),
        borderColor: COLORS[ago],
        backgroundColor: COLORS[ago],
        pointRadius: months.map((point) =>
          point && (point.isChosen || point.key === shown?.key) ? 7 : 3,
        ),
      })),
    };
    picture.options = {
      animation: false,
      maintainAspectRatio: false,
      events: [], // the canvas below has them
      scales: {
        y: {
          afterBuildTicks: (scale) => (scale.ticks = ticks.map(({ value }) => ({ value }))),
          ticks: { callback: (value) => ticks.find((tick) => tick.value === value)?.text },
        },
      },
    };
    picture.update();
  }, [years, ticks, shown]);

  /** The month next to the pointer. */
  function pointAt({ nativeEvent }: MouseEvent) {
    const [hit] = drawn.current!.getElementsAtEventForMode(
      nativeEvent,
      "nearest",
      { intersect: false },
      true,
    );
    return (hit && years[hit.datasetIndex]?.[1][hit.index]) ?? null;
  }

  function onClick(event: MouseEvent) {
    const point = pointAt(event);
    if (point) choose(point); // [!code highlight]
  }

  // For the keyboard and for screen readers: see below.
  const { listProps, getOptionProps } = useAsChartList({ chart, show });
  return (
    <div className="years-drawing">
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
/* src/years-drawing.css */
.years-drawing {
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
import { AsChart, AsChartColumns, AsTableRoot } from "@atscript/react-table";
import { YearsDrawing } from "./years-drawing";

const MONTHLY = { field: "soldAt", period: "month" } as const;

export const SalesPage = () => (
  <AsTableRoot url="/api/sales" defaultGrouping={{}} queryRows={false}>
    <AsChart by={MONTHLY} total="revenue">
      {(drawing) =>
        drawing.chart.period === "month" ? (
          <YearsDrawing {...drawing} />
        ) : (
          <AsChartColumns {...drawing} />
        )
      }
    </AsChart>
  </AsTableRoot>
);
```

:::

- **`choose(point)` is the way back.** It writes the filter of the field, and takes it away when the point is chosen already. The new points come with `isChosen`. A click on "Others" does nothing.
- **`show(point)`** lets the head name a point: "March 2026: €6,900.00". `shown` is this point, else the chosen one. So you need no tooltip.
- **The drawing is 18em high**, or as high as [`--as-chart-height`](./charts#size) says. Let it fill its box.
- **`ticks` are round numbers with short texts**, `€1.2M`. Bars, a donut and a pie have none.
- **With `trend`** the head writes the text of the [trend](./charts#trend). The line itself is yours to draw, from `chart.trend`. Put `trendId` on your list as `aria-describedby`, so that a screen reader reads that text.
- **Ask for the period.** A chart has [at most 60 periods](./charts#periods), so sales of more than five years come by quarter. Here our columns show those.

### For all charts

`chart` in the [`controls`](./customization#controls-map-controls) of the table is the drawing of every `<AsChart>` in it, whatever its `type`. Ours can take a part of the work. This one draws each `type="line"` by years, and leaves the rest to our drawings:

::: vue

```vue
<!-- src/SalesDrawing.vue -->
<script setup lang="ts">
import {
  AsChartBars,
  AsChartColumns,
  AsChartLine,
  AsChartPie,
  type AsChartDrawingProps,
} from "@atscript/vue-table";
import YearsDrawing from "./YearsDrawing.vue";

const OURS = {
  bars: AsChartBars,
  columns: AsChartColumns,
  line: AsChartLine,
  donut: AsChartPie,
  pie: AsChartPie,
};
const props = defineProps<AsChartDrawingProps>();
const { period } = props.chart;
</script>

<template>
  <YearsDrawing v-if="type === 'line' && period === 'month'" v-bind="props" />
  <component :is="OURS[type]" v-else v-bind="props" />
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
    <AsChart by="soldAt" total="revenue" type="line" />
    <AsChart by="country" total="revenue" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-charts.tsx
import {
  AsChart,
  AsChartBars,
  AsChartColumns,
  AsChartLine,
  AsChartPie,
  AsTableRoot,
  type AsChartDrawingProps,
} from "@atscript/react-table";
import { YearsDrawing } from "./years-drawing";

const OURS = {
  bars: AsChartBars,
  columns: AsChartColumns,
  line: AsChartLine,
  donut: AsChartPie,
  pie: AsChartPie,
};

function SalesDrawing(props: AsChartDrawingProps) {
  const isByYears = props.type === "line" && props.chart.period === "month";
  const Drawing = isByYears ? YearsDrawing : OURS[props.type];
  return <Drawing {...props} />;
}

const controls = { chart: SalesDrawing };

export const SalesCharts = () => (
  <AsTableRoot url="/api/sales" defaultGrouping={{}} controls={controls} queryRows={false}>
    <AsChart by="soldAt" total="revenue" type="line" />
    <AsChart by="country" total="revenue" />
  </AsTableRoot>
);
```

:::

## Everything from you {#own}

`useTableChart()` is `<AsChart>` without its elements. This one has a title, a select for the currency, and all states of its own. It draws with the same `YearsDrawing`:

::: vue

```vue
<!-- src/RevenueChart.vue -->
<script setup lang="ts">
import { AsChartColumns, useAsChartShown, useTableChart } from "@atscript/vue-table";
import { useId } from "vue";
import YearsDrawing from "./YearsDrawing.vue";

const chart = useTableChart({ by: { field: "soldAt", period: "month" }, total: "revenue" });
const { points, title, type, refs, ref: currency, refLabel } = chart;
const { period, outdated, error, isEmpty, hasNothing } = chart;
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
      <component
        :is="period === 'month' ? YearsDrawing : AsChartColumns"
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
import { AsChartColumns, useAsChartShown, useTableChart } from "@atscript/react-table";
import { useId } from "react";
import { YearsDrawing } from "./years-drawing";

export function RevenueChart() {
  const chart = useTableChart({ by: { field: "soldAt", period: "month" }, total: "revenue" });
  const { points, title, type, refs, ref: currency, refLabel, setRef } = chart;
  const { shown, show } = useAsChartShown(points);
  const id = useId();
  const Drawing = chart.period === "month" ? YearsDrawing : AsChartColumns;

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
          <Drawing {...{ chart, type, shown, show, labelledby: id }} />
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

Put it inside `<AsTableRoot>` with a [`grouping`](./totals#grouping), like `<AsChart>`. The options are its props: `by`, `total`, `sort`, `type`, `trend`, `limit` and `label`. For a chart like ours in a frame of yours, give the same props to `AsChartLine`, `AsChartPie`, `AsChartColumns` or `AsChartBars`.

**`hasNothing`** is `true` when this user may not see the field or the total. There is never a point then, so leave out the whole chart, with its title. `<AsChart>` does the same.

### What it gives {#points}

**`points`**, in the order to draw them:

| Field                    | What it is                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                    | For your list. It stays with its value when new numbers come                                                                                         |
| `text`                   | `"DE"`, `"March 2026"`, "Others", in the language of the user                                                                                        |
| `value`                  | `"DE"`, `"2026-03-01"`: the first day of the period. `null` for rows without a value, `undefined` for "Others"                                       |
| `label`                  | The amount as a text: `"€20,880.50"`, or "no value"                                                                                                  |
| `size`                   | The amount as a number, to draw with. **It can be `null`**: an average of no rows is not zero. To calculate, take `entry.value`                      |
| `entry`                  | The value from the server with its currency: `{ value: "20880.50", refs: { currency: "EUR" } }`. A `decimal` is a text, so that no cent is lost      |
| `isChosen`, `canChoose`  | The filter chooses it; a click can set a filter                                                                                                      |
| `isRest`, `isEmptyGroup` | "Others"; the rows without a value                                                                                                                   |
| `isNoPeriod`             | With [months that are a text](./charts#text-periods): a value that is no month. It stands behind them, so lead no line to it                         |
| `start`, `share`         | For a drawing in HTML: where the bar begins and how long it is, in percent of the axis. It is right for amounts below zero too                       |
| `part`, `partText`       | Its percent of the whole, `43.81`, and the text, `"44%"`. `null` and `""` where the points do not add up to a whole: averages, or amounts below zero |

**The rest of the chart:**

| Member                                               | What it is                                                                                                                                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `period`                                    | `"Revenue by week"`, `"week"`. The period can be longer than you asked for: [at most 60](./charts#periods)                                                                                                     |
| `more`, `moreText`                                   | There are older months, or [values before the first one](./charts#sort): `true`, and "only the last 12" to write beside the title                                                                              |
| `type`                                               | How to draw it. It can be [another one than you asked for](./charts#types), so take this one                                                                                                                   |
| `trend`                                              | With the option `trend`: `{ from, to, perStep, label }`, the [straight line](./charts#trend) and its text. `undefined` when there is none                                                                      |
| `whole`                                              | All points together, with "Others": `{ value, label }`. `undefined` where they do not add up                                                                                                                   |
| `ticks`, `zero`                                      | The round numbers of the axis, `{ value, text, place }`. Places are in percent                                                                                                                                 |
| `choose(point)`, `clear()`                           | Sets the filter, or takes it back                                                                                                                                                                              |
| `hasChoice`                                          | Something is chosen, perhaps a value inside of "Others". Pale the points that are not                                                                                                                          |
| `refs`, `ref`, `setRef()`                            | The currencies or units, `{ value, text }`; the one that shows; another one. **The points have one currency at a time**. With [KPI tiles](./kpis#currencies) in the table `refs` is empty, and `ref` is theirs |
| `loading`, `outdated`                                | Numbers are on their way; the same, and old points are there meanwhile. `loading` is `true` in both cases, so ask `outdated` first                                                                             |
| `error`, `refresh()`, `isEmpty`                      | It did not load; ask again; nothing matches                                                                                                                                                                    |
| `hasNothing`                                         | This user may not see the field or the total, or there is no total: leave out the chart                                                                                                                        |
| `byChoices`, `totalChoices`, `setBy()`, `setTotal()` | What the user can [choose](#choices), and the two functions for it                                                                                                                                             |

The whole list is in the reference for [Vue](/api/vue-table-state#usetablechart) and [React](/api/react-table-state#usetablechart).

### Choices of the user {#choices}

With the options `byChoices` and `totalChoices` the user can [choose another field or total](./charts#choices). `useTableChart()` gives what your menu needs, without the fields this user may not see:

::: vue

```vue
<!-- src/ChartBy.vue -->
<script setup lang="ts">
import { useTableChart } from "@atscript/vue-table";

const { title, byChoices, setBy } = useTableChart({
  name: "main",
  byChoices: [{ field: "soldAt", period: "month" }, "country"],
  total: "revenue",
});
</script>

<template>
  <h2>{{ title }}</h2>
  <button
    v-for="{ key, label, period, isChosen } of byChoices"
    :key="key"
    type="button"
    :aria-pressed="isChosen"
    @click="setBy(key)"
  >
    {{ label }} {{ period }}
  </button>
</template>
```

:::

::: react

```tsx
// src/chart-by.tsx
import { useTableChart, type ChartByChoice } from "@atscript/react-table";

const BY: ChartByChoice[] = [{ field: "soldAt", period: "month" }, "country"];

export function ChartBy() {
  const { title, byChoices, setBy } = useTableChart({
    name: "main",
    byChoices: BY,
    total: "revenue",
  });
  return (
    <>
      <h2>{title}</h2>
      {byChoices.map(({ key, label, period, isChosen }) => (
        <button key={key} type="button" aria-pressed={isChosen} onClick={() => setBy(key)}>
          {label} {period}
        </button>
      ))}
    </>
  );
}
```

:::

`setBy()` and `setTotal()` take the `key` of a choice, and do nothing for any other. The options `onByChange` and `onTotalChange` tell your page of a choice; together with `by` or `total` your page [holds it](./charts#held-choice).

## The shapes of a line and a ring {#shapes}

For an SVG of your own you need no mathematics either. [`chartLine()` and `chartSlices()`](/api/ui-table#chartline) turn `points` into paths for `viewBox="0 0 100 100"`. Here is a small line with its trend, for a card:

::: vue

```vue
<!-- src/SmallLine.vue -->
<script setup lang="ts">
import { chartLine, useTableChart } from "@atscript/vue-table";
import { computed } from "vue";

const { points, trend, title } = useTableChart({
  by: "soldAt",
  total: "revenue",
  type: "line",
  trend: true,
});
const line = computed(() => chartLine(points.value));
</script>

<template>
  <figure v-if="points.length" class="small-line">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path :d="line.path" />
      <path
        v-if="trend"
        stroke-dasharray="4"
        :d="`M${trend.from.x} ${trend.from.y}L${trend.to.x} ${trend.to.y}`"
      />
    </svg>
    <figcaption>{{ title }}. {{ trend?.label }}</figcaption>
  </figure>
</template>

<style>
.small-line svg {
  width: 100%;
  height: 4em;
}
.small-line path {
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
</style>
```

:::

::: react

```tsx
// src/small-line.tsx
import { chartLine, useTableChart } from "@atscript/react-table";
import "./small-line.css";

export function SmallLine() {
  const { points, trend, title } = useTableChart({
    by: "soldAt",
    total: "revenue",
    type: "line",
    trend: true,
  });
  if (points.length === 0) return null;
  return (
    <figure className="small-line">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={chartLine(points).path} />
        {trend && (
          <path
            strokeDasharray="4"
            d={`M${trend.from.x} ${trend.from.y}L${trend.to.x} ${trend.to.y}`}
          />
        )}
      </svg>
      <figcaption>
        {title}. {trend?.label}
      </figcaption>
    </figure>
  );
}
```

```css
/* src/small-line.css */
.small-line svg {
  width: 100%;
  height: 4em;
}
.small-line path {
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
```

:::

- **`chartLine(points)`** also has `dots`, the place of each point. Draw them as HTML elements over the SVG: in one that is stretched like this, circles become ovals. `isSingle` marks a point between two gaps, which no line shows.
- **`chartSlices(points)`** gives the slices of a pie, `chartSlices(points, 0.6)` those of a ring whose hole has 60% of the radius. A third number leaves room between them: `chartSlices(points, 0.6, 1.2)`. Each has a `path` and the `key` of its point.
- **To click slices**, put this `key` on each path as `data-key`, and the three handlers for slices of `useAsChartList()` on the `<svg>`: see the reference for [Vue](/api/vue-table-state#useaschartlist) and [React](/api/react-table-state#useaschartlist). The list with the names stays: it is the legend.
- This card shows one currency too, the one that most rows have. Show a switch with `refs`, or name the currency.

## Keyboard and screen readers {#accessibility}

`<AsChart>` does this for its own bars. A picture on a canvas has nothing that a key or a screen reader can reach. **So put a list of buttons beside it**, one for each point, as `YearsDrawing` does:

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
