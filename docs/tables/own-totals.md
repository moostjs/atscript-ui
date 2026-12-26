---
description: Show the totals of a table in your own cards, in a chart where a click sets the filter, or in your own table of groups - with useTableTotals and useTableGroups for Vue and React.
---

# Totals in Your Own Design

The numbers of a [table with totals](./totals) do not need our components. `useTableTotals()` and `useTableGroups()` give you the numbers, ready to show, and you write the elements around them. You still get everything that is hard to write: the queries, one amount for each currency, periods in the time zone of the user, loading, errors, and new numbers after each change of a filter.

| You want                                           | Take                                         |
| -------------------------------------------------- | -------------------------------------------- |
| a number in a card of yours                        | [`useTableTotals()`](#cards)                 |
| a chart                                            | [`useTableTotals({ by })`](#charts)          |
| groups that open, in your own markup               | [`useTableGroups()`](#groups)                |
| our table, but another look of a group or a number | [slots, and functions in React](#parts)      |
| another way to show the rows of a group            | [the control `groupRowsDialog`](#group-rows) |

Both work in a component inside `<AsTableRoot>` with a [`grouping`](./totals#grouping). The empty one, `{}`, is enough. The examples use the type `Sale` of [Totals per Group](./totals#marks).

## Numbers in your own cards {#cards}

::: vue

```vue
<!-- src/SalesCards.vue -->
<script setup lang="ts">
import { useTableTotals } from "@atscript/vue-table";

const { numbers, error, refresh } = useTableTotals({
  totals: [
    { fn: "sum", field: "revenue" },
    { fn: "count", field: "*" },
  ],
});
</script>

<template>
  <p v-if="error" role="alert">
    The totals did not load. <button type="button" @click="refresh">Try again</button>
  </p>
  <section v-for="number in numbers" v-else :key="number.key">
    <h3>{{ number.text }}</h3>
    <p v-if="number.loading">…</p>
    <p v-for="line in number.lines" :key="line.key">{{ line.text }}</p>
  </section>
</template>
```

```vue
<!-- src/SalesPage.vue -->
<script setup lang="ts">
import { AsFilters, AsTableRoot } from "@atscript/vue-table";
import SalesCards from "./SalesCards.vue";
</script>

<template>
  <AsTableRoot url="/api/sales" :grouping="{}" :filter-fields="['country']" block-query>
    <AsFilters />
    <SalesCards />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/sales-cards.tsx
import { AsFilters, AsTableRoot, useTableTotals } from "@atscript/react-table";

export const SalesPage = () => (
  <AsTableRoot url="/api/sales" defaultGrouping={{}} defaultFilterFields={["country"]} blockQuery>
    <AsFilters />
    <SalesCards />
  </AsTableRoot>
);

function SalesCards() {
  const { numbers, error, refresh } = useTableTotals({
    totals: [
      { fn: "sum", field: "revenue" },
      { fn: "count", field: "*" },
    ],
  });
  if (error) {
    return (
      <p role="alert">
        The totals did not load. <button onClick={refresh}>Try again</button>
      </p>
    );
  }
  return numbers.map((number) => (
    <section key={number.key}>
      <h3>{number.text}</h3>
      {number.loading && <p>…</p>}
      {number.lines.map((line) => (
        <p key={line.key}>{line.text}</p>
      ))}
    </section>
  ));
}
```

:::

- **`lines` has one entry for each currency or unit.** `line.text` is ready to show: `€20,880.50`, in the language of the user. The number itself is `line.entry?.value`: a text for a `decimal`, so that no cent is lost.
- Without `totals` you get those of the table, as the user has chosen them.
- After a change of a filter the old numbers stay until the new ones are there. `outdated` is `true` in between: pale them, for example.
- Parts of a page that ask for the same totals share one request.

## A chart that filters {#charts}

With `by` you get one row for each value of a field. This chart is plain HTML. A click on a bar filters the page by this country, and a second click takes the filter away:

::: vue

```vue
<!-- src/CountryChart.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext, useTableTotals, type GroupingTotal } from "@atscript/vue-table";

const parcels: GroupingTotal = { fn: "sum", field: "parcels" };

const { state } = useTableContext();
const { rows, error, refresh } = useTableTotals({
  by: "country",
  totals: [parcels],
  sort: { total: parcels, direction: "desc" },
  limit: 10,
  ownFilter: false, // [!code highlight]
});

const bars = computed(() => {
  const chosen = state.filters.value.country?.[0];
  const all = rows.value.map(({ key, text, value, cells }) => {
    const line = cells[0]?.lines[0];
    const isChosen = value === null ? chosen?.type === "null" : chosen?.value[0] === value;
    return { key, text, value, isChosen, label: line?.text, size: Number(line?.entry?.value ?? 0) };
  });
  const largest = Math.max(1, ...all.map((bar) => bar.size));
  return all.map((bar) => ({ ...bar, width: `${(bar.size / largest) * 100}%` }));
});

function choose({ value, isChosen }: { value: unknown; isChosen: boolean }) {
  if (isChosen) state.removeFieldFilter("country");
  else if (value === null) state.setFieldFilter("country", [{ type: "null", value: [] }]);
  else state.setFieldFilter("country", [{ type: "eq", value: [String(value)] }]);
}
</script>

<template>
  <p v-if="error" role="alert">
    The chart did not load. <button type="button" @click="refresh">Try again</button>
  </p>
  <ul v-else aria-label="Parcels by country">
    <li v-for="bar in bars" :key="bar.key">
      <button type="button" :aria-pressed="bar.isChosen" @click="choose(bar)">
        {{ bar.text }}: {{ bar.label }}
        <span class="bar" :style="{ width: bar.width }" />
      </button>
    </li>
  </ul>
</template>

<style scoped>
button {
  width: 100%;
  text-align: start;
}
.bar {
  display: block;
  height: 0.5em;
  background: currentColor;
}
[aria-pressed="true"] {
  font-weight: bold;
}
</style>
```

:::

::: react

```tsx
// src/country-chart.tsx
import {
  useTableContext,
  useTableState,
  useTableTotals,
  type GroupingTotal,
} from "@atscript/react-table";

const PARCELS: GroupingTotal = { fn: "sum", field: "parcels" };

export function CountryChart() {
  const table = useTableContext();
  const chosen = useTableState((state) => state.filters.country?.[0]);
  const { rows, error, refresh } = useTableTotals({
    by: "country",
    totals: [PARCELS],
    sort: { total: PARCELS, direction: "desc" },
    limit: 10,
    ownFilter: false, // [!code highlight]
  });

  const bars = rows.map(({ key, text, value, cells }) => {
    const line = cells[0]?.lines[0];
    const isChosen = value === null ? chosen?.type === "null" : chosen?.value[0] === value;
    return { key, text, value, isChosen, label: line?.text, size: Number(line?.entry?.value ?? 0) };
  });
  const largest = Math.max(1, ...bars.map((bar) => bar.size));

  function choose({ value, isChosen }: { value: unknown; isChosen: boolean }) {
    if (isChosen) table.removeFieldFilter("country");
    else if (value === null) table.setFieldFilter("country", [{ type: "null", value: [] }]);
    else table.setFieldFilter("country", [{ type: "eq", value: [String(value)] }]);
  }

  if (error) {
    return (
      <p role="alert">
        The chart did not load. <button onClick={refresh}>Try again</button>
      </p>
    );
  }
  return (
    <ul aria-label="Parcels by country">
      {bars.map((bar) => (
        <li key={bar.key}>
          <button
            aria-pressed={bar.isChosen}
            onClick={() => choose(bar)}
            style={{ width: "100%", textAlign: "start", fontWeight: bar.isChosen ? "bold" : "" }}
          >
            {bar.text}: {bar.label}
            <span
              style={{
                display: "block",
                height: "0.5em",
                width: `${(bar.size / largest) * 100}%`,
                background: "currentColor",
              }}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
```

:::

- **`ownFilter: false` keeps the other bars.** The chart then ignores the user's filter on its own field. Without it, a click on Germany would leave a chart with one bar. Filters on other fields count, and so do [those of your page](./forced-scope).
- **Everything else on the page follows**, because the click writes the filter of the table: the numbers, the groups, the filter bar, the address.
- `limit` is 50 if you do not say it, and 100 at most. `more` tells whether there are others.
- `value` is `null` for the rows without a country.

### With a chart library {#chart-library}

`rows` is a plain list. Turn it into what your library wants:

::: vue

```ts fragment
const { rows } = useTableTotals({ by: { field: "soldAt", period: "month" } });

const data = computed(() =>
  rows.value.map((row) => ({
    month: row.value, // "2026-03-01"
    label: row.text, // "March 2026"
    parcels: Number(row.cells[1]?.lines[0]?.entry?.value ?? 0),
  })),
);
```

:::

::: react

```tsx fragment
const { rows } = useTableTotals({ by: { field: "soldAt", period: "month" } });

const data = rows.map((row) => ({
  month: row.value, // "2026-03-01"
  label: row.text, // "March 2026"
  parcels: Number(row.cells[1]?.lines[0]?.entry?.value ?? 0),
}));
```

:::

- **`cells` has one entry for each total**, in the order of `totals`. `cells[1]` above is the second one.
- **Several currencies are several series.** `entry.refs` says which one a line is: `{ currency: "EUR" }`. A line without an `entry` belongs to a currency that this group does not have.
- **A month without sales is missing.** `bucketSeries()` of Atscript DB gives you all months between two, to [fill the gaps](https://db.atscript.dev/api/calendar-buckets#filling-gaps).

## Groups in your own table {#groups}

`useTableGroups()` is `<AsAnalyticalTable>` without its elements. `rows` is a flat list of what can be seen, from the top to the bottom. `level` says how deep a group stands:

::: vue

```vue
<!-- src/SalesGroups.vue -->
<script setup lang="ts">
import { useTableGroups } from "@atscript/vue-table";

const { rows, total, totals, error, message, toggle, loadMore, sortBy, refresh } = useTableGroups();
</script>

<template>
  <p v-if="error" role="alert">
    The groups did not load. <button type="button" @click="refresh()">Try again</button>
  </p>
  <table v-else>
    <thead>
      <tr>
        <th scope="col">Group</th>
        <th v-for="head in totals" :key="head.key" scope="col">
          <button v-if="!head.issue" type="button" @click="sortBy(head.total)">
            {{ head.text }}
          </button>
          <span v-else :title="head.reason">{{ head.text }}</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.key">
        <template v-if="row.kind === 'group'">
          <th scope="row" :style="{ paddingInlineStart: `${row.level * 1.5}em` }">
            <button v-if="row.canOpen" type="button" :aria-expanded="row.open" @click="toggle(row)">
              {{ row.open ? "−" : "+" }} {{ row.text }}
            </button>
            <template v-else>{{ row.text }}</template>
          </th>
          <td v-for="cell in row.cells" :key="cell.key">
            <div v-for="line in cell.lines" :key="line.key">{{ line.text }}</div>
          </td>
        </template>
        <td v-else :colspan="totals.length + 1">
          <button type="button" @click="loadMore(row)">
            {{ row.kind === "more" ? "More groups" : "Not loaded. Try again" }}
          </button>
        </td>
      </tr>
    </tbody>
    <tfoot v-if="total">
      <tr>
        <th scope="row">Total</th>
        <td v-for="cell in total.cells" :key="cell.key">
          <div v-for="line in cell.lines" :key="line.key">{{ line.text }}</div>
        </td>
      </tr>
    </tfoot>
  </table>
  <p role="status">{{ message }}</p>
</template>
```

:::

::: react

```tsx
// src/sales-groups.tsx
import { useTableGroups, type TotalCell } from "@atscript/react-table";

export function SalesGroups() {
  const { rows, total, totals, error, message, toggle, loadMore, sortBy, refresh } =
    useTableGroups();
  if (error) {
    return (
      <p role="alert">
        The groups did not load. <button onClick={() => void refresh()}>Try again</button>
      </p>
    );
  }
  return (
    <>
      <table>
        <thead>
          <tr>
            <th scope="col">Group</th>
            {totals.map((head) => (
              <th key={head.key} scope="col">
                {head.issue ? (
                  <span title={head.reason}>{head.text}</span>
                ) : (
                  <button onClick={() => sortBy(head.total)}>{head.text}</button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            row.kind === "group" ? (
              <tr key={row.key}>
                <th scope="row" style={{ paddingInlineStart: `${row.level * 1.5}em` }}>
                  {row.canOpen ? (
                    <button aria-expanded={row.open} onClick={() => toggle(row)}>
                      {row.open ? "−" : "+"} {row.text}
                    </button>
                  ) : (
                    row.text
                  )}
                </th>
                <Cells cells={row.cells} />
              </tr>
            ) : (
              <tr key={row.key}>
                <td colSpan={totals.length + 1}>
                  <button onClick={() => void loadMore(row)}>
                    {row.kind === "more" ? "More groups" : "Not loaded. Try again"}
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
        {total && (
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <Cells cells={total.cells} />
            </tr>
          </tfoot>
        )}
      </table>
      <p role="status">{message}</p>
    </>
  );
}

const Cells = ({ cells }: { cells: TotalCell[] }) =>
  cells.map((cell) => (
    <td key={cell.key}>
      {cell.lines.map((line) => (
        <div key={line.key}>{line.text}</div>
      ))}
    </td>
  ));
```

:::

- **Three kinds of rows:** a `"group"`, a row `"more"` when a level has more groups than are loaded, and a row `"failed"` when a level did not load. `loadMore(row)` is for the last two.
- A level is loaded when its group is opened. `row.loading` is `true` meanwhile.
- **`issue` says that a total cannot be sorted by**, because it has several currencies or units. `reason` says it in words.
- `openAll()`, `closeAll()`, `pageSize` and all others are in the reference for [Vue](/api/vue-table-state#usetablegroups) and [React](/api/react-table-state#usetablegroups).

### Choose the groups {#choose}

What the table is grouped by is a part of [its state](./state), as the filters are. Write a new value, and all parts follow:

::: vue

```vue
<!-- src/GroupBy.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { grouping, dimensions } = useTableContext().state;

function groupBy(event: Event) {
  if (!grouping.value) return;
  const field = (event.target as HTMLSelectElement).value;
  grouping.value = { ...grouping.value, by: [{ field }] };
}
</script>

<template>
  <select aria-label="Group by" :value="grouping?.by[0]?.field" @change="groupBy">
    <option v-for="column in dimensions" :key="column.path" :value="column.path">
      {{ column.label }}
    </option>
  </select>
</template>
```

`dimensions` has the columns to group by, and `measures` those with a total.

:::

::: react

```tsx
// src/group-by.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function GroupBy() {
  const table = useTableContext();
  const grouping = useTableState((state) => state.grouping);
  const dimensions = useTableState((state) => state.dimensions);
  if (!grouping) return null;
  return (
    <select
      aria-label="Group by"
      value={grouping.by[0]?.field}
      onChange={(event) =>
        table.set({ grouping: { ...grouping, by: [{ field: event.target.value }] } })
      }
    >
      {dimensions.map((column) => (
        <option key={column.path} value={column.path}>
          {column.label}
        </option>
      ))}
    </select>
  );
}
```

`dimensions` has the columns to group by, and `measures` those with a total. [`useAsGroupingBar()`](/api/react-table-state#useasgroupingbar) does all that our bar does, with chips to move and the menu of the totals.

:::

`grouping` is `null` until the table knows its columns.

## Parts of our table {#parts}

To change only how a group or a number looks, keep our components:

::: vue

| Slot                              | Replaces                                                                  | Gets                                                 |
| --------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| `#group`                          | the name of a group                                                       | `row`, `text`                                        |
| `#total`                          | one number: a cell has one for each currency                              | `row`, `total`, `column`, `entry`, `text`            |
| `#rows`                           | the first cell of a group at the last level, with the button for its rows | `row`, `text`, `filter`, `open()`                    |
| `#empty`                          | the text when nothing matches                                             | as in [`<AsTable>`](./customization#around-the-rows) |
| the default slot of `<AsNumbers>` | one of the numbers, with its label                                        | `label`, `fn`, `lines`, `loading`, `total`, `column` |

```vue
<!-- src/SalesTable.vue -->
<script setup lang="ts">
import { AsAnalyticalTable, AsNumbers } from "@atscript/vue-table";

const NAMES: Record<string, string> = { DE: "Germany", FR: "France" };
</script>

<template>
  <AsNumbers v-slot="{ label, fn, lines }">
    <dt>{{ label }} {{ fn }}</dt>
    <dd v-for="line in lines" :key="line.key">{{ line.text }}</dd>
  </AsNumbers>
  <AsAnalyticalTable>
    <template #group="{ row, text }">{{ NAMES[String(row.value)] ?? text }}</template>
    <template #total="{ row, text }">
      <em v-if="row === null">{{ text }}</em>
      <template v-else>{{ text }}</template>
    </template>
  </AsAnalyticalTable>
</template>
```

:::

::: react

| Prop                        | Replaces                                                                  | Gets                                                 |
| --------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| `renderGroup`               | the name of a group                                                       | `row`, `text`                                        |
| `renderTotal`               | one number: a cell has one for each currency                              | `row`, `total`, `column`, `entry`, `text`            |
| `renderRows`                | the first cell of a group at the last level, with the button for its rows | `row`, `text`, `filter`, `open()`                    |
| `renderEmpty`               | the text when nothing matches                                             | as in [`<AsTable>`](./customization#around-the-rows) |
| `children` of `<AsNumbers>` | one of the numbers, with its label                                        | `label`, `fn`, `lines`, `loading`, `total`, `column` |

```tsx
// src/sales-table.tsx
import { AsAnalyticalTable, AsNumbers } from "@atscript/react-table";

const NAMES: Record<string, string> = { DE: "Germany", FR: "France" };

export const SalesTable = () => (
  <>
    <AsNumbers>
      {({ label, fn, lines }) => (
        <>
          <dt>
            {label} {fn}
          </dt>
          {lines.map((line) => (
            <dd key={line.key}>{line.text}</dd>
          ))}
        </>
      )}
    </AsNumbers>
    <AsAnalyticalTable
      renderGroup={({ row, text }) => NAMES[String(row.value)] ?? text}
      renderTotal={({ row, text }) => (row === null ? <em>{text}</em> : text)}
    />
  </>
);
```

:::

- `row` is `null` in the line "Total".
- `<AsNumbers>` is a `<dl>`, so put a `<dt>` and a `<dd>` into it.

## The rows of a group {#group-rows}

A group of the last level opens a dialog with its rows. To show them in another place, turn the dialog off and listen:

::: vue

```vue
<!-- src/SalesWithRows.vue -->
<script setup lang="ts">
import { shallowRef } from "vue";
import {
  AsAnalyticalTable,
  AsTable,
  AsTableRoot,
  type GroupRow,
  type SelectionQuery,
} from "@atscript/vue-table";

const opened = shallowRef<{ row: GroupRow; filter: SelectionQuery }>();
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{ by: ['country'] }"
    :controls="{ groupRowsDialog: null }"
    block-query
  >
    <AsAnalyticalTable @open-rows="(row, filter) => (opened = { row, filter })" />
  </AsTableRoot>
  <section v-if="opened">
    <h2>{{ opened.row.pathText }}</h2>
    <AsTableRoot
      :key="opened.row.key"
      url="/api/sales"
      :force-filters="opened.filter.filter"
      :search-term="opened.filter.search"
    >
      <AsTable />
    </AsTableRoot>
  </section>
</template>
```

**Take over both, the filter and the search text.** Without the search the rows would not match the numbers.

A dialog of yours goes into `controls` as `groupRowsDialog`. Unlike the [other dialogs](./own-dialogs) it gets props: `row`, `filter` and `open`, and it emits `update:open`. Call the function in its prop `onCloseAutoFocus` with the event of your dialog when it closes, if it has one: it puts the focus back on the group.

:::

::: react

```tsx
// src/sales-with-rows.tsx
import { useState } from "react";
import {
  AsAnalyticalTable,
  AsTable,
  AsTableRoot,
  useAsGroupRowsTable,
  type GroupRow,
  type SelectionQuery,
} from "@atscript/react-table";

export function SalesWithRows() {
  const [opened, setOpened] = useState<{ row: GroupRow; filter: SelectionQuery }>();
  return (
    <AsTableRoot
      url="/api/sales"
      defaultGrouping={{ by: ["country"] }}
      controls={{ groupRowsDialog: null }}
      blockQuery
    >
      <AsAnalyticalTable onOpenRows={(row, filter) => setOpened({ row, filter })} />
      {opened && <Rows key={opened.row.key} {...opened} />}
    </AsTableRoot>
  );
}

function Rows({ row, filter }: { row: GroupRow; filter: SelectionQuery }) {
  const table = useAsGroupRowsTable(filter);
  return (
    <section>
      <h2>{row.pathText}</h2>
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    </section>
  );
}
```

`useAsGroupRowsTable` makes a table with the rows of the group. It takes the address, the columns and the sorting from the table around it, and the search too, so the rows match the numbers.

A dialog of yours goes into `controls` as `groupRowsDialog`. Unlike the [other dialogs](./own-dialogs) it gets props: `row`, `filter`, `open` and `onOpenChange`, and `onCloseAutoFocus` to put the focus back on the group.

:::

In your own table of groups, `filterOf(row)` of `useTableGroups()` gives the same filter, for a group of any level.

## The tab in the settings {#settings-tab}

`groupingConfig` in `controls` replaces what the tab "Groups" of the [settings](./config-dialog#the-settings) shows. It works on a copy, so that "Cancel" changes nothing. This one has a checkbox for each field:

::: vue

```vue
<!-- src/GroupsTab.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext, type TableGrouping } from "@atscript/vue-table";

const model = defineModel<TableGrouping>({ required: true });
defineModel<"by" | "totals">("part");
const { dimensions } = useTableContext().state;

const fields = computed({
  get: () => model.value.by.map(({ field }) => field),
  set: (paths) => {
    const before = new Map(model.value.by.map((level) => [level.field, level]));
    model.value = { ...model.value, by: paths.map((field) => before.get(field) ?? { field }) };
  },
});
</script>

<template>
  <label v-for="column in dimensions" :key="column.path">
    <input v-model="fields" type="checkbox" :value="column.path" /> {{ column.label }}
  </label>
</template>
```

`part` is for a tab with two parts, `"by"` and `"totals"`, as ours has: it says which one is shown, and the text below the tabs goes by it. Declare it also if you do not use it, as above, or Vue warns.

:::

::: react

```tsx
// src/groups-tab.tsx
import { useTableState, type AsGroupingConfigProps } from "@atscript/react-table";

export function GroupsTab({ value, onChange }: AsGroupingConfigProps) {
  const dimensions = useTableState((state) => state.dimensions);

  function toggle(field: string, isOn: boolean) {
    const others = value.by.filter((level) => level.field !== field);
    onChange({ ...value, by: isOn ? [...others, { field }] : others });
  }

  return dimensions.map(({ path, label }) => (
    <label key={path}>
      <input
        type="checkbox"
        checked={value.by.some((level) => level.field === path)}
        onChange={(event) => toggle(path, event.target.checked)}
      />
      {label}
    </label>
  ));
}
```

`part` and `onPartChange` are for a tab with two parts, `"by"` and `"totals"`, as ours has. The text below the tabs goes by it. [`useAsGroupingConfig()`](/api/react-table-state#useasgroupingconfig) gives the two lists of our tab.

:::

## Next steps

- [Totals per Group](./totals): marks, currencies, periods and limits
- [The State of a Table](./state): change the filters from your code
- [Your Own Table UI](./own-ui): the same for the rows
