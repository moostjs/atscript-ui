---
outline: deep
---

# Sorting

The sort model is a flat array: `SortControl[]` — later entries break
ties of earlier ones, so the array can express a multi-column sort. A
header click sets a **single** sort (it replaces the array); multi-column
sorts are composed in the [config dialog](#the-config-dialog).

## The sort model

```typescript
interface SortControl {
  field: string; // column path (dot-notation)
  direction: "asc" | "desc";
}
```

It is `sorters` in the state of the table, and becomes the `$sort` of the
query:

```typescript
// sorters
[
  { field: "status", direction: "asc" },
  { field: "createdAt", direction: "desc" },
]

// → controls.$sort
{ status: 1, createdAt: -1 }
```

Order matters. The server applies the directives in the same order, so
`status` is the primary sort and `createdAt` is the tiebreaker.

## How sorters get into the state

### Header click

_Ascending_ and _Descending_ in the menu of a column **replace** `sorters`
with a single sort on that column:

1. **Not sorted (or sorted by another column)** → becomes the sole
   sorter — `asc`, or `desc` if you pick _Descending_.
2. **Already `asc`** → pick _Descending_ to flip it to `desc`.
3. **Pick the direction it already has** → clears the sort entirely.

So it discards every other sorter, those of a preset too. For more than one
sorter there is the [config dialog](#the-config-dialog).

The header cell only offers sort when `column.sortable === true`, which
itself derives from `meta.fields[path].sortable`. The server sets it for every
plain column; with `@db.table.sortable 'manual'` only for those with
`@db.column.sortable`. No index is needed. For non-sortable columns the header exposes no sort control.

### The config dialog

Its _Sorters_ tab has the whole list:

- Reorder sorters by drag.
- Flip direction.
- Remove sorters.
- (Re-)add any sortable column.

**Apply** writes them, and the table asks for the rows again.

### Sorters your page holds

::: vue

`<AsTableRoot>` takes `v-model:sorters`, for a page that shows, keeps or
shares the order itself.

:::

::: react

`sorters` with `onSortersChange`, for a page that shows, keeps or shares the
order itself; `defaultSorters` only says how the table starts:

```tsx fragment
<AsTableRoot url="/db/tables/orders" defaultSorters={[{ field: "createdAt", direction: "desc" }]}>
  <AsTable />
</AsTableRoot>
```

The table sorts at once and tells you afterwards: see
[Models your page holds](/tables/own-ui-react#models-your-page-holds).

:::

## Force sorters

`forceSorters` of `<AsTableRoot>` is a list of sorters that always come
before the user's:

::: vue

```vue
<AsTableRoot url="/db/tables/items" :force-sorters="[{ field: 'priority', direction: 'desc' }]">
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/db/tables/items" forceSorters={[{ field: "priority", direction: "desc" }]}>
  <AsTable />
</AsTableRoot>
```

:::

The merge rule is implemented by `mergeSorters` in
`@atscript/ui-table`:

```typescript
import { mergeSorters } from "@atscript/ui-table";

mergeSorters(
  [{ field: "priority", direction: "desc" }],
  [
    { field: "priority", direction: "asc" },
    { field: "name", direction: "asc" },
  ],
);
// → [{ field: "priority", direction: "desc" }, { field: "name", direction: "asc" }]
```

If a user sorter targets the same field as a force sorter, the user
entry is left out of the query — the force entry wins. The user's own list
stays as it is.

## Search relevance & sort suppression

When a table has both a search box and a sort — from a preset, your page, or
an earlier header click — the two compete. `$search` asks the backend to rank matches by relevance; an
explicit `$sort` **replaces** that ranking with the field order. On a
relevance-ranked backend (e.g. Atlas Search) the effect is a search
that returns the right _set_ of rows in the wrong order: the closest
match can land deep in the list because a default `-createdAt` sort
outranks it. It reads as a broken search, not as a sort problem.

`ignoreSortersWhenSearched` lets a table opt into preserving relevance
while a search is active:

::: vue

```vue
<AsTableRoot url="/api/db/tables/products" ignore-sorters-when-searched>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/db/tables/products" defaultIgnoreSortersWhenSearched>
  <AsTable />
</AsTableRoot>
```

:::

The default is `false`, so nothing changes unless you opt in. Turn it
on only when the search index actually scores matches — for a backend
whose search is a plain `LIKE` filter with no relevance order,
suppressing the sort would leave results in an undefined order, which
is worse. It's a per-table trade, which is why the table owner holds
the switch.

### Semantics

The flag is part of the table's state, and follows what the user does during
a search:

1. **Suppressed while searching.** While the flag is `true` and
   there is a search text, the user's sorters are left out of the query and
   the backend ranks by relevance. `sorters` itself does not change, so
   nothing is lost, and a preset does not count as changed.
2. **Sorting during a search wins.** Any change of `sorters` while a search is
   active sets the flag to `false` until the search ends — a header click,
   the config dialog, a preset, your code. "All matches, newest first" is a legitimate choice, and the
   header arrows make the trade visible.
3. **A new search resets it.** When a new search starts, the flag is what you
   configured again, so it starts at relevance. Without a search text the
   rows are in the order of `sorters` again.
4. **`forceSorters` always count.** See [Force sorters](#force-sorters).

The state has the value of the moment (`ignoreSortersWhenSearched`), and your
page can hold it:

::: vue

```vue
<AsTableRoot url="/api/db/tables/products" v-model:ignore-sorters-when-searched="relevanceMode" />
```

:::

::: react

```tsx fragment
const [byRelevance, setByRelevance] = useState(true);

<AsTableRoot
  url="/api/db/tables/products"
  ignoreSortersWhenSearched={byRelevance}
  onIgnoreSortersWhenSearchedChange={setByRelevance}
>
  <AsTable />
</AsTableRoot>;
```

:::

The value is in the URL as `$relevance` (see
[URL State](/tables/url-state)), so a link shared mid-search reproduces
exactly the ordering the sharer saw.

## Programmatic sorting

A button of yours writes `sorters`:

::: vue

```vue
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

/** Inside `<AsTableRoot>`. */
const { state } = useTableContext();
</script>

<template>
  <button @click="state.sorters.value = [{ field: 'amount', direction: 'desc' }]">
    Sort by amount
  </button>
</template>
```

:::

::: react

```tsx
import { useTableContext } from "@atscript/react-table";

/** Inside `<AsTableRoot>`. */
function SortByAmount() {
  const table = useTableContext();
  return (
    <button onClick={() => table.set({ sorters: [{ field: "amount", direction: "desc" }] })}>
      Sort by amount
    </button>
  );
}
```

:::

The table asks for the rows itself: no call of `query()`.

## What the server gets {#what-ends-up-on-the-wire}

`buildTableQuery` (in `@atscript/ui-table`) makes the `$sort` of the query
from both lists:

```typescript
const sorters = forceSorters?.length ? mergeSorters(forceSorters, userSorters) : userSorters;

const $sort: Record<string, 1 | -1> = {};
for (const s of sorters) {
  $sort[s.field] = s.direction === "asc" ? 1 : -1;
}
```

Backends consume the same shape — see
[atscript-db query syntax](https://db.atscript.dev/api/queries) for the
adapters.

## Next steps

- [Pagination & Virtualization](/tables/pagination) — how sort
  changes interact with page reset and block invalidation.
- [URL State](/tables/url-state) — bookmarkable sort order.
- [Config Dialog](/tables/config-dialog) — the _Sorters_ tab UX.
