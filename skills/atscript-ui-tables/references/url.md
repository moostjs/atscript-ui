# The table in the address

Reload, Back and a copied link then keep filters, sorting, search text, page and groups.

Vue Router:

```vue
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
</script>

<template>
  <AsTableRoot v-model:url-query="urlQuery" url="/api/orders">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

React Router:

```tsx
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }), // without hash the #… is lost
  });
  return (
    <AsTableRoot url="/api/orders" {...urlQuery}>
      <AsFilters />
      <AsTable />
    </AsTableRoot>
  );
}
```

Another router: Vue needs `{ query }` and `replace({ query })`, React the query string and a function that replaces it (Next.js: `"?" + useSearchParams()`, `router.replace(pathname + search)`).

Hand the text over in the same call: an app that waits, with a debounce for example, brings a cleared filter back.

`mode: "push"` as an option makes each change a step for the Back button; the router then needs `push` as well. Back and Forward work in both modes.

## What is in it

```txt
?status=open&total>'100'&$sort=-createdAt,id&$search=tea&$skip=50&$snapshot
```

| Key                                                  |                                                                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status=open`, `total>'100'`, `createdAt>='today-6'` | filters, in the query syntax of Atscript DB. A text that looks like a number has quotes, so does a `decimal`. An amount in cents stands in cents: `total>=1999` |
| `$sort=-createdAt,id`                                | `-`: descending                                                                                                                                                 |
| `$search`, `$relevance`                              | the text, and whether the best matches come first, when that differs from the option                                                                            |
| `$skip`                                              | rows before the page                                                                                                                                            |
| `$group`, `$totals`, `$groupSort`                    | only with a `grouping`: [totals.md](totals.md)                                                                                                                  |
| `$chart.<name>`                                      | only for a chart with a `name` that shows something else than at its start: [charts.md](charts.md#the-user-chooses)                                             |
| `$snapshot`                                          | the address is the whole view                                                                                                                                   |

**Not in it**: page size (`$limit` is neither written nor read), columns and widths, selection, `forceFilters`. For columns use [saved views](presets.md). What a user searches for is in the history and may get into logs: turn `search` off where that matters.

## Leave parts out

`urlQuerySync` of the root, read once: `{ filters: ["status", "due"], pagination: false }`. Keys: `filters`, `sorters` (`true`, `false` or a list of paths), `search`, `grouping`, `charts`, `pagination`, `snapshot`, `residual`. A part that is off is neither written nor read.

## Write a link

| Link                                             | Filters and sorting it does not name                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?status=open&$snapshot`, as the table writes it | are removed: exactly this view. For a dashboard, an email, a number that must be right                                                                      |
| `?status=open`                                   | stay as at the start of the table (your start values, or the user's default view): "your view, with this filter". Its sorting comes after that of the start |

Search and page are those of the link in both cases; columns stay. The value of `$snapshot` does not matter, `$snapshot=0` counts too.

Functions of `@atscript/ui-table` (install it) write a link as the table would:

```ts
import { stateToUrlQueryRecord, stateToUrlQueryString } from "@atscript/ui-table";

const state = {
  filters: { status: [{ type: "eq" as const, value: ["open"] }] },
  sorters: [{ field: "due", direction: "asc" as const }],
};
// Vue: <RouterLink :to="{ path: '/orders', query }">
export const query = stateToUrlQueryRecord(state, { defaultItemsPerPage: 25 });
// React: <Link to={`/orders?${text}`}>, "status=open&$sort=due&$snapshot"
export const text = stateToUrlQueryString(state, { defaultItemsPerPage: 25 });
```

- By hand: `query: { status: 'open', $snapshot: null }` in Vue Router, `/orders?status=open&$snapshot` in React.
- `defaultItemsPerPage` is the `limit` of the table; it counts only together with `page`.
- With a `prefix`: `{ prefix: "orders" }` as third argument of `stateToUrlQueryRecord`; `stringifySearch(record)` makes a text of it.
- Without a link: `applyUrlQuery("status=open", { mode: "replace" })` of the table (`"merge"`: as without the marker).
- Groups of a [table with totals](totals.md): `?$group=channel,soldAt:month&$totals=sum(revenue),count(*)&$groupSort=-count(*)`; `$groupSort=-group` sorts by the group itself, `$group=` means none. **A missing key changes nothing**, also with `$snapshot`. From code: `grouping: { by: [{ field: "channel" }], totals: [{ fn: "count", field: "*" }] }` in the state above.
- "Large and paid, or small and open": `?((status=paid&total>'500')^(status=open&total<='50'))&$snapshot`. It becomes a [chip](filtering.md#conditions-no-field-can-hold).

## Parts that are left out

What the table cannot read or use is dropped, the rest applies: the user sees **more** rows than the link meant. `@unsupported-filter` / `onUnsupportedFilter` gets `{ raw, fields }` for each: show `raw ?? fields.join(", ")`. Fields this user may not see are reported by [`@fields-dropped`](hidden-fields.md).

## Keys of the page

Other keys (`?tab=history`) stay where they are. Two cases need an option of `useTableUrlQuery` (Vue: third argument, React: second):

- **A filter that is too long**: above 6,000 characters the longest filter is left out of the address, and the field says "Too long for the link." The table keeps it. A saved view can hold it.
- **A key of yours that is also a column**, `?status=open` for tabs: the table takes it for a filter and removes it with the filter. `{ preserveKeys: ["status"] }` (or a function) keeps it yours. Limit the rows by it with `forceFilters`: `{ status: route.query.status }`. A filter of the user on that column then works, but is not in the address.
- **Two tables on one page**: `{ prefix: "orders" }`, `{ prefix: "customers" }`. All keys then begin with it: `orders.status=open`. Saved links without it no longer work.

One page that shows orders or customers by its address: give `<AsTableRoot>` the `url` as `key`.
