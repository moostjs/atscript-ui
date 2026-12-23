---
outline: deep
---

# URL State

Filters, sorters, pagination, and full-text search round-trip
through the browser address bar. Sharing a URL shares the exact
view. Bookmarking a URL bookmarks the exact view. Back/forward
navigates between views.

## Connecting the router {#the-composable}

::: vue

`useTableUrlQuery(useRoute(), useRouter())` returns a
`WritableComputedRef<string>` you bind to `<AsTableRoot v-model:url-query>`:

```vue
<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
</script>

<template>
  <AsTableRoot url="/api/db/tables/orders" v-model:url-query="urlQuery">
    <AsTable />
  </AsTableRoot>
</template>
```

The composable takes **structural** route and router types — only
`{ query }` for the route and `{ replace(to), push?(to) }` for the
router (`push` is needed for `mode: 'push'` only) — so
`@atscript/vue-table` imports nothing from `vue-router`. Pass in the
already-resolved `useRoute()` / `useRouter()` as they are: they
type-check with or without typed-route augmentation, no cast, and a
plain `{ query: {} }` / `{ replace() {} }` fake works in tests.

:::

::: react

`useTableUrlQuery` connects a table with your router. It gets the query string
of the address and what changes it, and returns two props for `<AsTableRoot>`:
`urlQuery` and `onUrlQueryChange`. With React Router:

```tsx
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
  });
  return (
    <AsTableRoot url="/api/db/tables/orders" {...urlQuery}>
      <AsTable />
    </AsTableRoot>
  );
}
```

Any router will do: `@atscript/react-table` imports none. `hash` keeps
the `#…` of the address, which React Router drops otherwise.

| Key       | What it is                                                                |
| --------- | ------------------------------------------------------------------------- |
| `search`  | The query string, as it is while rendering: `?status=active`, or empty    |
| `replace` | Changes the query string of the current entry in the history              |
| `push`    | The same with a new entry in the history. Only for `mode: "push"` (below) |

:::

## What syncs

Four aspects round-trip:

| Aspect     | URL form (uniqu syntax)     |
| ---------- | --------------------------- |
| Filters    | `name=acme&status='active'` |
| Sorters    | `$sort=-createdAt,+name`    |
| Pagination | `$skip=50` (page-derived)   |
| Search     | `$search='laptop'`          |

