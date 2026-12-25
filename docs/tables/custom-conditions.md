---
description: Conditions over several columns, such as "large and paid, or small and open" - where they come from, how a table shows them, and how to set them from your code.
---

# Conditions No Field Can Hold

A filter field holds conditions for one column, and all columns have to match. "Orders over 500 that are paid, **or** orders up to 50 that are open" does not fit into that. A table can have such a condition all the same. It stands next to the other filters, and the bar shows it as one chip, in words:

> (Total greater than 500 and Status equals Paid) or (Total less or equal 50 and Status equals Open)

A user can remove the chip, but not edit it, and cannot make a new one. In the code they are called **residual filters**.

## Where they come from

- **From a link.** An address can say more than the filter bar: see [Links to a View](./url-links#links-the-filter-model-cannot-hold).
- **From your code**, for a button such as "To check":

::: vue

```vue
<!-- src/ToCheck.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

function show() {
  state.setResidualFilters([
    {
      $or: [
        { total: { $gt: "500" }, status: "paid" },
        { total: { $lte: "50" }, status: "open" },
      ],
    },
  ]);
}
</script>

<template>
  <button type="button" @click="show">To check</button>
</template>
```

:::

::: react

```tsx
// src/to-check.tsx
import { useTableContext } from "@atscript/react-table";

const TO_CHECK = {
  $or: [
    { total: { $gt: "500" }, status: "paid" },
    { total: { $lte: "50" }, status: "open" },
  ],
};

export function ToCheck() {
  const table = useTableContext();
  return (
    <button type="button" onClick={() => table.setResidualFilters([TO_CHECK])}>
      To check
    </button>
  );
}
```

:::

The condition is written like a filter of [Atscript DB](https://db.atscript.dev/api/filters). For dates, it takes the values of the [date filters](./date-filters), `"today-6"` for example.

| In the state                  | What it does                                                    |
| ----------------------------- | --------------------------------------------------------------- |
| `residualFilters`             | the list. A row has to match every entry, and all other filters |
| `setResidualFilters(list)`    | replaces the list. `[]` removes all                             |
| `removeResidualFilter(index)` | removes one, as the button on the chip does                     |
| `resetFilters()`              | removes them together with the filters of the columns           |

## How they behave

- They count like every filter: for the rows, the [export](./export), [all matching rows](./select-all-matching), and they are in the [address](./url-state).
- **A [saved view](./presets) cannot keep them.** While there is one, the view counts as changed, and opening a view with filters removes it.
- A condition on a column that this user [may not see](./hidden-fields) is left out as a whole. Then the table shows more rows, not fewer.
- They can ask for [related rows](https://db.atscript.dev/http/query-syntax#relational-predicates): `{ lines: { $some: { product: "Teapot" } } }`.
- For one that nobody should remove, take a [forced filter](./forced-scope). [Local rows](./local-rows) ignore them.

::: tip A condition that fits into a field
Do not write `{ status: "open" }` into this list: it works, but after a reload it comes back as a normal filter. If you have a whole filter from somewhere else, [`decomposeUniqueryFilter()`](/api/ui-table#decomposeuniqueryfilter) splits it into both parts.
:::

## Show them elsewhere

`<AsFilters>` puts the chips after its fields. With `residual` set to `false` it leaves them out. `<AsResidualFilter>` shows one of them anywhere else, and the entry `residualFilter` of the [`controls`](./customization#controls-map-controls) replaces the chip. Do not hide them without a place of their own: the user would not know why rows are missing.

## Next steps

- [Links to a View](./url-links): write such a condition into a link
- [Filters](./filtering): conditions on one column
- [Limit Rows](https://db.atscript.dev/http/row-access): rules that nobody can remove
