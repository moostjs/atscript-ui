---
description: Let users select every row that matches the filter, also thousands that are not loaded, and run an action on them - what the server needs, what the user is asked, and what happens when rows change meanwhile.
---

# Select All Matching Rows

A user filters the orders, finds 3,000 of them and wants to reopen them all. The table has loaded only 25. With `selectAllMatching` it selects by the filter in place of the keys, and the server does the rest:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsFilters, AsTable, AsTableActions, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders" :row-value-fn="(row) => row.id" select-all-matching>
    <AsFilters :filter-fields="['status']" />
    <AsTableActions />
    <AsTable select="multi" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsFilters, AsTable, AsTableActions, AsTableRoot } from "@atscript/react-table";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" rowValueFn={(row) => row.id} selectAllMatching>
    <AsFilters filterFields={["status"]} />
    <AsTableActions />
    <AsTable select="multi" />
  </AsTableRoot>
);
```

:::

::: picture
![The table twice, with all rows ticked. First the line above the rows says "All 4 rows on this page are selected. Select all 132 matching". Then it says "All 132 matching rows are selected. Clear selection".](/pictures/tables-all-matching.webp)

1. **After a tick in the head**, a line above the rows offers all that match.
2. **After a click on it**, all are selected, those that are not loaded too.

:::

Single rows can still be taken out, and `<AsTableActions>` runs its action on all the others.

## What it needs {#what-it-needs}

The line only appears if all of these are true:

- An action for several rows allows it on the server, with `queryTarget`: [Run on Every Matching Row](https://db.atscript.dev/http/query-targets).
- `<AsTable>` or `<AsWindowTable>` has `select="multi"`.
- The rows come from `url`. With a [`queryFn`](./query-function#path-b-custom-queryfn) or [`rows`](./local-rows) it does nothing.
- More rows match than are loaded, and the server tells how many.
- Your page has not hidden this action with [`rowActions`](./row-actions).

::: danger Every user can do this without your page
A request with a filter reaches all rows that this user may list. So limit [the rows](https://db.atscript.dev/http/row-access) and [the action](https://db.atscript.dev/http/query-targets#which-rows) on the server before you allow it.
:::

## Run an action {#running-actions-on-it}

`<AsTableActions>` shows the actions for several rows. One that does not allow it is disabled, "Not available for all matching rows". So is one with a lower limit, "At most 500 rows". What each row allows is not known here: the server decides for each.

A click then goes like this:

1. The table asks the server how many rows it will be. Nothing is changed yet.
2. It asks the user with this number, always: with the [question of the action](./actions#input-forms), where `$N` is the number, or "Run “Reopen” on 3000 rows?". A form has the number in its title.
3. It runs the action. If the number is another one by now, nothing runs, and the user is asked once more, with the new number.
4. The selection is emptied, and the rows are loaded again.

**Not every row need be changed.** The server skips rows that do not allow the action, and says which. Tell the user:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref } from "vue";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type ActionResult,
  type TVueTableActionInfo,
} from "@atscript/vue-table";

const message = ref("");

function onAction(action: TVueTableActionInfo, ids: unknown[], result: ActionResult) {
  if (!result.ok) {
    message.value = `${action.label}: ${result.error.message}`;
  } else if (result.kind === "backend" && result.target?.summary) {
    const { matched, processed, skipped, failed, aborted } = result.target.summary;
    message.value =
      `${action.label}: ${processed} of ${matched} orders, ` +
      `${skipped.length} left out, ${failed.length} failed`;
    if (aborted) message.value += `. It stopped early: ${aborted.message}`;
  }
}
</script>

<template>
  <p role="status">{{ message }}</p>
  <AsTableRoot url="/api/orders" select-all-matching @action="onAction">
    <AsTableActions />
    <AsTable select="multi" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { useState } from "react";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type ActionResult,
  type TTableActionInfo,
} from "@atscript/react-table";

export function OrdersPage() {
  const [message, setMessage] = useState("");

  function onAction(action: TTableActionInfo, ids: unknown[], result: ActionResult) {
    if (!result.ok) {
      setMessage(`${action.label}: ${result.error.message}`);
    } else if (result.kind === "backend" && result.target?.summary) {
      const { matched, processed, skipped, failed, aborted } = result.target.summary;
      const end = aborted ? `. It stopped early: ${aborted.message}` : "";
      setMessage(
        `${action.label}: ${processed} of ${matched} orders, ` +
          `${skipped.length} left out, ${failed.length} failed${end}`,
      );
    }
  }
  return (
    <>
      <p role="status">{message}</p>
      <AsTableRoot url="/api/orders" selectAllMatching onAction={onAction}>
        <AsTableActions />
        <AsTable select="multi" />
      </AsTableRoot>
    </>
  );
}
```