Every URL the table writes ends in the `$snapshot` marker, so the
default view (page 1, no filters, no sorters, no search) is `?$snapshot`
— see [Snapshot URLs and deep links](#snapshot-urls-and-deep-links).

Tables that opt into
[search-relevance suppression](/tables/sorting#search-relevance-sort-suppression)
add one more token: `$relevance=1` / `$relevance=0`, emitted only while
a search is active and only when the runtime flag differs from the
table's configured default. It rides under the `search` gate below —
turning `search` off drops `$relevance` too — so a link captured
mid-search reproduces the exact ranking the sharer saw.

`stateToUrlQueryString()` writes such a query string and
`urlQueryStringToState()` reads one, both from `@atscript/ui-table`, for
links you build yourself.

## Per-aspect gating

Some pages don't want every aspect in the URL. Orders, for example,
might share filters but always land recipients on page 1 — pinning
the linker's page would be wrong. Use `urlQuerySync`:

::: vue

```vue
<AsTableRoot
  v-model:url-query="urlQuery"
  :url-query-sync="{ pagination: false }"
  url="/api/db/tables/orders"
>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot {...urlQuery} urlQuerySync={{ pagination: false }} url="/api/db/tables/orders">
  <AsTable />
</AsTableRoot>
```

:::

The shape:

```ts
interface UrlQuerySync {
  filters?: boolean | string[]; // allowlist of field paths
  sorters?: boolean | string[]; // allowlist of field paths
  search?: boolean; // $search
  pagination?: boolean; // $skip + $limit
  snapshot?: boolean; // the $snapshot marker
  residual?: boolean; // custom filter conditions
}
```

`true` (or omitted) syncs the whole aspect. `false` opts out
entirely. A `string[]` allowlist syncs only the listed field paths
— useful for "share the public filters, hide the internal ones".

It works both ways: the table neither writes nor reads what is off.

## What a URL does to the table {#hydration-and-restoration}

The table reads the URL when it is made, and again at every navigation, Back
and Forward. The URL itself decides what happens to filters and sorters it
does **not** mention:

| URL                     | Filters/sorters the URL omits                           |
| ----------------------- | ------------------------------------------------------- |
| carries `$snapshot`     | **cleared** — the URL is the whole view                 |
| no marker (an app link) | **reset to the boot baseline**, then the URL is laid on |

The **boot baseline** is what the table's URL-owned filters and sorters
were just before the first URL was applied: the preset, a persisted
draft, the values your page passed. It is captured once, so every
marker-less URL overlays the same starting point — Back to the deep
link you opened restores that link as it was first opened, not the
link plus whatever changed since. A preset the user switches to after
mount does **not** move the baseline; the boot baseline wins.

In both cases:

- The search text and the page are those of the URL: absent means empty and
  page 1.
- Fields the URL filters by get an input in the filter bar, if they had none.
  None is taken away.
- One request follows, not two.
- What the table does not sync is left alone. With a list of fields in
  `urlQuerySync`, filters on other fields are private: the URL neither clears
  nor resets them. A custom filter condition is the URL's only when the list
  has every field in it.

A marker-less URL owns every field path it mentions — in a field filter
or inside a [custom filter condition](/tables/filtering#custom-filter-conditions):
the baseline's filters and custom conditions on those paths give way,
the rest of the baseline stays.

Your code can apply such a query string too: `applyUrlQuery(text, { mode })`
of the table. Its `mode` wins over the marker: `"replace"` clears like a
snapshot URL, `"merge"` resets to the baseline like one without a marker.

## Snapshot URLs and deep links

A URL says which of two things it is:

| URL                      | Written by                     | Filters/sorters the URL omits            |
| ------------------------ | ------------------------------ | ---------------------------------------- |
| `?status=open&$snapshot` | the table (every URL it emits) | **cleared** — the URL is the whole view  |
| `?status=open`           | your app (a hand-built link)   | **kept** from the boot baseline (preset) |

**Reload and share reproduce the table.** Because the table stamps
`$snapshot` on everything it writes, reloading or opening a copied URL
restores exactly the filters and sorters it lists — a preset's or saved
default's other criteria are not added back, and a URL without `$sort`
means _no_ sorters, not "keep the default ones". Columns, widths and
other presentation preferences are never touched. This holds on the
first mount, on client-side navigation and on Back / Forward.

The marker counts by presence alone: `$snapshot`, `$snapshot=1` and
`$snapshot=0` all mark a snapshot.

**Link into a view.** Pick the form by what the destination should do
with its own default view:

::: vue

```ts
import { stateToUrlQueryString } from "@atscript/ui-table";

// Exactly this population, nothing from the destination's preset.
const exact = stateToUrlQueryString(
  { filters: { team: [{ type: "eq", value: ["core"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
); // → "team=core&$snapshot"

// The destination's preset, narrowed by one more criterion.
router.push({ path: "/tickets", query: { team: "core" } });
```

A snapshot link built by hand just adds the bare key:
`router.push({ path: "/tickets", query: { team: "core", $snapshot: null } })`.

:::

::: react

```tsx
import { stateToUrlQueryString } from "@atscript/ui-table";
import { Link } from "react-router";

const exact = stateToUrlQueryString(
  { filters: { team: [{ type: "eq", value: ["core"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
); // → "team=core&$snapshot"

export const Links = () => (
  <>
    {/* Exactly this population, nothing from the destination's preset. */}
    <Link to={`/tickets?${exact}`}>Core team</Link>
    {/* The destination's preset, narrowed by one more criterion. */}
    <Link to="/tickets?team=core">Core team, my view</Link>
  </>
);
```

A snapshot link written by hand just adds the bare key:
`/tickets?team=core&$snapshot`.

:::

The key is exported as `URL_SNAPSHOT_KEY` from `@atscript/ui-table`.

- **Do** build cross-view links as snapshots when the linked population
  must be exact (a dashboard tile, an alert) — an overlay link inherits
  whatever the destination's default preset filters on.
- **Do** keep marker-less links for "open this view, focused on X".
- **Don't** strip `$snapshot` from table URLs you store or share — without
  it a reload overlays the preset again.
- **Don't** rely on a marker-less URL to remove a baseline filter: it
  can only add to the baseline. Use a snapshot URL for that.
- `urlQuerySync` with `snapshot: false` turns the marker off: it is
  neither written nor honoured, so every URL — including the ones the
  table writes — overlays the boot baseline.

## Links the filter model cannot hold

A URL can carry filters the table's per-field model cannot express — a
cross-field OR, a second range AND-ed onto the same field, a negated
range. The table keeps them as
[custom filter conditions](/tables/filtering#custom-filter-conditions):
the rows are exactly the ones the link describes, a "Custom filter" chip
in `<AsFilters>` shows the condition in words, and the user can remove
it. The condition is written back into every URL the table emits, in the
same uniqu grammar, so reload, share and Back / Forward keep it:

```
?(lane=fast&openedAt<=100)^(lane=slow&openedAt<=50)&$snapshot
?customerId=2&((status=shipped&total>500)^(status=pending&total<=50))&$snapshot
?!(status=shipped&total>500)&$snapshot
```

A link written by hand works the same way — the `&` inside a group can
be left raw. The table does not rewrite the URL on load; the next change
writes it in the table's own spelling.

What is still **left out and reported** (the view is then _broader_ than the
link):

- a piece that correlates a server-backed column with a client-owned
  (`local`) one — unreachable server-side;
- everything, with `residual: false` in `urlQuerySync`: nothing is
  carried, nothing extra is written;
- a segment that does not parse (`?status=open&priority>>2`) — reason
  `"syntax"`, the segment in `issue.raw`; the rest of the link still
  applies. Segments split at top-level `&`, so an unbalanced group
  (`!(a=1&b=2`) is left out up to the end of the link, never cut into
  pieces that would select fewer rows. Hand-written values such as
  `status=in-progress` parse as they are.

A piece that names a field the caller cannot read (hidden from their role,
or gone from the schema), alone or next to known fields, is dropped too, and
reported apart. See [Fields Hidden by Role](/tables/hidden-fields#urls).

Listen for the lossy pieces to tell the user:

::: vue

```vue
<AsTableRoot
  v-model:url-query="urlQuery"
  url="/api/db/tables/tickets"
  @unsupported-filter="(issue) => notify(`Link criterion ignored: ${issue.fields.join(', ')}`)"
>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot
  {...urlQuery}
  url="/api/db/tables/tickets"
  onUnsupportedFilter={(issue) => notify(`Link criterion ignored: ${issue.fields.join(", ")}`)}
>
  <AsTable />
</AsTableRoot>
```

:::

Without a listener each piece is reported with a `console.warn` in
development. `$in` / `$nin` lists and ORs on one field are no such pieces —
they become field conditions, and a custom filter condition the table keeps
is not reported either. The rules are on
[Filtering](/tables/filtering#converting-a-uniquery-filter-back).

`urlQueryStringToState` returns the same: the custom conditions as
`residual`, the lost pieces as `unsupported`, and what names unknown fields
as `unknown` / `unknownSorters`.

## A page for any table {#end-to-end-wiring}

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());

// What each table has in the address
const props = defineProps<{ path: string }>();
const urlQuerySync = computed(() => {
  if (props.path === "orders") return { pagination: false };
  return undefined;
});
</script>

<template>
  <AsTableRoot
    :key="path"
    v-model:url-query="urlQuery"
    :url-query-sync="urlQuerySync"
    :url="`/api/db/tables/${path}`"
  >
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, useTableUrlQuery, type UrlQuerySync } from "@atscript/react-table";
import { useLocation, useNavigate, useParams } from "react-router";

/** What each table has in the address. */
const SYNC: Record<string, UrlQuerySync> = { orders: { pagination: false } };

export function TablePage() {
  const { path = "" } = useParams();
  return <Table key={path} path={path} />;
}

function Table({ path }: { path: string }) {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
  });
  return (
    <AsTableRoot {...urlQuery} urlQuerySync={SYNC[path]} url={`/api/db/tables/${path}`}>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

- The `key` makes another table for another `path`: a table belongs to one
  `url`, and reads the address anew when it is made.
- By default a change replaces the entry in the history, so typing a search
  does not make 30 entries. With the option `mode: 'push'` of
  `useTableUrlQuery` every change is a step for the Back button.

## Other keys in the address {#host-owned-query-keys}

The table touches **only keys it reads**, or has written before. Everything
else in the address (`?utm_source=…`, a tab flag, an analytics tag) stays
where it is.

The table's own are the `$` keys it reads (`$sort`, `$search`, `$relevance`, `$skip`,
`$snapshot`) and
operator-bearing filter keys (`total>100`, groups and lists:
`(a=1^b=2)`, `status{a,b}`) — so a deep link's sort, range filter
or custom condition still clears when the user clears it. A group with an
`&` inside stays one key. A `$`-key the
table does not read (`$limit`, or anything of your own) stays with the
page. A plain `field=value` key is indistinguishable from a
page-owned flag of the same name, so one that was already in the URL
at the start counts as foreign until the table writes it itself. Pass a
`prefix` when that matters — or, for a key that must keep its plain
name, [`preserveKeys`](#a-host-key-that-is-also-a-column).

### A host key that is also a column

The table reads every unprefixed key. A host key that happens to be a
column path — `?status=pending` on a table with a `status` column — is
therefore read as a **user filter**: it becomes a chip, and once the
table has written it, it removes it when the user clears the filters, so the
page loses its key. A `prefix`
avoids that but changes the table's URLs.

`preserveKeys` fences such keys off without renaming anything:

::: vue

```ts
const urlQuery = useTableUrlQuery(useRoute(), useRouter(), {
  preserveKeys: ["status"], // or (key) => key.startsWith("host.")
});
```

:::

::: react

```tsx fragment
const urlQuery = useTableUrlQuery(address, {
  preserveKeys: ["status"], // or (key) => key.startsWith("host.")
});
```

`address` is the object with `search` and `replace` from above.

:::

- The table never reads a preserved key — no chip, no filter — and never
  writes or removes it. It also covers the operator forms of the field
  (`status!='x'`).
- A segment the table emits on a preserved key is **withheld**: not
  written, the host's value stays (a development warning fires once per
  key). A user filter on the colliding column therefore behaves like a
  private (unsynced) one — kept across navigation, never in the URL, the
  way a [`urlQuerySync` allowlist](#per-aspect-gating) treats private
  fields.
- The table's own keys (`total>100`, `$sort`) round-trip beside it, a
  reload restores both, and clearing the table's filters leaves the host
  key alone.

The usual partner is
[`forceFilters`](/tables/filtering#forced-scope-is-live) from the same key:

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";

const route = useRoute();
const urlQuery = useTableUrlQuery(route, useRouter(), { preserveKeys: ["status"] });
const forceFilters = computed(() =>
  route.query.status ? { status: String(route.query.status) } : undefined,
);
</script>
<template>
  <AsTableRoot
    url="/api/db/tables/orders"
    v-model:url-query="urlQuery"
    :force-filters="forceFilters"
  >
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery(
    { search, replace: (search) => navigate({ search, hash }, { replace: true }) },
    { preserveKeys: ["status"] },
  );
  const status = new URLSearchParams(search).get("status");
  return (
    <AsTableRoot
      url="/api/db/tables/orders"
      {...urlQuery}
      forceFilters={status ? { status } : undefined}
    >
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

## Building links

::: vue

`stateToUrlQueryRecord` (from `@atscript/ui-table`) turns a table state
into a router query record — what `<RouterLink :to="{ query }">` and
`router.push({ query })` take — so a link to a filtered view goes
through the same encoder the table uses, instead of a hand-built string:

```vue
<script setup lang="ts">
import { stateToUrlQueryRecord } from "@atscript/ui-table";

const query = stateToUrlQueryRecord(
  { filters: { status: [{ type: "eq", value: ["open"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
  // { prefix: "orders" } to target a prefixed table
);
</script>
<template>
  <RouterLink :to="{ path: '/orders', query }">Open orders</RouterLink>
</template>
```

The record is the table's own entries — a repeated key becomes an array,
an operator-bearing filter key (`total>100`) a `null`-valued one.
`urlQueryRecordToString` is its inverse; both are pure and
framework-free (see the [API](/api/ui-table#url-query-records)).

:::

::: react

`stateToUrlQueryString` (from `@atscript/ui-table`) turns a table state into
the query string the table itself would write:

```tsx
import { stateToUrlQueryString } from "@atscript/ui-table";
import { Link } from "react-router";

const open = stateToUrlQueryString(
  { filters: { status: [{ type: "eq", value: ["open"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
);

export const OpenOrders = () => <Link to={`/orders?${open}`}>Open orders</Link>;
```

For a table with a `prefix`, `stateToUrlQueryRecord` takes
`{ prefix: "orders" }`, and `stringifySearch` makes the query string of its
record. See the [API](/api/ui-table#url-query-records).

:::

Date filters link in
their raw, relative form (`createdAt>='today-6'`); see
[Date and time filters](/tables/filtering#urls-and-presets-stay-relative).

## Two tables on one page {#two-tables-on-one-route}

Give each table a `prefix`. Every key it writes is then
`prefix.key`, and only keys under that prefix are read back or
removed — everything else is foreign and preserved:

::: vue

```vue
<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";

const route = useRoute();
const router = useRouter();
const ordersQuery = useTableUrlQuery(route, router, { prefix: "orders" });
const customersQuery = useTableUrlQuery(route, router, { prefix: "customers" });
</script>

<template>
  <AsTableRoot url="/api/db/tables/orders" v-model:url-query="ordersQuery">
    <AsTable />
  </AsTableRoot>
  <AsTableRoot url="/api/db/tables/customers" v-model:url-query="customersQuery">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function CrmPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const address = {
    search,
    replace: (search: string) => navigate({ search, hash }, { replace: true }),
  };
  const orders = useTableUrlQuery(address, { prefix: "orders" });
  const customers = useTableUrlQuery(address, { prefix: "customers" });
  return (
    <>
      <AsTableRoot url="/api/db/tables/orders" {...orders}>
        <AsTable />
      </AsTableRoot>
      <AsTableRoot url="/api/db/tables/customers" {...customers}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

The resulting URL reads
`?orders.status='open'&orders.$skip=50&customers.name=acme&tab=split` —
each table only ever touches its own keys, and the page keeps `tab`.
One handler may change both tables: the address gets both changes.

## Next steps

- [Presets](/tables/presets) — durable named views (server-side).
- [Server-Side Presets](/tables/server-presets) — wire up Moost.
