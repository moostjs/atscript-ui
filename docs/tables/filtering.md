---
description: The filter bar and the filter dialog of a table, what a user can type into them, how conditions combine, and how to set and read filters from your code.
---

# Filters

A user filters a table in two places: in the **filter bar**, with one input for each chosen column, and in a **dialog** for one column, with several conditions. Which columns can be filtered, and how, follows from the type and from what your server allows.

## The filter bar {#asfilters-—-the-filter-bar}

`<AsFilters>` shows an input for each column in the **filter fields**:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { AsFilters, AsTable, AsTableRoot } from "@atscript/vue-table";

const fields = ref(["status", "total", "due"]);
</script>

<template>
  <AsTableRoot url="/api/orders" v-model:filter-fields="fields">
    <div class="filters">
      <AsFilters />
    </div>
    <AsTable />
  </AsTableRoot>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders" defaultFilterFields={["status", "total", "due"]}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <AsFilters />
      </div>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

::: picture
![Two inputs of the filter bar: Status with the conditions Open and Paid, and Total with the condition >=100.](/pictures/filter-field.webp)

Inputs of the filter bar.

1. **A condition** that is set. Its × removes it.
2. **The input** for [the next one](#what-a-user-can-type).
3. **The button** that opens [the dialog](#dialog) of this column.

:::

`<AsFilters>` has no element of its own: the element around it decides how the inputs stand. The user can choose other fields in the settings, on the tab "Filters". For a fixed choice in one place, write it at the bar: `<AsFilters :filter-fields="['status']" />` in Vue, `<AsFilters filterFields={["status"]} />` in React.

The table loads the rows when nothing has changed for half a second, and starts at page 1.

### Fold the bar to one line {#fold}

On a phone four inputs fill the first screen. With `fold` they give way to one line that says what is on:

::: vue

```vue-html
<AsFilters fold />
```

:::

::: react

```tsx
import { AsFilters } from "@atscript/react-table";

<AsFilters fold />;
```

:::

::: picture
![The filter bar twice. Folded it is one button with the text "2 filters · Country DE · Sold at this year". Open the button says "2 filters", followed by the inputs Country and Sold at with their conditions.](/pictures/filter-fold.webp)

1. **Folded:** the line says how many filters are on, and which. It ends with "…" where there is no more room.
2. **Open:** the inputs stand after the button, in the row of your page.

:::

The line is a button, before the inputs and as high as one. Below 640 px the bar starts folded, on a wider screen open. A user who opens or folds it keeps that until they leave the page; it is not in the address and not in a saved view. The bar never folds by itself.

- **The line counts every filter of the user**, also one without an input, such as from a press on a chart. The open bar shows an input for it, for as long as it filters.
- **The filters stand in the order they were set.** A new one comes last, so the first words of the line stay where they are.
- **Below 640 px each input of the open bar has a row of its own**, as wide as the line, and so has "More filters" of [`maxVisible`](./own-filters#overflow).
- **Not in it:** the search text, and the [conditions of your page](/tables/forced-scope).
- **A text that is typed and not confirmed** is there again when the bar opens.
- **The inputs then have an element around them**, with `display: contents`. They stand in your row as before, but a rule such as `.filters > *` no longer meets them.

To decide in your page whether it is folded: `v-model:folded` in Vue, `folded` with `onFoldedChange` in React. For a line of your own markup: [`useFilterSummary()`](./own-filters#fold).

::: warning A hidden input still filters
Which inputs are shown and which conditions are set are two things. A user who takes the field "Status" out of the bar keeps its condition. The same is true for `addFilterField()` and `removeFilterField()` in your code. To clear a condition, use `removeFieldFilter()` or `resetFilters()`.
:::

## What a user can type

In an input of the bar, Enter turns the text into a condition, shown as a chip. A sign in front says which one:

| Typed                            | Finds                                                | For                              |
| -------------------------------- | ---------------------------------------------------- | -------------------------------- |
| `tea`                            | contains "tea"                                       | texts                            |
| `tea*`, `*tea`                   | begins with it, ends with it                         | texts                            |
| `=tea`, `!=tea`                  | exactly this, anything but this                      | all                              |
| `100`                            | exactly 100                                          | numbers                          |
| `>100`, `>=100`, `<100`, `<=100` | more, at least, less, at most                        | numbers, [dates](./date-filters) |
| `10...100`                       | from 10 to 100, both included. The smaller one first | numbers, dates, texts            |
| `<empty>`, `!<empty>`            | no value, any value                                  | fields that can be empty         |
| `/^tea/`                         | a regular expression                                 | texts                            |

- Upper and lower case do not matter for "contains", "begins" and "ends". For "exactly" they do, on most databases.
- Numbers have a point, `12.50`, in every language. What is no value for the column, such as "abc" for a number, or a part of a UUID or an IP address with "exactly", becomes no condition: the text stays in the input, and nothing is sent. The same goes for a [reference](./filter-pickers) with a number as its key: `7` filters, and a name only finds the entry in the list.
- `*`, `%`, quotes and other signs inside a text are looked for as they are.
- Which regular expressions work depends on the [database](https://db.atscript.dev/api/filters#text-patterns). SQLite knows only simple ones and refuses the others with an error.
- Where the column has [values to choose from](./filter-pickers), the input opens a list, and Enter takes the marked entry.

With the keyboard, Backspace in the empty input removes the last chip, together with Ctrl or Cmd all of them, and F4 opens the dialog.

### Paste many values {#paste-many-values}

Nobody types 200 order numbers. A user copies them in a spreadsheet or a mail and pastes them into the input: each becomes a value of its own, and the filter finds the rows that have one of them.

- **Cells of a spreadsheet:** every cell of the copied block is a value, over all rows and columns. Empty cells are left out.
- **A list in one line:** semicolons separate the values. In a column of numbers, dates, ids or values to choose from, commas and spaces do too: `101, 102, 103`. In a text column they do not, so "New York" and "Smith, John" stay one value.

::: picture
![Two inputs after a paste. The first has the values 1101 and 1102, the text 110x is left in the input, and below it stands "2 values added. 1 does not fit: 110x" with the button Undo. The second has one chip "24 values".](/pictures/filter-paste.webp)

What stands in the input after a paste.

1. **What is no value** of the column stays in the input: the user corrects it and presses Enter. **"Undo"** takes the values back, and so does Ctrl+Z or Cmd+Z right after the paste.
2. **From the 11th value on** the field shows one chip. A click on it opens the dialog, where the user can remove single ones.

:::

Codes of a [reference](./filter-pickers#dictionary-bindings) are looked up first, and one that does not exist stays in the input, too.

In the dialog a pasted list makes a condition for each value, also with "is not": all rows except these.

::: warning How many values fit
A filter takes 5,000 values. A server with Atscript DB gets a long filter in the [body of a request](https://db.atscript.dev/http/query-syntax#long), and takes 5,000 conditions and 30,000 values in it, all filters together. A list of numbers or texts is one condition, each day is one, and each day with "is not" is two.

Any other server gets the filter in the address of the request, and that is shorter: about 1,600 numbers of seven digits, or 300 UUIDs, together with everything else that is filtered. The same goes for a [function of your own](./query-function#path-b-custom-queryfn). If it sends the filter in another way, set `maxQueryLength` to `Infinity`.

A paste with too many values is refused, with a message, and the text stays in the input.
:::

### Amounts in cents {#amounts-in-cents}

For an amount that is [stored in cents](/forms/locale#cents), the user types what the cells show: `>=19.99`. Your code and the address have the stored number: `{ type: "gte", value: ["1999"] }` and `total>=1999`.

**If the rows have several currencies, the table asks for one first.** `19.99` would be another number for yen than for euros. So the input says "Filter by one currency first", and takes only "is empty" and "is not empty". The user can type an amount when

- the table is filtered by one currency, by the user or by your [forced filter](./forced-scope);
- or all currencies that the type allows have the same number of digits: `'EUR' | 'USD'`.

Sorting goes by the stored number. It makes sense within one currency only.

## The dialog of a column {#dialog}

It is for a long list to choose from, and for several conditions at once. F4 in the input opens it too:

::: picture
![The filter dialog of the column Customer with the tabs Values and Conditions. In the list of customers two are ticked, and below the list stand their names.](/pictures/filter-dialog.webp)

Two customers, chosen from the list.

1. **"Values"** is there if the column has [values to choose from](./filter-pickers).
2. **The search** in the list.
3. **A tick** takes an entry. A row that has [one of them](#combination-rules) is found.
4. **What is set**, from both tabs. An × removes it.
5. **"Apply"** filters the table. Until then nothing changes.

:::

The tab "Conditions" has what can be [typed in the input](#what-a-user-can-type) in words, one below the other: "between" with two values, "is empty", "begins with". A column without values to choose from has only this one, and there [a date](./date-filters) has a calendar.

## How conditions combine {#combination-rules}

- **Several columns:** a row has to match all of them.
- **Several conditions on one column:** one of them is enough. "open" and "paid" finds both.
- **"Is not" and "is not empty"** always have to be true, whatever else is set for the column.

So `> 100` together with `< 500` on one column finds **everything**. For a range, take "between".

::: tip "Is not" and empty fields
On SQL databases, "city is not Berlin" leaves out the orders without a city. Add the condition "is empty" to see them too. MongoDB [includes them](https://db.atscript.dev/api/filters#not-equal).
:::

## Start with a filter {#start-with-a-filter}

This filter is there when the page opens, and the user can change it:

::: vue

```vue
<AsTableRoot
  url="/api/orders"
  :filters="{ status: [{ type: 'eq', value: ['open'] }] }"
  :filter-fields="['status']"
>
  <AsFilters />
  <AsTable />
</AsTableRoot>
```

With `v-model:filters` your page [holds the filters](./state#models-your-page-holds) all the time.

:::

::: react

```tsx fragment
<AsTableRoot
  url="/api/orders"
  defaultFilters={{ status: [{ type: "eq", value: ["open"] }] }}
  defaultFilterFields={["status"]}
>
  <AsFilters />
  <AsTable />
</AsTableRoot>
```

`filters` with `onFiltersChange` [holds the filters](./state#models-your-page-holds) in your page.

:::

For one that the user cannot remove, see [Filters the User Cannot Remove](./forced-scope). With [saved views](./presets), a view decides how the table starts.

## Set and read filters from your code

A filter is a list of conditions for each column, `{ type, value }`. `value` is always a list:

| `type`                                           | `value`           |
| ------------------------------------------------ | ----------------- |
| `"eq"`, `"ne"`, `"gt"`, `"gte"`, `"lt"`, `"lte"` | one value         |
| `"contains"`, `"starts"`, `"ends"`, `"regex"`    | one text          |
| `"bw"`                                           | two: `[from, to]` |
| `"null"`, `"notNull"`                            | `[]`              |

::: vue

```vue
<!-- src/LargeOrders.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const count = computed(() => Object.keys(state.filters.value).length);

function showLarge() {
  state.setFieldFilter("total", [{ type: "gte", value: ["500"] }]);
  state.addFilterField("total"); // shows its input, too
}
</script>

<template>
  <button type="button" @click="showLarge">Large orders</button>
  <button v-if="count" type="button" @click="state.resetFilters()">
    Clear {{ count }} filters
  </button>
</template>
```

:::

::: react

```tsx
// src/large-orders.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function LargeOrders() {
  const table = useTableContext();
  const count = useTableState((state) => Object.keys(state.filters).length);

  function showLarge() {
    table.setFieldFilter("total", [{ type: "gte", value: ["500"] }]);
    table.addFilterField("total"); // shows its input, too
  }

  return (
    <>
      <button type="button" onClick={showLarge}>
        Large orders
      </button>
      {count > 0 && (
        <button type="button" onClick={() => table.resetFilters()}>
          Clear {count} filters
        </button>
      )}
    </>
  );
}
```

:::

- `setFieldFilter` replaces all conditions of the column. An empty list removes them.
- `resetFilters()` clears all columns and [the conditions no field can hold](./custom-conditions). The inputs stay, and so does a [forced filter](./forced-scope).
- An [amount in cents](#amounts-in-cents) is given in cents: `value: ["1999"]` for €19.99.
- `openFilterDialog(column)` opens the dialog of a column from `allColumns`.

## Which columns can be filtered {#filterable-columns}

All columns, unless the server says otherwise. It lists in [`/meta`](https://db.atscript.dev/http/meta#fields) what it accepts, and the table offers nothing else:

- **Lists and objects** that a SQL database [stores as JSON](https://db.atscript.dev/api/storage#columns-or-json) take only "is empty" and "is not empty", and only when they are optional.
- **Encrypted fields and fields computed by your server** take no filter.
- `@db.table.filterable 'manual'` allows only the [columns that you mark](https://db.atscript.dev/http/query-gate).
- "Contains" and the like are for texts only. A number and a list of fixed values that are numbers do not offer them.

The type says which input a column gets: a number, a [date](./date-filters), Yes and No, or a [list of values](./filter-pickers).

## Next steps

- [Date Filters](./date-filters) and [Pick Filter Values from a List](./filter-pickers)
- [Filter Controls of Your Own](./own-filters): a select, or fewer inputs in the bar
- [Links to a View](./url-links): a link to a filtered table
