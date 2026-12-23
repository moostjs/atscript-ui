---
outline: deep
---

# Presets

Presets save a table view by name. The view is durable: a user can
build the perfect column / filter / sort combination, save it as
"My open orders", and recall it across reloads, devices, and
sessions. Public presets share the view across all users on the
same table.

They are stored by `@atscript/moost-ui-presets` on your server — see
[Server-Side Presets](/tables/server-presets) for the controller setup.

## Turn them on

Two things: the name of your app, once around everything, and the `preset`
prop of the table. One presets controller can serve several apps, so without
a name the table throws.

::: vue

```ts
// main.ts
import { createApp } from "vue";
import { AS_PRESETS_APP } from "@atscript/vue-table";
import App from "./App.vue";

createApp(App).provide(AS_PRESETS_APP, "shop").mount("#app");
```

```vue
<AsTableRoot
  url="/api/db/tables/orders"
  :preset="{ url: '/api/db/_presets', tableKey: 'orders', systemPresets }"
>
  <AsPresetPicker />
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx
// main.tsx
import { AsPresetsAppProvider } from "@atscript/react-table";
import { createRoot } from "react-dom/client";
import { App } from "./app";

createRoot(document.getElementById("root")!).render(
  <AsPresetsAppProvider app="shop">
    <App />
  </AsPresetsAppProvider>,
);
```

```tsx fragment
const PRESET = { url: "/api/db/_presets", tableKey: "orders", systemPresets };

<AsTableRoot url="/api/db/tables/orders" preset={PRESET}>
  <AsPresetPicker />
  <AsTable />
</AsTableRoot>;
```

`preset` is read once, when the table is made.

:::

