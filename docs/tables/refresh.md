---
description: Load the rows of a table again after a save, with a button or on a timer, what makes a table ask by itself, and what the user sees when a request fails.
---

# Refresh and Failures

A table asks for the rows by itself whenever the user or your code changes a filter, the sorting or the page. You only have to ask when the data on the **server** have changed: after a save in a form, or with time.

## Load again {#manual-refresh}

`query()` asks for the rows again, with the filters, the page and the sorting as they are. A [window table](./window-table) goes to the top:

::: vue

```vue
<!-- src/RefreshButton.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
</script>

<template>
  <button type="button" :disabled="state.querying.value" @click="state.query()">Refresh</button>
</template>
```

:::

::: react

```tsx
// src/refresh-button.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function RefreshButton() {
  const table = useTableContext();
  const querying = useTableState((state) => state.querying);
  return (
    <button type="button" disabled={querying} onClick={() => table.query()}>
      Refresh
    </button>
  );
}
```

:::

It works inside `<AsTableRoot>`. A page that saves an order in a form next to the table calls it [from outside](./state#from-outside). After an [action](./actions) or a deleted row the table does it by itself, as a [silent refresh](#silent-live-refresh).

## Refresh on a timer {#silent-live-refresh}

With `{ silent: true }` the user sees no sign of loading, only the new values:

::: vue

```vue
<!-- src/LiveRefresh.vue -->
<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const timer = setInterval(() => {
  if (!document.hidden) state.query({ silent: true });
}, 15_000);
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <span>Updated every 15 seconds</span>
</template>
```

:::

::: react

```tsx
// src/live-refresh.tsx
import { useEffect } from "react";
import { useTableContext } from "@atscript/react-table";

export function LiveRefresh() {
  const table = useTableContext();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) table.query({ silent: true });
    }, 15_000);
    return () => clearInterval(timer);
  }, [table]);
  return <span>Updated every 15 seconds</span>;
}
```

:::

- The page, the place in the table and the [selection](./selection) stay. Only rows without a key need a [`rowValueFn`](./selection#key) for that.
- **If it fails, the old rows stay**, and `queryError` stays empty. [The listener for errors](#when-a-request-fails) is called with the kind `"refresh"`: tell the user there that the numbers are old. While a timer fails again and again, only the first failure is told, until rows have loaded or a request that is not silent was made. After an action, each failure is told.
- **With endless scrolling it costs one request for each loaded block.** If your table loads more rows with `queryNext()`, a silent refresh reads all of them again, so that the user keeps the rows and the place. Ten loaded blocks are ten requests, after each action and each time the timer runs: give such a table a long interval, or none. A [window table](./window-table#how-the-rows-are-loaded) reads only the blocks in view again.
- It disturbs nobody who is typing: an open filter dialog keeps its input, and a filter that waits to be sent is sent with this request.

On a [table with totals](./totals), `query()` loads the totals again too, also when `queryRows` is `false` and there are no rows.

`queryImmediate()` does the same as `query()`, and returns a promise that is done when the rows are there. It does not fail: look at `queryError` afterwards. A silent request leaves it empty.

## What asks for the rows {#state-changes-that-invalidate}

| A change of                                    | Asks                                 | And the page                            |
| ---------------------------------------------- | ------------------------------------ | --------------------------------------- |
| `filters`, `residualFilters`, `searchTerm`     | after 500 ms without another         | goes to 1                               |
| `sorters`, or a column that is shown or hidden | at once                              | stays                                   |
| `pagination`                                   | at once                              | as you say. Another page size goes to 1 |
| [`forceFilters`](./forced-scope)               | at once                              | goes to 1                               |
| `forceSorters`, `alwaysSelected`               | at once                              | stays                                   |
| the time zone or the first day of the week     | at once, if a date filter is set     | stays                                   |
| an action that has run, a deleted row          | at once                              | stays                                   |
| `grouping`                                     | at once, for [totals](./totals) only | stays                                   |

- Changes made together are one request. The order of columns, their width and the selection ask for nothing.
- Only the last request counts. An older one that answers later is dropped.
- **The old rows stay** until the new ones are there. `querying` is `true` meanwhile, and `mustRefresh` from the change on: use it to pale the rows, for example. During a silent refresh, as after an action, both are `false`.

## When a request fails {#when-a-request-fails}

`<AsTable>` and `<AsWindowTable>` show the message of the error in place of the rows, with a button to try again. With this listener you hear of it as well, for a toast or a log:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const message = ref("");

function failed(error: Error, kind: string) {
  message.value = kind === "dialog" ? "Please load the page again." : error.message;
}
</script>

<template>
  <p v-if="message" role="alert">{{ message }}</p>
  <AsTableRoot url="/api/orders" @error="failed">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { useState } from "react";
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  const [message, setMessage] = useState("");
  return (
    <>
      {message && <p role="alert">{message}</p>}
      <AsTableRoot
        url="/api/orders"
        onError={(error, kind) =>
          setMessage(kind === "dialog" ? "Please load the page again." : error.message)
        }
      >
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

It is called once for each failure. `kind` says what failed:

| `kind`                       | What failed                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `"initial"`                  | the first request for rows                                                            |
| `"query"`                    | a later one                                                                           |
| `"queryNext"`, `"loadRange"` | a block of a [window table](./window-table). The other rows stay                      |
| `"refresh"`                  | a [silent refresh](#silent-live-refresh), also the one after an action. The rows stay |
| `"dialog"`                   | the code of a dialog did not load, see below                                          |

- **The columns did not load:** `/meta` failed. There is no `kind` for it, and the listener is not called. The table, the groups, the key figures and the charts show the message with a button that asks again; the state has it as `metadataError`. `query()` asks for the columns too, then. A server [at its limit](./export#throttled) (429) is asked again by itself, after the time it names, else after 1, 2 and 4 seconds. Where there was [no answer](./offline), the table asks once more at once, and again when the network is back.
- **No answer at all**, as without a network, is no error to the user: the rows stay, with the time they are from, or it says "Not available offline". They load again by themselves: [Without a Network](./offline). Your listener is called all the same.
- **To show the errors yourself**, replace [what stands in place of the rows](./customization#around-the-rows). The state has the error as `queryError`.
- An error of the server is a [`ClientError`](https://db.atscript.dev/http/client#errors) with its `status` and `body.code`.

### A dialog that does not open {#dialog-code}

The larger dialogs are loaded when they are first opened. That fails without a network, and after you have put a new version of your app online that no longer has the old files. The dialog then stays closed. Opening it again tries again, but browsers remember a file that failed: with [Vite](https://vite.dev/guide/build#load-error-handling), only loading the page anew helps. In an app on Moost, [`watchBuild()`](https://moost.org/webapp/update-open-pages#when-a-page-of-the-app-cannot-be-loaded) reloads the page then.

Without a listener, such an error goes to the console (in Vue, first to `app.config.errorHandler` if your app has one).

## Next steps

- [The State of a Table](./state): all parts named here
- [Search](./search#search-on-enter): search at once with Enter
- [Edit Forms and Concurrent Changes](./edit-form-occ)
