---
description: Filter a table by dates - the last 7 days, a month, a day in the time zone of the user - what can be typed, and why a saved "last 7 days" stays relative.
---

# Date Filters

Columns with a date get a filter of their own, with a calendar and buttons such as "Last 7 days". It thinks in days of the **user**: "today" in Berlin begins nine hours before "today" in Los Angeles.

You need nothing but the [right type](https://atscript.dev/packages/typescript/primitives#dates-and-times) in the `.as` file:

| Type               | Stored as                            | The filter takes                            |
| ------------------ | ------------------------------------ | ------------------------------------------- |
| `number.timestamp` | milliseconds                         | days, and a time after a click on the clock |
| `string.isoDate`   | `"2026-10-05T12:00:00.000Z"`         | the same                                    |
| `string.day`       | `"2026-10-05"`, a day without a time | days                                        |

For a day take `string.day`. The filter of a `string.date` is the same, but it finds only days stored as `2026-10-05`.

A plain `number` or `string` that holds a date is not known as one. For a number in milliseconds, `@ui.table.type 'date'` helps; better use the right type.

## What the user can choose

The dialog of a date column has **on**, **not on**, **before**, **on or before**, **after**, **on or after**, **between**, and "is empty" if the field is optional. Below there are buttons for the usual periods:

::: picture
![The filter dialog of the column Due. The first condition is "between 6 days ago and today", the second "on or after 08/28/2026". Below stand the buttons Today, Yesterday, Last 7 days, Last 30 days, This week, Last week, This month, Last month and This year.](/pictures/tables-calendar.webp)

The last 7 days, and everything from August 28 on.

1. **A condition** has one day or two. Each is a date with the calendar of the browser, or a word such as "today".
2. **A button** sets a whole condition.

:::

"Last 7 days" is today and the six days before.

In the [filter bar](./filtering) a user can type it. Enter makes a condition of it, and a text that is no date does nothing:

| Typed                       | Means                                  |
| --------------------------- | -------------------------------------- |
| `2026-10-05`                | this day                               |
| `2026-10`                   | the whole month                        |
| `2026-10-05T14:30`          | this minute. For `string.day`, the day |
| `today`, `today-1`          | today, yesterday                       |
| `week`, `month-1`, `year`   | this week, last month, this year       |
| `>=2026-10-01`, `<today-30` | since October 1, older than 30 days    |
| `2026-10-01...2026-10-05`   | these five days, the last one included |
| `today-6...today`           | the last 7 days                        |

The order is always year, month, day: `5.10.2026` and `10/05/2026` are no dates here.

### A server that takes no ranges {#no-ranges}

A day is asked for as a range: from its start to the start of the next one. Some services take only single values for a date, SAP services for example, and say so in the [`filterOps`](./query-function) of the field. What is left then depends on the type:

- **`string.day` and `string.date`**: "on", and "not on" if the service takes it. The table sends the day itself. There are the buttons Today and Yesterday, and a [list of values](./filter-pickers) if the field has one. A month does nothing.
- **`number.timestamp` and `string.isoDate`**: no filter for a day, because a day has many moments. The [values in the column](./filter-pickers#distinct-values) can still be picked: each is one moment.

## Set one from your code

The values are the same as the typed ones:

::: vue

```vue
<!-- src/NewOrders.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

function lastWeek() {
  state.setFieldFilter("createdAt", [{ type: "bw", value: ["today-6", "today"] }]);
}
</script>

<template>
  <button type="button" @click="lastWeek">Created in the last 7 days</button>
</template>
```

:::

::: react

```tsx
// src/new-orders.tsx
import { useTableContext } from "@atscript/react-table";

export function NewOrders() {
  const table = useTableContext();
  return (
    <button
      type="button"
      onClick={() =>
        table.setFieldFilter("createdAt", [{ type: "bw", value: ["today-6", "today"] }])
      }
    >
      Created in the last 7 days
    </button>
  );
}
```

:::

On a `number.timestamp` you can also pass a number of milliseconds: that is this exact moment, not its day. `temporalShortcuts()` of [`@atscript/ui-table`](/api/ui-table#date-and-time-filters) has the list of the buttons, for a dialog of your own.

## The day of the user {#time-zone}

The table turns a day into two moments, its start and its end, in this time zone:

1. `timeZone` of `<AsTableRoot>`, such as `"Europe/Berlin"`,
2. else the zone of the [cells](./cells#cell-locale), if your app sets one for the user,
3. else the zone of the browser.

Cells, chips and filters always use the same one. When it changes, the table asks for the rows again if a date is filtered. A day on which the clocks change has 23 or 25 hours, and the filter takes all of them.

The first day of the week follows the [locale of the cells](./cells#cell-locale), with the country of the user: Sunday for `en-US`, Monday for `en-GB` and `de`. A browser that does not know it takes Monday. `weekStart` of `<AsTableRoot>` says it for sure: `1` is Monday, `7` is Sunday.

::: vue

```vue
<AsTableRoot url="/api/orders" time-zone="Europe/Berlin" :week-start="1">
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/orders" timeZone="Europe/Berlin" weekStart={1}>
  <AsTable />
</AsTableRoot>
```

:::

A `string.day` has no zone: October 5 is the same everywhere. Only "today" depends on the user.

::: warning Store ISO texts in UTC
A `string.isoDate` is compared as a text. That is right as long as every value ends with `Z`, as `toISOString()` writes it. A value with an offset, `"2026-10-05T01:00:00+02:00"`, is found on the wrong day.
:::

## Links and saved views stay relative {#urls-and-presets-stay-relative}

"Last 7 days" is kept as `today-6` to `today`, and not as two dates. So a [link](./url-links) with `createdAt>='today-6'&createdAt<=today`, or a [saved view](./presets), shows the last 7 days of whoever opens it, on the day it is opened. Who wants fixed days chooses them in the calendar.

## Next steps

- [Filters](./filtering): how conditions combine
- [Settings of the User](./app-prefs): let each user choose a time zone
- [Links to a View](./url-links)