`tableKey` names the table among all of your app; its presets are stored
under it. Every option is in [the whole of it](#end-to-end-wiring).

## The snapshot model

A preset is a partial `PresetSnapshot`:

```ts
interface PresetSnapshot {
  columns?: {
    columnNames: string[];
    columnWidths?: Record<string, string>;
  };
  filters?: string[]; // displayed filter field paths
  filterOps?: FieldFilters; // applied filter conditions
  sorters?: SortControl[];
  itemsPerPage?: number;
}
```

Every key is optional. A preset that names only `sorters` claims
only the sort aspect — on apply, the table writes new sorters and
leaves columns / filters / itemsPerPage untouched. This **per-aspect
opt-in** is the entire reason presets are useful: a "sort by
priority" preset doesn't fight a "show financial columns" preset.

`toWireSnapshot()` / `fromWireSnapshot()` from `@atscript/ui-table` convert it
to and from the form the server stores (`PresetSnapshotWire`).

Present-but-empty is not the same as absent. `filterOps: {}` says
"this preset owns the filters and there are none" — applying it
clears whatever was filtered. Omitting the key entirely leaves the
current filters alone.

[Custom filter conditions](/tables/filtering#custom-filter-conditions)
(`residualFilters`) are not an aspect — a preset
cannot store them, and **Save** / **Save as…** leave them out (the
Save-as popover says so while one is active). A preset that owns
`filterOps` defines the whole filter population, so applying it — or
**Reset** — clears them, and while one is active the view counts as
changed against that preset.

A preset reaches every role that can see it, as written. Entries on fields
the current role cannot read are dropped on apply, the preset does not
count as changed for lacking them, and **Save** keeps them in the stored
row. See [Fields Hidden by Role](/tables/hidden-fields#presets).

### What counts as a change

The picker marks a view with unsaved changes (`preset.isDirty` in the state).
It compares only what the active preset owns, and spelling out a default is
no change:

- A width in `columns.columnWidths` equal to that column's default width —
  or on a path that is not a column — is the same as no width. A system
  preset can pin `{ name: '10em' }` on a column whose default is `10em` and
  stays clean after apply. Resizing the column away from it, or a preset
  width that differs from the default, still counts.
- A `filterOps` entry with no filled condition (`{ status: [] }`, an empty
  value) is the same as no entry; applying the preset does not write it.
  Typing into that field and clearing it again leaves the preset clean;
  clearing a field the preset filled does not.

The stored preset is never rewritten, and capture still writes widths as
overrides only, so a preset keeps following a column's default when the
metadata changes. To compare a stored snapshot yourself, use
`canonicalPresetSnapshot` from `@atscript/ui-table`
([signature](/api/ui-table#presets-dirty-detection)).

### What a system preset owns

By default a system preset owns **every** available aspect: applying
one resets columns, displayed filters, filter conditions, sorters and
page size to the preset's values or the factory defaults. When your
system presets are filter-only views ("Open", "Closed", "Mine"), that
is too much — switching between them throws away the user's column
layout. Narrow it with `systemAspects`:

::: vue

```vue
<AsTableRoot
  url="/api/db/tables/tickets"
  :preset="{
    url: '/api/db/_presets',
    tableKey: 'tickets',
    systemPresets,
    systemAspects: ['filterOps'],
  }"
>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
const PRESET = {
  url: "/api/db/_presets",
  tableKey: "tickets",
  systemPresets,
  systemAspects: ["filterOps"],
} satisfies PresetConfig;

<AsTableRoot url="/api/db/tables/tickets" preset={PRESET}>
  <AsTable />
</AsTableRoot>;
```

:::

`systemAspects` is intersected with `aspects` and applies to system
presets only — user and public presets keep owning whatever their
snapshot claims. It also scopes the dirty indicator: with
`systemAspects: ['filterOps']`, reordering columns while a system
preset is active does not mark it unsaved.

## Three preset kinds

| Kind       | ID prefix | Persisted | Scope                |
| ---------- | --------- | --------- | -------------------- |
| **System** | `sys:`    | No        | Built into the app   |
| **User**   | (uuid)    | Yes       | One user, one table  |
| **Public** | (uuid)    | Yes       | All users, one table |

System presets are declared by the app, never round-trip to the
server, and always render in the picker at index 0 onwards. The
standard "All rows" entry is `STANDARD_PRESET_ID = 'sys:standard'`.

User presets are private to the creator. Public presets show in
every user's picker on the same `(app, tableKey)`. Public preset
labels are unique within `(app, tableKey)` — race-safe at the DB
layer via a unique index.

## User config (`userConf`)

Per-user, per-table preferences keyed deterministically as
`uc:${user}:${app}:${tableKey}`:

```ts
interface UserConfData {
  defaultPresetId?: string; // applied at first load
  favPresetIds?: string[]; // pinned in the picker
}
```

They are `preset.defaultId` and `preset.favoriteIds` in the state;
`setDefault` and `toggleFav` of the table's `preset` change them.

## App config (`appConf`)

One for each user and app — not per table: appearance, language, time zone,
density, date format, and custom JSON of yours. `useAppPrefs` reads and writes
it, such as for the language of the cells:

::: vue

```vue
<script setup lang="ts">
import { provideCellLocale, useAppPrefs } from "@atscript/vue-table";

const { prefs, save } = useAppPrefs({ url: "/api/db/_presets" });

provideCellLocale(() => ({
  language: prefs.value.language,
  timezone: prefs.value.timezone,
}));
</script>

<template>
  <button @click="save({ appearance: 'dark' })">Dark</button>
</template>
```

:::

::: react

```tsx
import type { ReactNode } from "react";
import { AsCellLocaleProvider, useAppPrefs } from "@atscript/react-table";

export function Preferences({ children }: { children: ReactNode }) {
  const { prefs, save } = useAppPrefs({ url: "/api/db/_presets" });
  return (
    <AsCellLocaleProvider language={prefs.language} timezone={prefs.timezone}>
      <button onClick={() => void save({ appearance: "dark" })}>Dark</button>
      {children}
    </AsCellLocaleProvider>
  );
}
```

:::

`save()` merges its fields into the row. `prefs` changes at once, and back
again when the server refuses. All components with the same app and URL share
one row and one request. By default the last ones are kept in `localStorage`,
so the next visit does not start with the defaults (`cache: false` turns that
off).

## The picker

`<AsPresetPicker>` is a menu with the system, user and public presets, and
**Save**, **Save as…**, **Reset** and **Manage…**. Put it anywhere inside the
table. In a table without `preset` it renders nothing, so a toolbar may always
have it.

### A picker of your own

::: vue

`state.preset` of `useTableContext()` has the presets, what is applied, and
what saves them ([`PresetSurface`](/api/vue-table#presetsurface)):

```vue
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const { preset } = state;
</script>

<template>
  <button
    v-for="item in [...preset.systemPresets.value, ...preset.presets.value]"
    :key="item.id"
    @click="preset.apply(item.id)"
  >
    {{ item.label }}
  </button>
  <button v-if="preset.isDirty.value" @click="preset.resetActive()">Reset</button>
</template>
```

`usePresets()` has the stored presets without a table, for a page that lists
them:

```ts
import { usePresets } from "@atscript/vue-table";

const presets = usePresets({ url: "/api/db/_presets", tableKey: "orders" });
```

:::

::: react

`preset` in the state has the presets and what is applied; `preset` of the
handle does things with them:

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

function Views() {
  const table = useTableContext();
  const system = useTableState((state) => state.preset.systemPresets);
  const stored = useTableState((state) => state.preset.presets);
  const isDirty = useTableState((state) => state.preset.isDirty);
  return (
    <>
      {[...system, ...stored].map((preset) => (
        <button key={preset.id} onClick={() => table.preset.apply(preset.id)}>
          {preset.label}
        </button>
      ))}
      {isDirty && <button onClick={() => table.preset.resetActive()}>Reset</button>}
    </>
  );
}
```

`useAsPresetPicker()` has the sections and entries of our menu with the
_Save as_ form, and `useAsPresetManager()` the edits of the dialog behind
_Manage…_. `usePresets()` has the stored presets without a table, for a page
that lists them:

```tsx
import { usePresets } from "@atscript/react-table";

export function OrderViews() {
  const { presets, deletePreset } = usePresets({ url: "/api/db/_presets", tableKey: "orders" });
  return presets.map((preset) => (
    <p key={preset.id}>
      {preset.label} <button onClick={() => void deletePreset(preset.id)}>Delete</button>
    </p>
  ));
}
```

:::

## Drafts

With `persistDrafts` the columns, filter inputs and sorters a user has changed
but not saved are kept in `localStorage`, and are there again after a reload.
The filters themselves, the search text and the page are not kept. A draft is
gone when the table matches its preset again.

Pass `draftScope` with the signed-in user's id whenever drafts are on, so that
a shared browser never restores the previous user's draft.

::: vue

It may be a ref or a getter: with another user the drafts are read and written
under the new key.

The same without a table is [`useLocalDraft()`](/api/vue-table#uselocaldraft-options).

:::

::: react

With another user, make another table: give it the user's id as `key`.

:::

## Date shortcuts

The filter dialog has buttons for common dates: **Today**, **Yesterday**,
**Last 7 days**, **Last 30 days**, **This week**, **Last week**,
**This month**, **Last month**, **This year**. Their conditions carry
**relative** tokens (`today-6` … `today`), so a preset or a shared link
that stores one keeps meaning "the last 7 days" when it is applied — a
user who wants fixed dates picks an absolute range instead. See
[Date and time filters](/tables/filtering#date-and-time-filters).

`temporalShortcuts()` of `@atscript/ui-table` returns them, for a dialog of your own.

## All of it together {#end-to-end-wiring}

::: vue

```vue
<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import { AsPresetPicker, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import type { SystemPresetInput } from "@atscript/vue-table";

const props = defineProps<{ userId: string }>();
const urlQuery = useTableUrlQuery(useRoute(), useRouter());

const systemPresets: SystemPresetInput[] = [
  {
    id: "open",
    label: "Open",
    content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
  },
];
</script>

<template>
  <AsTableRoot
    v-model:url-query="urlQuery"
    url="/api/db/tables/orders"
    :preset="{
      url: '/api/db/_presets',
      tableKey: 'orders',
      systemPresets,
      systemAspects: ['filterOps'],
      persistDrafts: true,
      draftScope: () => props.userId,
    }"
  >
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import {
  AsPresetPicker,
  AsTable,
  AsTableRoot,
  useTableUrlQuery,
  type SystemPresetInput,
} from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

const systemPresets: SystemPresetInput[] = [
  {
    id: "open",
    label: "Open",
    content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
  },
];

/** Render it with the user's id as `key`. */
export function OrdersPage({ userId }: { userId: string }) {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
  });
  return (
    <AsTableRoot
      url="/api/db/tables/orders"
      {...urlQuery}
      preset={{
        url: "/api/db/_presets",
        tableKey: "orders",
        systemPresets,
        systemAspects: ["filterOps"],
        persistDrafts: true,
        draftScope: userId,
      }}
    >
      <AsPresetPicker />
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

`systemPresets` are the built-in views of this table. `systemAspects` keeps
them from resetting the user's columns, and `draftScope` keeps drafts private
to the signed-in user.

### Session cache

Once the app binds the signed-in viewer with
[`setMetaCacheIdentity()`](/api/ui#meta-cache), preset loads go
through a browser session cache keyed by `(presets url, app, tableKey)`:

- **Re-mounts are free.** A table that mounts again (SPA navigation)
  applies the cached preset rows synchronously — the default preset
  resolves and the first data query fires with no presets request.
  Rows older than the max age (30 s by default) are still applied
  from the cache, then refreshed in the background. A refresh updates
  the picker's list and favourites but **never re-applies the default
  preset** mid-session.
- **Capabilities load once per session**, and never hold the first
  data query (also without the cache): only the preset rows and the
  table definition do. Until they arrive, save / publish controls may
  briefly read as not permitted.
- **Writes stay in sync.** A save, rename, delete, public toggle,
  default or favourite change refreshes the shared entry, so every
  other mounted table on the same scope updates its list, and other
  tabs of the same viewer are told through a `BroadcastChannel`.
- **One db `Client` per presets URL** serves every table, so the
  first write validates against one `_presets/meta`, not one per mount.
- **Failures are never cached** — a failed or denied load is retried
  on the next mount.
- **Bounded.** The cache keeps the 100 most recently
  used scopes; a scope a mounted table uses is never dropped. A table
  whose scope was dropped loads its presets again on its next mount.

Identity scoping:

| Situation                                                     | Behaviour                                               |
| ------------------------------------------------------------- | ------------------------------------------------------- |
| App never calls `setMetaCacheIdentity()`                      | No cache — every mount loads                            |
| Server rendering (no `window`)                                | No cache                                                |
| `setMetaCacheIdentity()` with a new key                       | Cache dropped (with the meta cache, `resetMetaCache()`) |
| Rows owned by a user other than the one the capabilities name | Cache dropped, mounted tables reload                    |

Tune or turn it off with `setPresetsCacheMaxAge(ms)` from
`@atscript/ui-table` (`0` = refresh in the background on every
mount, negative = off). Call `invalidatePresetsCache()` after
changing presets outside the presets API (e.g. a server-side
import). Do bind the identity on login, logout and every reload of
the current user — the cache relies on it to never show one user's
private presets to the next.

### When a preset write fails

Every function of the table's `preset` that writes (`saveActive`, `saveAs`,
`rename`, `remove`, `togglePublic`, `setDefault`, `toggleFav`,
`setFavorites`) rejects on failure, and `preset.lastError` of the state has the
reason until the next write starts. Several writes inside of `batch(...)` count
as one.

The built-in picker keeps its Save-as popover open and shows the message, and
the manage dialog stays open with the edits that failed. An interface of your
own has to handle the rejection.

## Next steps

- [Server-Side Presets](/tables/server-presets) — wire up the
  Moost controller, override hooks, configure DB.
- [URL State](/tables/url-state) — the view in the address.
- [Fields Hidden by Role](/tables/hidden-fields) — how a preset written
  by a wider role applies to a narrower one.
