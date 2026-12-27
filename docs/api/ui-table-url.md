---
description: The functions of @atscript/ui-table for addresses - write the state of a table into a query string, read it back, and work with the query of a router.
package: "@atscript/ui-table"
outline: [2, 3]
---

# Table State in the URL

These functions of [`@atscript/ui-table`](/api/ui-table) turn filters, sorting, search and page into a query string and back. The text is in the [query syntax](https://db.atscript.dev/http/query-syntax) of Atscript DB. They need no table and no browser, so a server can build links with them too. In a page, `useTableUrlQuery()` does it all: for [Vue](/api/vue-table-state#usetableurlquery) and [React](/api/react-table-state#usetableurlquery).

```ts
import { stateToUrlQueryString } from "@atscript/ui-table";

const query = stateToUrlQueryString(
  {
    filters: { status: [{ type: "eq", value: ["open"] }] },
    sorters: [{ field: "due", direction: "asc" }],
  },
  { defaultItemsPerPage: 25 },
);
const link = `/orders?${query}`; // /orders?status=open&$sort=due&$snapshot
```

Guides: [Links to a View](/tables/url-links), [The Keys in the Address](/tables/url-keys).

## Write and read

### `stateToUrlQueryString()` {#statetourlquerystring}

```typescript
function stateToUrlQueryString(state: UrlQueryStateLike, defaults: UrlQueryDefaults): string;

interface UrlQueryStateLike {
  filters: FieldFilters;
  sorters: SortControl[];
  /** Conditions over several columns. */
  residualFilters?: FilterExpr[];
  /** From 1. */
  page?: number;
  itemsPerPage?: number;
  searchTerm?: string;
  /** Whether the best matches of the search come first. */
  ignoreSorters?: boolean;
  /** The groups of a table with totals: `$group`, `$totals` and `$groupSort`. */
  grouping?: TableGrouping;
  /** What is chosen in charts with a `name`: `$chart.main`. */
  charts?: TableCharts;
}
```

The text has no `?`. What is as in a fresh table is left out. Dates stay relative, `today-6`, and are worked out when the link is opened. The number of rows per page is never in it; it only serves to count the rows to skip.

#### `UrlQueryDefaults`

| Option                 | Default    | Meaning                                                        |
| ---------------------- | ---------- | -------------------------------------------------------------- |
| `defaultItemsPerPage`  | required   | The option `limit` of the table                                |
| `sync`                 | everything | What belongs into the address: [`UrlQuerySync`](#urlquerysync) |
| `defaultIgnoreSorters` | `false`    | The option `ignoreSortersWhenSearched` of the table            |

### `urlQueryStringToState()` {#urlquerystringtostate}

```typescript
function urlQueryStringToState(
  urlString: string,
  opts?: UrlQueryParseOptions,
): UrlQueryStateSnapshot;

interface UrlQueryStateSnapshot {
  filters: FieldFilters;
  sorters: SortControl[];
  /** `""` if there is none. */
  searchTerm: string;
  /** How many rows to skip. Divide by your rows per page. */
  skip?: number;
  /** The address is a complete view: take away other filters and sorters before. */
  snapshot?: true;
  ignoreSorters?: boolean;
  /** What the address says about the groups. Only with the option `readGrouping`. */
  grouping?: GroupingUrl;
  /** What it says about charts. In a complete view the others are as at their start. */
  charts?: TableCharts;
  /** Conditions over several columns. */
  residual?: FilterExpr[];
  /** Parts that could not be read or used. The rows are more than the link meant. */
  unsupported?: UnsupportedFilter[];
  /** Filters on fields that are not in `knownFields`. */
  unknown?: UnknownFilter[];
  /** The same for the sorting. */
  unknownSorters?: SortControl[];
}
```

It never throws and never warns: what it cannot use is in the last three. They are missing when there is nothing to tell. Their types are described at [`uniqueryFilterToFieldFilters()`](/api/ui-table#uniqueryfiltertofieldfilters).

#### `UrlQueryParseOptions`

| Option         | Default    | Meaning                                                                                                       |
| -------------- | ---------- | ------------------------------------------------------------------------------------------------------------- |
| `knownFields`  | all fields | The paths of the columns. A plain `name=value` with another name belongs to the page, and is not in `unknown` |
| `localFields`  | none       | The [extra columns](/tables/display-columns) of your page. They are never in an address, and are not reported |
| `sync`         | everything | The same as for writing                                                                                       |
| `readGrouping` | none       | [`readGroupingUrl`](#readgroupingurl), for a table with totals                                                |

### `readGroupingUrl()`, `applyGroupingUrl()` {#readgroupingurl}

```typescript
/** Give it to `urlQueryStringToState()` as `readGrouping`. */
const readGroupingUrl: GroupingUrlReader;
type GroupingUrlReader = (controls: object) => {
  grouping?: GroupingUrl;
  unsupported: UnsupportedFilter[];
};

/** Puts what the address says over the groups of a table. A missing key changes nothing. */
function applyGroupingUrl(current: TableGrouping, url: GroupingUrl): TableGrouping;

interface GroupingUrl {
  by?: GroupingField[];
  totals?: GroupingTotal[];
  /** `null`: the address has both other keys and no order. */
  sort?: GroupingSort | null;
}
```

The keys are explained in [Links with groups](/tables/url-links#groups). Whether the table has these fields is not checked here: [`resolveGrouping()`](/api/ui-table#resolvegrouping) does that.

### `UrlQuerySync` {#urlquerysync}

What belongs into the address. A table takes it as the option `urlQuerySync`. **Use the same for writing and reading:** otherwise a filter that the user removes comes back.

| Option       | Default | Meaning                                                                                                                                                                                   |
| ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filters`    | `true`  | `false` for none, or a list of columns                                                                                                                                                    |
| `sorters`    | `true`  | The same                                                                                                                                                                                  |
| `search`     | `true`  | `$search`, and `$relevance`                                                                                                                                                               |
| `grouping`   | `true`  | `$group`, `$totals` and `$groupSort`                                                                                                                                                      |
| `charts`     | `true`  | `$chart.…`: the choices in [charts with a `name`](/tables/url-links#charts)                                                                                                               |
| `pagination` | `true`  | `$skip`                                                                                                                                                                                   |
| `snapshot`   | `true`  | Marks the address as a complete view, with `$snapshot`. With `false`, a link only adds to what the table starts with                                                                      |
| `residual`   | `true`  | [Conditions over several columns](/tables/custom-conditions). One is written only if `filters` allows all its columns. With `false` they are not written, and are `unsupported` when read |

## The query of a router {#url-query-records}

[Vue Router](https://router.vuejs.org/guide/) and others give the query as an object.

### `stateToUrlQueryRecord()` {#statetourlqueryrecord}

```typescript
function stateToUrlQueryRecord(
  state: UrlQueryStateLike,
  defaults: UrlQueryDefaults,
  opts?: UrlQueryRecordOptions,
): UrlQueryRecord;

type UrlQueryRecord = Record<string, string | null | (string | null)[]>;
```

`stateToUrlQueryString()` as such an object, for a link:

::: vue

```vue
<script setup lang="ts">
import { stateToUrlQueryRecord } from "@atscript/ui-table";
import { RouterLink } from "vue-router";

const query = stateToUrlQueryRecord(
  { filters: { status: [{ type: "eq", value: ["open"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
);
</script>

<template>
  <RouterLink :to="{ path: '/orders', query }">Open orders</RouterLink>
</template>
```

:::

::: react

```tsx
import { stateToUrlQueryRecord, stringifySearch } from "@atscript/ui-table";

const query = stateToUrlQueryRecord(
  { filters: { status: [{ type: "eq", value: ["open"] }] }, sorters: [] },
  { defaultItemsPerPage: 25 },
);

export function OpenOrders() {
  return <a href={`/orders${stringifySearch(query)}`}>Open orders</a>;
}
```

:::

#### `UrlQueryRecordOptions`

| Option         | Default | Meaning                                                                                                                                                                       |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prefix`       | none    | `"o"` writes `o.status`. For [two tables on one page](/tables/url-keys#two-tables-on-one-route)                                                                               |
| `preserveKeys` | none    | Keys of your page that [have the name of a column](/tables/url-keys#a-host-key-that-is-also-a-column): a list, or `(key) => boolean`. The table neither reads nor writes them |

### `urlQueryRecordToString()` {#urlqueryrecordtostring}

```typescript
function urlQueryRecordToString(query: UrlQueryRecordInput, opts?: UrlQueryRecordOptions): string;

type UrlQueryRecordInput = Readonly<
  Record<string, string | null | readonly (string | null)[] | undefined>
>;
```

The other way: the query of the route as the text for `urlQueryStringToState()`.

### `parseSearch()`, `stringifySearch()` {#parsesearch-stringifysearch}

```typescript
/** `"?tag=a&tag=b&flag"` → `{ tag: ["a", "b"], flag: null }` */
function parseSearch(search: string): UrlQueryRecord;
/** With its `?`; `""` for nothing. */
function stringifySearch(query: UrlQueryRecord): string;
```

For a router that gives `location.search` as text.

## Which keys belong to the table {#gateowns}

For a connection of your own between a router and a table.

```typescript
/** Whether a key can only be the table's: `$sort`, `total>100`. `status` alone may be yours as well. */
function urlQueryConsumesKey(key: string): boolean;

/** Whether the address decides about a column, for a value of `UrlQuerySync`. */
function gateOwns(gate: AspectGate, path: string): boolean;
function resolveAspectGate(value: boolean | string[] | undefined): AspectGate;
type AspectGate = "all" | "none" | Set<string>;

const URL_SNAPSHOT_KEY: "$snapshot";
```

When the user goes back to an address, a missing filter means "removed". So first remove the filters of all columns for which `gateOwns()` is `true`, then set those of the address.

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

| Export                                        | What it does                                                  |
| --------------------------------------------- | ------------------------------------------------------------- |
| `urlQueryStringToRecord`                      | the text of a table as an object for a router                 |
| `mergeUrlQueryRecord`                         | puts it into the query of the page, and keeps the other keys  |
| `leadingKey`                                  | the name of the column in a key: `total` in `total>100`       |
| `tableUrlPart`                                | only the parts of an address that belong to the table         |
| `residualGateOwns`                            | `gateOwns()` for a condition over several columns             |
| `sameSearch`, `sameUrlQuery`, `tableSpelling` | whether two addresses mean the same, however they are written |
