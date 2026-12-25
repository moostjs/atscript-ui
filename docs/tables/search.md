---
description: One search box over several columns of a table - what the server needs, search at once with Enter, and the best matches first in place of the sorting.
---

# Search

A search box looks for a text in several columns at once. Which ones is decided on the server. The table has no box of its own: one input is all it takes.

::: vue

```vue
<!-- src/OrderSearch.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
</script>

<template>
  <input
    v-if="state.tableDef.value?.searchable"
    v-model="state.searchTerm.value"
    type="search"
    aria-label="Search the orders"
    @keydown.enter="state.queryImmediate()"
  />
</template>
```

:::

::: react

```tsx
// src/order-search.tsx
import { useTableContext, useTableSearch, useTableState } from "@atscript/react-table";

export function OrderSearch() {
  const table = useTableContext();
  const searchable = useTableState((state) => state.tableDef?.searchable);
  const { inputProps } = useTableSearch();
  if (!searchable) return null;
  return (
    <input
      type="search"
      aria-label="Search the orders"
      {...inputProps}
      onKeyDown={(event) => {
        if (event.key === "Enter") void table.queryImmediate();
      }}
    />
  );
}
```

:::

Put it inside `<AsTableRoot>`. The table searches when the user has not typed for half a second, and shows the first page of the results. Filters stay on: a row has to match both.

### Search on Enter {#search-on-enter}

`queryImmediate()` does not wait for the half second. It takes the text as it is now, and there is only this one request.

## What the server needs

With Atscript DB, `@db.index.fulltext` at one or several fields makes a table searchable:

```atscript
@meta.label 'Note'
@db.index.fulltext 'orders_search'
note?: string
```

- It finds whole words: `pot` does not find "Teapot". To find parts of words too, and without an index, mark the fields with [`@db.column.searchable`](https://db.atscript.dev/search/fallback). What a search text can contain is in [Search](https://db.atscript.dev/search/).
- With neither of them, `searchable` is `false`, and the server ignores the search: it returns **all** rows. That is why the box above is not shown then.

For [rows without a server](./local-rows) there is `searchPaths`.

## The best matches first {#search-relevance-sort-suppression}

Without a sorting, the server returns the [best matches first](https://db.atscript.dev/search/ranking). But a table with a sorting asks for that sorting, and the best match may be on page 7. With this option the table leaves the sorting out while a text is searched for:

::: vue

```vue
<AsTableRoot url="/api/orders" ignore-sorters-when-searched>
  <OrderSearch />
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/orders" defaultIgnoreSortersWhenSearched>
  <OrderSearch />
  <AsTable />
</AsTableRoot>
```

:::

- **The sorting comes back** when the search box is empty again.
- **If the user sorts during a search**, that counts: "all matches, the newest first". The next search starts with the best matches again.
- [Sorting that always comes first](./forced-scope#force-sorters) stays.
- With [the address](./url-state) in use, a link keeps which of the two it was.

Turn it on only when the search orders by how well a row matches. An index with `@db.index.fulltext` does, `@db.column.searchable` [does not](https://db.atscript.dev/search/fallback#difference).

To let the user choose, bind the option to a checkbox:

::: vue

`v-model:ignore-sorters-when-searched="bestFirst"`.

:::

::: react

`ignoreSortersWhenSearched={bestFirst}` with `onIgnoreSortersWhenSearchedChange={setBestFirst}`.

:::

## Next steps

- [Filters](./filtering): a condition on one column
- [Sorting](./sorting)
- [The Table in the Address](./url-state): turn `search` off when the texts are private
