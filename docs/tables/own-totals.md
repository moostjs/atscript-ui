---
description: Show the totals of a table in your own cards and lists, or in your own table of groups that open - with useTableTotals and useTableGroups for Vue and React.
---

# Totals in Your Own Design

Cards, lists and tables of your own, with the numbers of a [table with totals](./totals). You write the elements. `useTableTotals()` and `useTableGroups()` give you the numbers as finished texts, and do the hard part: the queries, one amount for each currency, periods in the time zone of the user, loading, errors, and new numbers after each change of a filter.

| You want                                           | Take                                    |
| -------------------------------------------------- | --------------------------------------- |
| a number in a card of yours                        | [`useTableTotals()`](#cards)            |
| a chart                                            | [Your Own Chart](./own-charts)          |
| the best five countries, several totals for each   | [`useTableTotals({ by })`](#by-a-field) |
| groups that open, in your own markup               | [`useTableGroups()`](#groups)           |
| a bar of yours to choose the groups                | [`useAsGroupingBar()`](#choose)         |
| our table, but another look of a group or a number | [slots, and functions in React](#parts) |
| the rows of a group in a place of yours            | [`useAsGroupRowsTable()`](#group-rows)  |

They work in a component inside `<AsTableRoot>` with a [`grouping`](./totals#grouping). The empty one, `{}`, is enough. The examples use the type `Sale` of [Totals per Group](./totals#marks).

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
  <AsTableRoot url="/api/sales" :grouping="{}" :filter-fields="['country']" :query-rows="false">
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
  <AsTableRoot
    url="/api/sales"
    defaultGrouping={{}}
    defaultFilterFields={["country"]}
    queryRows={false}
  >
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
- **Keep the room**, so that nothing jumps when a filter leaves fewer currencies: see [below](#keep-room).
- Parts of a page that ask for the same totals share one request.

### Keep the room {#keep-room}

With one currency left, a card with four lines would shrink, and all below it would move. A shorter amount makes it narrower too, and cards side by side can wrap in another way. Each number says what to keep room for: `lineCount` lines, and the width of the texts in `roomLines`, the longest one of each currency.

::: vue

```vue fragment
<div
  class="sales-number"
  :data-room="number.roomLines.join('\n')"
  :style="{ '--lines': number.lineCount }"
>
  <p v-for="line in number.lines" :key="line.key">{{ line.text }}</p>
</div>
```

:::

::: react

```tsx fragment
<div
  className="sales-number"
  data-room={number.roomLines.join("\n")}
  style={{ "--lines": number.lineCount } as CSSProperties}
>
  {number.lines.map((line) => (
    <p key={line.key}>{line.text}</p>
  ))}
</div>
```

:::

```css
.sales-number {
  min-height: calc(var(--lines) * 1lh);
}
/* as wide as the longest text, but not seen and not read out */
.sales-number::after {
  content: attr(data-room);
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  white-space: pre;
}
```

## One row for each value {#by-a-field}

With `by` you get a row for each value of a field, for a list such as the five best countries. Each row has all the totals that you ask for:

::: vue

```vue
<!-- src/TopCountries.vue -->
<script setup lang="ts">
import { useTableTotals, type GroupingTotal } from "@atscript/vue-table";

const parcels: GroupingTotal = { fn: "sum", field: "parcels" };
const { rows, error, refresh } = useTableTotals({
  by: "country",
  totals: [parcels, { fn: "sum", field: "revenue" }],
  sort: { total: parcels, direction: "desc" },
  limit: 5,
});
</script>

<template>
  <p v-if="error" role="alert">
    The list did not load. <button type="button" @click="refresh">Try again</button>
  </p>
  <ol v-else>
    <li v-for="row in rows" :key="row.key">
      {{ row.text }}: {{ row.cells[0]?.lines[0]?.text }} parcels,
      <span v-for="line in row.cells[1]?.lines" :key="line.key">{{ line.text }}&nbsp;</span>
    </li>
  </ol>
</template>
```

:::

::: react

```tsx
// src/top-countries.tsx
import { useTableTotals, type GroupingTotal } from "@atscript/react-table";

const PARCELS: GroupingTotal = { fn: "sum", field: "parcels" };

export function TopCountries() {
  const { rows, error, refresh } = useTableTotals({
    by: "country",
    totals: [PARCELS, { fn: "sum", field: "revenue" }],
    sort: { total: PARCELS, direction: "desc" },
    limit: 5,
  });
  if (error) {
    return (
      <p role="alert">
        The list did not load. <button onClick={refresh}>Try again</button>
      </p>
    );
  }
  return (
    <ol>
      {rows.map(({ key, text, cells }) => (
        <li key={key}>
          {text}: {cells[0]?.lines[0]?.text} parcels,{" "}
          {cells[1]?.lines.map((line) => line.text).join(" ")}
        </li>
      ))}
    </ol>
  );
}
```

:::

- **`cells` has one entry for each total**, in the order of `totals`. `lines` in it has one for each currency.
- `value` is the value of the group: `"DE"`, the first day of a period, `null` for the rows without a country.
- `limit` is 50 if you do not say it, and 100 at most. `more` tells whether there are others.
- A sort by an amount needs one currency, as [in the table](./totals#currencies).
- **`ownFilter: false`** leaves out the user's filter on the field `by`: the list keeps all countries when the user has chosen one.

**For a chart, take [`useTableChart()`](./own-charts).** It adds what a chart needs: months without sales, "Others", one currency at a time, and a click that filters. `useTableTotals()` is for a picture with several totals, or several currencies, side by side.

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

`useAsGroupingBar()` is the bar above our table without its elements. This one shows the groups as chips. The mouse can drag them, and a button takes one away or adds one:

::: vue

```vue
<!-- src/GroupsBar.vue -->
<script setup lang="ts">
import { useAsGroupingBar } from "@atscript/vue-table";

const { levels } = useAsGroupingBar();
const { rows, addable, add, remove, getDragProps } = levels;
</script>

<template>
  <ol aria-label="Group by">
    <li v-for="row in rows" :key="row.id" v-bind="getDragProps(row)">
      {{ row.label }} {{ row.periodText }}
      <button type="button" :aria-label="`Remove ${row.label}`" @click="remove(row.id)">×</button>
    </li>
  </ol>
  <button v-for="{ field, label } in addable" :key="field" type="button" @click="add(field)">
    + {{ label }}
  </button>
</template>
```

:::

::: react

```tsx
// src/groups-bar.tsx
import { useAsGroupingBar } from "@atscript/react-table";

export function GroupsBar() {
  const { levels } = useAsGroupingBar();
  return (
    <>
      <ol aria-label="Group by">
        {levels.rows.map((row) => (
          <li key={row.id} {...levels.getDragProps(row)}>
            {row.label} {row.periodText}
            <button aria-label={`Remove ${row.label}`} onClick={() => levels.remove(row.id)}>
              ×
            </button>
          </li>
        ))}
      </ol>
      {levels.addable.map(({ field, label }) => (
        <button key={field} onClick={() => levels.add(field)}>
          + {label}
        </button>
      ))}
    </>
  );
}
```

:::

- **Neither a keyboard nor a finger can drag a chip.** Offer `move(row.id, -1)` and `move(row.id, 1)` too, for one level up and down. Or give a button in the row `getGripProps(row)`: a finger drags there, and the arrow keys move.
- `row.periods` are the periods to choose from, for `levels.setPeriod(row.id, period)`.
- `totals` is the same kind of list for the totals. Each row is one column: `totals.step(row.id, 1)` gives it the next function, `totals.setFn(row.id, "avg")` a certain one.
- All of it is in the reference for [Vue](/api/vue-table-state#useasgroupingbar) and [React](/api/react-table-state#useasgroupingbar).

The groups are a part of [the state](./state) of the table, as the filters are. Your code can write them too, and all parts follow:

::: vue

```ts fragment
const { state } = useTableContext();

function byChannel() {
  if (!state.grouping.value) return; // the table does not know its columns yet
  state.grouping.value = { ...state.grouping.value, by: [{ field: "channel" }] };
}
```

:::

::: react

```tsx
// src/by-channel.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function ByChannel() {
  const table = useTableContext();
  const grouping = useTableState((state) => state.grouping);
  if (!grouping) return null; // the table does not know its columns yet
  return (
    <button onClick={() => table.set({ grouping: { ...grouping, by: [{ field: "channel" }] } })}>
      By channel
    </button>
  );
}
```

:::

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
  AsTableRoot,
  type GroupRow,
  type SelectionQuery,
} from "@atscript/vue-table";
import GroupRows from "./GroupRows.vue";

const opened = shallowRef<{ row: GroupRow; filter: SelectionQuery }>();
</script>

<template>
  <AsTableRoot
    url="/api/sales"
    :grouping="{ by: ['country'] }"
    :controls="{ groupRowsDialog: null }"
    :query-rows="false"
  >
    <AsAnalyticalTable @open-rows="(row, filter) => (opened = { row, filter })" />
    <GroupRows v-if="opened" :key="opened.row.key" v-bind="opened" />
  </AsTableRoot>
</template>
```

```vue
<!-- src/GroupRows.vue -->
<script setup lang="ts">
import {
  AsTable,
  AsTableRoot,
  useAsGroupRowsTable,
  type GroupRow,
  type SelectionQuery,
} from "@atscript/vue-table";

const props = defineProps<{ row: GroupRow; filter: SelectionQuery }>();
const table = useAsGroupRowsTable(() => props.filter);
</script>

<template>
  <section>
    <h2>{{ row.pathText }}</h2>
    <AsTableRoot v-bind="table">
      <AsTable />
    </AsTableRoot>
  </section>
</template>
```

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
      queryRows={false}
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

A dialog of yours goes into `controls` as `groupRowsDialog`. Unlike the [other dialogs](./own-dialogs) it gets props: `row`, `filter`, `open` and `onOpenChange`, and `onCloseAutoFocus` to put the focus back on the group.

:::

`useAsGroupRowsTable()` makes a table with the rows of the group. It takes the address and the search from the table around it, so the rows match the numbers. It shares the columns, their widths and the sorting with it: what the user changes there stays, also in the [address](./url-state) and in [saved views](./presets). Give its component the `key` of the group, as above: another group is another table.

In your own table of groups, `filterOf(row)` of `useTableGroups()` gives the same filter, for a group of any level.

## The tab in the settings {#settings-tab}

`groupingConfig` in `controls` is a component of yours for the tab with the groups and totals of the [settings](./config-dialog#the-settings). It gets a copy of the `grouping`, so that "Cancel" changes nothing.

::: vue

- `v-model` is the copy, a `TableGrouping`.
- [`useAsGroupingConfig(model)`](/api/vue-table-state#useasgroupingconfig) gives the lists of our tab over it, with all that can be done to them.

:::

::: react

- Its props are of the type `AsGroupingConfigProps`: `value` is the copy, `onChange` writes it.
- [`useAsGroupingConfig({ value, onChange })`](/api/react-table-state#useasgroupingconfig) gives the lists of our tab over it, with all that can be done to them.

:::

## Next steps

- [Totals per Group](./totals): marks, currencies, periods and limits
- [Your Own Chart](./own-charts): any drawing, with our data and filters
- [The State of a Table](./state): change the filters from your code
- [Your Own Table UI](./own-ui): the same for the rows