:::

`summary` is there if the method of the action returns it: see [Batches or all at once](https://db.atscript.dev/http/query-targets#batches). `ids` is empty.

::: warning Only the number is compared
If one order has left the filter meanwhile and another one has come into it, the number is the same, and the action runs on what matches now. For something that cannot be undone, let the [rule of the action](./action-availability) test each row.
:::

## When it is dropped {#when-it-is-dropped}

| Change                                                                 | The selection                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| the filter or the search                                               | is dropped: it was made for other rows                           |
| sorting, columns, page, scrolling                                      | stays                                                            |
| the rows are loaded again                                              | stays, with the new number. Rows that the user took out stay out |
| the action has run                                                     | is emptied. After a refusal it stays                             |
| your code writes `selectedRows`, or `select` is not `"multi"` any more | is dropped                                                       |

[`selectionPersistence`](./selection#persistence) has no part in this. To tell the user that a filter has dropped it, listen to `@selection-reset` in Vue, `onSelectionReset` in React.

## Read it in your page {#read}

Show `selectedCount`, not the length of `selectedRows`: that list is empty while all matching rows are selected. `selection` tells the two apart:

| `selection.mode` | It has                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| `"ids"`          | `ids`, `count`                                                                                                 |
| `"query"`        | `query`: the filter and the search, `excluded`: the keys that were taken out, `total`: how many match, `count` |

`querySelection` is the second one, or `null`. A page can hold it with `v-model:query-selection` in Vue, `querySelection` and `onQuerySelectionChange` in React.

[`rowSelectable`](./selection#per-row-selectability) only stops the user from picking loaded rows. It takes no row out of "all matching": that is up to the server.

## In a table without pages {#window}

[`<AsWindowTable>`](./window-table) works the same way. It says "All 100 rows loaded are selected", and shows the box in the head from the start, for the rows that are loaded.

## Another line above the rows {#banner-and-slots}

::: vue

```vue
<AsTable select="multi">
  <template #selection-banner="{ selection, selectAllMatching, clearSelection }">
    <template v-if="selection.mode === 'query'">
      {{ selection.count }} orders selected
      <button type="button" @click="clearSelection">None</button>
    </template>
    <template v-else>
      {{ selection.count }} orders selected
      <button type="button" @click="selectAllMatching">All that match</button>
    </template>
  </template>
</AsTable>
```

:::

::: react

```tsx
import { AsTable } from "@atscript/react-table";

export const OrdersTable = () => (
  <AsTable
    select="multi"
    renderSelectionBanner={({ kind, text, selectAllMatching, clearSelection }) => (
      <>
        {text}{" "}
        {kind === "query" ? (
          <button type="button" onClick={clearSelection}>
            None
          </button>
        ) : (
          <button type="button" onClick={selectAllMatching}>
            All that match
          </button>
        )}
      </>
    )}
  />
);
```

:::

It replaces what is in the line, not when it appears. To offer the same elsewhere, `canSelectAllMatching` and `selectAllMatching()` are in the state of the table.

## Next steps

- [Selection](./selection): checkboxes, keys and what is kept
- [Actions](./actions): questions, forms and messages
- [Export](./export): the matching rows as a file, without selecting them
