URL bridge, presets, drafts, app prefs, server controller.

## Contents

- [AsConfigDialog tabs](#asconfigdialog-tabs)
- [Programmatic open](#programmatic-open)
- [URL bridge: useTableUrlQuery](#url-bridge-usetableurlquery)
- [URL helpers](#url-helpers)
- [Preset model](#preset-model)
- [Per-aspect opt-in](#per-aspect-opt-in)
- [Three preset kinds](#three-preset-kinds)
- [userConf](#userconf)
- [appConf](#appconf)
- [usePresets composable](#usepresets-composable)
- [useAppPrefs composable](#useappprefs-composable)
- [useLocalDraft composable](#uselocaldraft-composable)
- [AsPresetPicker](#aspresetpicker)
- [Dirty detection](#dirty-detection)
- [Server-side AsPresetsController](#server-side-aspresetscontroller)
- [Server enforces](#server-enforces)
- [REST endpoints](#rest-endpoints)
- [Wiring a Moost controller](#wiring-a-moost-controller)
- [PresetsClient](#presetsclient)

## AsConfigDialog tabs

Three tabs:

| Tab       | Default body         | Edits                                                                           |
| --------- | -------------------- | ------------------------------------------------------------------------------- |
| `columns` | `<AsFieldsSelector>` | `state.columnNames` (reorder, hide/show) + `state.columnWidths` (width slider). |
| `sorters` | `<AsSortersConfig>`  | `state.sorters` (add/remove/reorder).                                           |
| `filters` | `<AsFieldsSelector>` | `state.filterFields` (add/remove visible filter inputs).                        |

Bound to `state.configDialogOpen` + `state.configTab`. Override via `controls.configDialog`.

## Programmatic open

```typescript
state.showConfigDialog(); // default tab "columns"
state.showConfigDialog("sorters");
state.showConfigDialog("filters");
```

`ConfigTab` type: `"columns" | "sorters" | "filters"`.

## URL bridge: useTableUrlQuery

`useTableUrlQuery` bridges `<AsTableRoot v-model:url-query>` and vue-router.

```vue
<script setup>
import { useRoute, useRouter } from "vue-router";
import { useTableUrlQuery } from "@atscript/vue-table";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
</script>

<template>
  <AsTableRoot v-model:url-query="urlQuery" url="..." />
</template>
```

| Option         | Default     | Effect                                                                                                                                                                                                                                 |
| -------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`         | `"replace"` | `router.replace` per write. `"push"` makes every filter/sort/page mutation a history entry (needs `router.push`).                                                                                                                      |
| `prefix`       | none        | Namespace every table-owned key as `prefix.key`. Since 0.1.133. Lets two tables share a route.                                                                                                                                         |
| `preserveKeys` | none        | 0.1.148+. Host keys (list or predicate, wire form) the table never reads, writes or removes — even when a column has the same name. See [tables/url-state](https://ui.atscript.dev/tables/url-state#a-host-key-that-is-also-a-column). |

Since 0.1.148 the route/router parameters are **structural** — `TableUrlQueryRoute` (`{ query }`) and `TableUrlQueryRouter` (`{ replace(to), push?(to) }`) — so the package imports nothing from `vue-router` and `useRoute()` / `useRouter()` type-check without a cast (typed routes included). Pass real instances or plain fakes.

`<AsTableRoot>` calls `applyUrlQuery(q)` on every pass (mount, client-side navigation, Back/Forward) and the URL decides (0.1.139+): a `$snapshot` URL clears the filters/sorters it omits; a marker-less URL resets them to the **boot baseline** — the URL-owned filters/sorters the table had before the first URL was applied (preset, persisted draft, props), captured once — then overlays its own. Back to an app deep link therefore restores it as first opened; an empty marker-less query restores the baseline, not an unfiltered view; a preset switched after mount does NOT move the baseline. `opts.mode` (`"merge"` = baseline overlay / `"replace"` = clear) overrides the marker for programmatic callers. Both are bounded by the sync gates — `gateOwns(gate, path)` in `@atscript/ui-table` (since 0.1.137) is the predicate, and the encoder uses the same one so read and write agree: allowlisted-out filters are private, never round-trip, and are never cleared or reset by a URL. (≤ 0.1.136 every pass merged onto the current state and an empty query was skipped; 0.1.137–0.1.138 merged on the first pass and replaced on every later one, so Back to a marker-less deep link lost the preset's criteria.)

### Snapshot URLs (`$snapshot`, since 0.1.139)

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Every URL the table writes ends in the bare `$snapshot` marker** (`status=open&$sort=-id&$snapshot`; the empty view is `$snapshot`). Not written when neither filters nor sorters sync. Key exported as `URL_SNAPSHOT_KEY`. ≤ 0.1.138: no marker, empty view emitted `""`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2   | **A marked URL restores exactly, on every pass** — first mount, client-side navigation, Back/Forward: filters/sorters the URL omits are cleared (a missing `$sort` = no sorters, preset/saved-default criteria are NOT added back). Columns, widths, presentation untouched. The marker counts by presence (`$snapshot=0` is still a marker). ≤ 0.1.138: reload/share overlaid the preset.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 3   | **A marker-less URL overlays the boot baseline, on every pass** (app deep link "open view X, narrowed by Y"). It owns every path it mentions — in a field filter or (0.1.140+) inside a residual condition — so the baseline's say on those paths goes; otherwise it can only add to the baseline — to drop a baseline filter, link with the marker. With `snapshot: false` the table's own URLs are marker-less too, so they overlay as well.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 4   | **Cross-view link that must be exact → include the marker**: `stateToUrlQueryString(...)` (stamps it) or `router.push({ query: { team: "core", $snapshot: null } })`. Overlay link → omit it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 5   | **Opt out** with `:url-query-sync="{ snapshot: false }"` — neither written nor honoured; pass the same `sync` to `stateToUrlQueryString` / `urlQueryStringToState` in custom renderers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 6   | **`useTableUrlQuery` writes the table's keys as one block in the table's order** (foreign keys keep their slots), so the table's own URL reads back as written and the echo guard catches it — no refetch. A custom bridge must do the same: never keep old table keys in place while appending new ones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 7   | **URL filters the per-field model can't hold are carried, not dropped (0.1.140+)** — cross-field OR, second range on one field, negated range become `state.residualFilters` ("Custom filter" chips), written back into every URL in uniqu grammar (`customerId=2&((status=shipped&total>500)^(status=pending&total<=50))&$snapshot`), so reload/share/Back keep them. Still dropped + reported via `<AsTableRoot @unsupported-filter>` / `useTable({ onUnsupportedFilter })` / dev `console.warn`: a piece correlating a server column with a `local` one, or everything with `urlQuerySync: { residual: false }` (= 0.1.139). Pieces and `$sort` entries on fields the caller cannot read → `@fields-dropped` instead (0.1.141+, [hidden-fields.md](hidden-fields.md)). Hydration does not rewrite the URL; the next change does. See [filtering.md](filtering.md#residual-filter-conditions). |
| 8   | **A URL segment that does not parse is left out, not the whole link (0.1.147+)** — `?status=open&priority>>2` keeps `status=open`; `priority>>2` → `@unsupported-filter` / `onUnsupportedFilter` (dev `console.warn` without one) with reason `"syntax"`, the segment in `issue.raw`, `expr` `{}`. Segments split at top-level `&`: an unbalanced group drops up to the end, never splits into narrower halves. ≤ 0.1.146 one bad segment silently dropped every filter/sort/search in the link; hand-written values like `status=in-progress` parse with the current `@uniqu/url`.                                                                                                                                                                                                                                                                                                              |

Since 0.1.133 the bridge owns **only what the parser consumes**: a key is table-owned iff `urlQueryStringToState` would read it (`urlQueryConsumesKey`, exported from `@atscript/ui-table`) or the bridge has written it before — so read and write agree in both directions. Each write merges into `route.query`; host-owned keys are preserved in place. Consumed without a prior write: `$sort`, `$search`, `$relevance`, `$skip`, `$snapshot` (0.1.139+), and operator-bearing filter keys (`total>100`; 0.1.140+ also keys with `( ) ^ { }` — groups, ORs, `$in` lists). The bridge splits on top-level `&` only — a group's inner `&` stays inside one key (0.1.140+). NOT consumed, therefore never removed: `$limit`, any other `$key`, and a plain `field=value` key already present at mount (indistinguishable from a host flag until the bridge writes it itself).

**A host key that is also a column** (`?status=pending` beside a `status` column): without help the table reads it as a user filter (chip) and later removes it when the user clears filters. `preserveKeys: ["status"]` fences it: skipped on read (operator forms of the field included), kept verbatim on write; a segment the table emits on it is **withheld** (not written, one dev warning per key) — the user's filter on that column stays private, kept across navigation (the getter hands the withheld segments back after Back / Forward), never in the URL. The table's own keys (`total>100`, `$sort`) round-trip beside it. Pair it with a live `:force-filters` derived from the same key. Only matters without a `prefix`.

Two tables on one route — give each a `prefix`; only keys under that prefix are read, written or removed:

```typescript
const left = useTableUrlQuery(route, router, { prefix: "orders" });
const right = useTableUrlQuery(route, router, { prefix: "customers" });
// ?orders.status='open'&orders.$skip=50&customers.name=acme&tab=split
```

Type-only import of `Router` + `RouteLocationNormalizedLoaded` — `@atscript/vue-table` does not add a runtime dependency on `vue-router`.

Per-aspect gate via `<AsTableRoot :url-query-sync>` (the `UrlQuerySync` type):

```vue
<AsTableRoot
  v-model:url-query="urlQuery"
  :url-query-sync="{
    filters: ['status', 'tenant'], // allowlist
    sorters: false, // private
    search: true,
    pagination: false, // sharable filtered view, recipient picks own page
  }"
/>
```

| Field        | Type                  | Default | Notes                                                                        |
| ------------ | --------------------- | ------- | ---------------------------------------------------------------------------- |
| `filters`    | `boolean \| string[]` | `true`  | `false` / `[]` = none; `string[]` = field-path allowlist.                    |
| `sorters`    | `boolean \| string[]` | `true`  | Same `boolean \| string[]` semantics; allowlist matches `SortControl.field`. |
| `search`     | `boolean`             | `true`  | Whether `$search` round-trips. Also gates `$relevance` (see below).          |
| `pagination` | `boolean`             | `true`  | `$skip` + `$limit` together — one knob.                                      |
| `snapshot`   | `boolean`             | `true`  | 0.1.139+. Write + honour the `$snapshot` marker (see above).                 |

`$relevance=1\|0` rides under the `search` gate: it round-trips the runtime `ignoreSortersWhenSearched` flag, emitted only while a search term is present AND the flag differs from the table's configured `ignoreSortersWhenSearched` default — so a link shared mid-search reproduces the sharer's ranking. `stateToUrlQueryString` takes it as `state.ignoreSorters` + `defaults.defaultIgnoreSorters`; `urlQueryStringToState` returns it as `snapshot.ignoreSorters` (omitted when the URL carries no explicit value). See [sorting-pagination.md](sorting-pagination.md#search-relevance-suppression).

## URL helpers

```typescript
import { stateToUrlQueryString, urlQueryStringToState } from "@atscript/ui-table";

const s = stateToUrlQueryString(
  { filters, sorters, page, itemsPerPage, searchTerm },
  { defaultItemsPerPage: 25, sync: { pagination: false } },
);
// "status=active&$sort=-createdAt&$snapshot"

const snapshot = urlQueryStringToState(s, {
  knownFields: ["status", "createdAt"], // optional; gates unknown paths
  sync: { pagination: false },
});
// { filters, sorters, skip?, searchTerm, snapshot?: true, unsupported?: UnsupportedFilter[], residual?: FilterExpr[],
//   unknown?: FilterExpr[], unknownSorters?: SortControl[] }
```

**Router-form helpers (0.1.148+)**, pure and framework-free, in `@atscript/ui-table`: `stateToUrlQueryRecord(state, defaults, opts?)` → a `{ query }` record for `<RouterLink :to>` / `router.push` (same content as `stateToUrlQueryString`; a repeated key is an array, an operator-bearing filter key a `null` value), and `urlQueryRecordToString(query, opts?)` (its inverse). `opts` = `{ prefix?, preserveKeys? }`. Dates link raw / relative (`createdAt>='today-6'`).

Both honour `UrlQuerySync` symmetrically. The encoder reuses `buildTableQuery` for the filter/sort/search shape and appends `$skip` / `$limit` for pagination. The decoder produces a `UrlQueryStateSnapshot` (`skip` is the raw record offset — consumer computes `page = floor(skip / itemsPerPage) + 1`; `snapshot: true` means clear every gate-owned filter/sorter before applying — use `gateOwns`; `unsupported` (0.1.139+) lists left-out filter pieces — the parser never warns, report them yourself; `residual` (0.1.140+) holds the carried pieces — `unsupported` then lists only the lost ones — pass them to the encoder as `residualFilters`; `sync.residual: false` disables both directions; `unknown` / `unknownSorters` (0.1.141+) hold what named a field outside `knownFields` — a bare `field=value` is not listed, it may be a host flag).

## Preset model

`PresetSnapshot` is the in-memory dict form that runtime state holds — keys for each aspect (`columns`, `filters`, `filterOps`, `sorters`, `itemsPerPage`) and values for each one present. `PresetSnapshotWire` is the entries-array form sent over the wire (atscript can't validate `Record<string, T>`). Use `toWireSnapshot(snap)` / `fromWireSnapshot(wire)` at the boundary:

```typescript
import { toWireSnapshot, fromWireSnapshot } from "@atscript/ui-table";

const wire = toWireSnapshot(snapshot); // dict → entries (sorted by `field` for stable equality)
const snap = fromWireSnapshot(wire); // entries → dict
```

## Per-aspect opt-in

```typescript
export const PRESET_ASPECTS = [
  "columns",
  "filters",
  "filterOps",
  "sorters",
  "itemsPerPage",
] as const;
export type PresetAspect = (typeof PRESET_ASPECTS)[number];
```

Per invariant 8, a snapshot's set of present keys claims those aspects; absent keys leave that slice untouched on apply. A "columns-only" preset doesn't dirty when filters change; a "filter-only" preset doesn't dirty when columns reorder.

App-level aspect availability is set via `<AsTableRoot :preset.aspects>` (default `['columns','filters','filterOps','sorters']`). Add `'itemsPerPage'` for paginated tables; drop any aspect the app doesn't use.

`<AsTableRoot :preset.systemAspects>` (since 0.1.133) narrows what a SYSTEM preset owns — intersected with `aspects`, default all of them. With `systemAspects: ['filterOps']`, switching between filter-only system views leaves the user's columns, widths, displayed filters, sorters and page size alone, and the system preset's dirty baseline ignores those aspects. User and public presets keep owning whatever their snapshot claims. Exposed as `state.preset.systemAspects`.

A snapshot aspect that is present but EMPTY (`filterOps: {}`, `sorters: []`) is owned-and-empty: applying it CLEARS that slice. An absent key leaves the slice untouched. `toWireSnapshot` / `fromWireSnapshot` preserve the distinction in both directions since 0.1.133.

`AspectMask` (`Partial<Record<PresetAspect, boolean>>`) is used by `captureSnapshot(mask?)` to opt-in/out per aspect at capture time. Intersected with `availableAspects` — unavailable aspects never leak in.

`derivePresetAspects(content)` returns the array of present keys in canonical order (matches `PRESET_ASPECTS` order). Stamped on the server-side row's `aspects` column on every preset write so the picker can render aspect icons without loading the snapshot blob.

## Three preset kinds

| Kind             | Id prefix                                 | Persisted | Visible to                          |
| ---------------- | ----------------------------------------- | --------- | ----------------------------------- |
| **system**       | `sys:`                                    | no        | everyone (always materialised)      |
| **user-private** | (uuid) — `type='preset' AND public=false` | yes       | row owner only                      |
| **public**       | (uuid) — `type='preset' AND public=true`  | yes       | all users on same `(app, tableKey)` |

Reserved id prefixes (invariant 9):

| Prefix | Use                                                       |
| ------ | --------------------------------------------------------- |
| `sys:` | Synthetic system presets; client-only.                    |
| `uc:`  | `userConf` deterministic id `uc:<user>:<app>:<tableKey>`. |
| `ac:`  | `appConf` deterministic id `ac:<user>:<app>`.             |

Client writes targeting these prefixes are rejected by the server controller (`reserved_id` error code).

System presets are configured via `<AsTableRoot :preset.systemPresets>`:

```typescript
const systemPresets: SystemPresetInput[] = [
  { id: "standard", label: "Default" }, // override Standard label
  {
    id: "monitoring",
    label: "Live Monitor",
    content: { sorters: [{ field: "createdAt", direction: "desc" }] },
  },
];
```

`resolveSystemPresets(input?)` places Standard at index 0, then named presets in array order. Auto-prefix: `id: "monitoring"` becomes `sys:monitoring`. Duplicate ids are dropped (first wins) with a console.warn.

## userConf

Per-user, per-table config row (`type='userConf'`), deterministic id `uc:<user>:<app>:<tableKey>`.

```typescript
interface UserConfData {
  defaultPresetId?: string; // pin a preset (system or stored)
  favPresetIds?: string[]; // favorite-pin list
}
```

Stamped client-side via `usePresets.setDefault(id)` / `setFavorites(ids)` / `toggleFav(id)`. Read it through `state.preset.favoriteIds` (`ReadonlySet`) / `state.preset.defaultId` (as stored, may be stale) — 0.1.208+, also on `usePresets` — never cast `userConf.data` yourself.

Bootstrap resolution: pinned `defaultPresetId` if it still references a known preset, else `STANDARD_PRESET_ID`. Stale ids are left intact (may reactivate if the preset returns).

## appConf

Per-user, app-wide config row (`type='appConf'`), deterministic id `ac:<user>:<app>`.

```typescript
interface AppConfData {
  appearance?: "system" | "light" | "dark";
  language?: string; // BCP-47, max 5 chars
  timezone?: string; // IANA, max 64 chars
  density?: "compact" | "cozy" | "comfortable";
  dateFormat?: "iso" | "us" | "eu";
  firstDayOfWeek?: 0 | 1 | 6;
  customJson?: string; // app-specific escape hatch, max 1024 chars
}
```

Read via `useAppPrefs`. Cells call `provideCellLocale` with `language` + `timezone`.

## usePresets composable

Public composable — powers `<AsPresetPicker>` internally.

```typescript
const presetsHandle = usePresets({
  url: "/api/db/_presets",
  tableKey: "products",
  app: "shop", // defaults to inject(AS_PRESETS_APP)
  systemPresets,
  autoLoad: true, // default
});
```

Returns:

| Field                                  | Type                                                               | Notes                                                                    |
| -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `presets`                              | `ShallowRef<AsPresetEntryRow[]>`                                   | Owned + public rows for `(app, tableKey)`.                               |
| `presetsById`                          | `ComputedRef<Map<string, AsPresetEntryRow>>`                       | O(1) lookup.                                                             |
| `userConf`                             | `ShallowRef<AsPresetEntryRow \| null>`                             | This user's `type='userConf'` row.                                       |
| `favoriteIds` / `defaultId`            | `ComputedRef<ReadonlySet<string>>` / `ComputedRef<string \| null>` | 0.1.208+. `userConf.favPresetIds` / `.defaultPresetId` (as stored).      |
| `capabilities`                         | `Ref<PresetCapabilities \| null>`                                  | `{ canPublish, presetLimit, userId }`.                                   |
| `systemPresets`                        | `ComputedRef<SystemPreset[]>`                                      | Resolved order (Standard first).                                         |
| `available`                            | `ComputedRef<boolean>`                                             | False on 401/403/404 (404 = controller not mounted) — UI hides itself.   |
| `loading`                              | `Ref<boolean>`                                                     | Preset rows only (caps never hold it, 0.1.153); false on a cache hit.    |
| `error`                                | `Ref<unknown>`                                                     | Last non-auth error; mutator failures set it too (0.1.133) and rethrow.  |
| `currentUser`                          | `ComputedRef<string \| null>`                                      | From capabilities or row scan.                                           |
| `activePresetId`                       | `Ref<string \| null>`                                              | Owned by the table state, not auto-resolved here.                        |
| `activePreset`                         | `ComputedRef<ActivePresetView \| null>`                            | `{ kind: 'system' \| 'stored', entry }`.                                 |
| `isOwned(id)`                          | `(id: string) => boolean`                                          | False for system. True for private. Public: only if owner.               |
| `reload()`                             | `() => Promise<void>`                                              |                                                                          |
| `batch(fn)`                            | `<T>(fn) => Promise<T>`                                            | Defer trailing reloads until `fn` resolves; one coalesced reload at end. |
| `savePreset(snapshot)`                 | overwrite active                                                   | Throws on system preset.                                                 |
| `savePresetAs(label, snapshot, opts?)` | `{ public?: boolean }`                                             | Returns new id; sets `activePresetId`.                                   |
| `renamePreset(id, label)`              | —                                                                  | Throws on system.                                                        |
| `deletePreset(id)`                     | —                                                                  | Throws on system. Active id falls back to Standard.                      |
| `togglePublic(id)`                     | —                                                                  | Throws on system.                                                        |
| `setDefault(id \| null)`               | —                                                                  | Writes `userConf.defaultPresetId`.                                       |
| `toggleFav(id)`                        | —                                                                  | Writes `userConf.favPresetIds`.                                          |
| `setFavorites(ids)`                    | —                                                                  | Replace full list (one round-trip).                                      |

Mutators trigger a follow-up reload — `batch(fn)` collapses N round-trips when the manage dialog flushes several edits at once.

### Presets session cache (since 0.1.153)

Active only in the browser AND after the app called `setMetaCacheIdentity()` (from `@atscript/ui`). Keyed by `(presets url, app, tableKey)`.

| #   | Rule                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Capabilities never hold the first data query (cache or not) — only preset rows + tableDef do. `capabilities` may be `null` briefly after the gate opens; `loading` = rows only.         |
| 2   | Re-mount applies cached rows synchronously; no request inside the max age (default 30 s), background refresh after it. A refresh updates the list, never re-applies the default preset. |
| 3   | Capabilities: one request per key per session. One shared db `Client` per presets URL (one `_presets/meta` for all writes).                                                             |
| 4   | A write (any mutator) refreshes the shared entry → other mounted tables on the same key update; other tabs of the same identity refresh via `BroadcastChannel("as-presets")`.           |
| 5   | Dropped on `resetMetaCache()` / identity change, and when rows' owner ≠ `capabilities.userId` (session changed without `setMetaCacheIdentity`). Failures/denied never cached.           |
| 6   | Knobs (`@atscript/ui-table`): `setPresetsCacheMaxAge(ms)` (`0` = always revalidate, `< 0` = off), `invalidatePresetsCache()` after out-of-band preset changes.                          |
| 7   | Since 0.1.154: LRU of 100 scopes (fixed, no setting); a scope a mounted table is subscribed to is never dropped; a dropped scope just reloads on the next mount.                        |

DON'T rely on the cache without binding identity on login, logout AND every current-user reload — that is what keeps user A's private presets from user B after an in-tab sign-in.

## useAppPrefs composable

Singleton-per-`(app, url)`. Multiple calls share one underlying instance.

```typescript
const { prefs, save } = useAppPrefs({
  url: "/api/db/_presets",
  app: "shop", // defaults to inject(AS_PRESETS_APP)
  autoLoad: true, // default
  cache: true, // default — localStorage cache for instant paint
});
```

| Field         | Type                                             | Notes                                                   |
| ------------- | ------------------------------------------------ | ------------------------------------------------------- |
| `prefs`       | `WritableComputedRef<AppConfData>`               | Non-null `{}` until first load. Mutate via `save` only. |
| `loading`     | `Ref<boolean>`                                   |                                                         |
| `error`       | `Ref<unknown>`                                   | Last non-auth error.                                    |
| `available`   | `ComputedRef<boolean>`                           | False on 401/403/404.                                   |
| `reload()`    | `() => Promise<void>`                            |                                                         |
| `save(patch)` | `(patch: Partial<AppConfData>) => Promise<void>` | Optimistic shallow merge; rollback on error.            |
| `reset()`     | `() => void`                                     | Drop in-memory + cached state (sign-out flow).          |

Cross-instance sync: `useEventBus` (in-window) + `BroadcastChannel` (cross-tab). One save propagates to every `useAppPrefs(app, *)` mount, including a different `url`.

`disposeAppPrefs(app, url)` is a test escape hatch — tears down the singleton.

## useLocalDraft composable

Opt-in localStorage overlay for in-progress edits. Survives reloads; cleared when the user explicitly applies / saves a preset.

```typescript
const draft = useLocalDraft({
  app: "shop",
  tableKey: "products",
  enabled: true, // or a Ref<boolean>
  availableAspects: ["columns", "filters", "sorters"], // persisted slices
  debounceMs: 300, // optional
  scope: () => session.userId, // since 0.1.133 — identity the draft is keyed under
});
```

| Method                                   | Effect                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `hydrate(applied)`                       | Layer the persisted draft over `applied` and return merged snapshot.                                                |
| `watchAndPersist(getCurrent, getActive)` | Debounced watcher: writes to localStorage on each change; removes the entry when current matches the active preset. |
| `clear()`                                | Drop the localStorage entry.                                                                                        |
| `readDraft()`                            | Raw `PresetDraft \| null` from storage.                                                                             |

Storage key format: `as-table-draft:${app}:${scope}:${tableKey}` when `scope` is set, `as-table-draft:${app}:${tableKey}` when it is not. `filterOps` / `searchTerm` / `pagination` are NOT persisted in drafts by design.

**Pass the signed-in user's id as `scope` whenever drafts are on** — without it a shared browser restores the previous user's draft. `scope` is reactive: changing it moves reads and writes to the new key without touching the old one. Via the component: `<AsTableRoot :preset="{ ..., persistDrafts: true, draftScope: userId }">`.

Enable per table via `<AsTableRoot :preset="{ ..., persistDrafts: true }"`. Inert when `enabled=false`.

## AsPresetPicker

Tier-1 dropdown picker. Renders the presets menu (Save / Save as / Reset / Manage) when `state.preset.available.value` is true; renders nothing otherwise.

Reads from `state.preset` (the `PresetSurface` on `ReactiveTableState`):

| Field            | Type                                       | Use in picker                                                                        |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `presets`        | `ShallowRef<AsPresetEntryRow[]>`           | Menu list of stored presets.                                                         |
| `systemPresets`  | `ComputedRef<SystemPreset[]>`              | Always-present `sys:*` entries above stored.                                         |
| `activeId`       | `Ref<string \| null>`                      | Highlighted item.                                                                    |
| `activeSnapshot` | `ComputedRef<PresetSnapshot>`              | Dirty baseline — pruned of fields the caller cannot read (0.1.141+).                 |
| `isDirty`        | `ComputedRef<boolean>`                     | Unsaved indicator.                                                                   |
| `droppedFields`  | `ComputedRef<DroppedFieldsReport \| null>` | Quiet "fields not available" note (0.1.141+) — [hidden-fields.md](hidden-fields.md). |
| `canSaveActive`  | `ComputedRef<boolean>`                     | Gates "Save".                                                                        |

Mutators called from menu items:

```typescript
state.preset.apply(idOrSnapshot);
state.preset.resetActive();
state.preset.saveActive();
state.preset.saveAs(label, { aspects?: AspectMask, public?: boolean });
state.preset.rename(id, label);
state.preset.remove(id);
state.preset.togglePublic(id);
state.preset.setDefault(id | null);
state.preset.toggleFav(id);
state.preset.batch(fn);
```

Since 0.1.133 `state.preset.lastError` is the SINGLE channel for preset write failures: a mutator clears it only when it is the OUTERMOST call, records the failure there **and rethrows**. `batch()` is an outer frame, so a failure early in a batch survives later writes inside it (the batch's last failure wins). Callers must handle the rejection: the picker keeps its popover open and renders the message, and the manage dialog keeps failed edits staged, stays open and only closes when every write succeeded.

`usePresets().error` is the LOAD channel only — mutator failures rethrow and are not mirrored there.

`<AsPresetDialog>` (Tier-2) opens for rename / delete / public-toggle / favorite / default management — bound to `state.preset.dialogOpen`. Override via `controls.presetDialog`.

## Dirty detection

```typescript
import { isDirtyAgainst } from "@atscript/ui-table";

const dirty = isDirtyAgainst(activeSnapshot, currentSnapshot);
```

Returns whether the current snapshot diverges from the active preset, scoped to the aspects the active preset claims. A column-only preset stays clean while filters change; a filter-ops-only preset doesn't dirty when columns reorder.

| #   | Rule (0.1.142+)                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `state.preset.activeSnapshot` is CANONICAL (pruned + `canonicalPresetSnapshot`): no width equal to its column's default or on a non-column path, no emptied width map, no filter field with nothing filled.                                                    |
| D2  | So a preset pinning `{ name: '10em' }` on a `10em`-default column stays clean; resizing away is dirty, back is clean. A genuine override (≠ default) stays an override.                                                                                        |
| D3  | Preset apply writes `compactFieldFilters(filterOps)` — `{ f: [] }` never reaches `state.filters`; `setFieldFilter` removes a field whose conditions are all unfilled. Clearing a field the preset FILLED is still dirty.                                       |
| D4  | The stored row is untouched and capture still writes overrides only (presets follow metadata defaults). Diffing a stored snapshot yourself → `canonicalPresetSnapshot(snapshot, defaultWidths)` with `defaultWidths` = each `state.columnWidths` entry's `.d`. |

## Server-side AsPresetsController

`@atscript/moost-ui-presets`. Abstract class.

```typescript
import { AsPresetsController, AsPresetEntry } from "@atscript/moost-ui-presets";
import { Inherit } from "moost";

@Inherit()
export class MyPresetsController extends AsPresetsController {
  protected async getCurrentUser(): Promise<string> {
    // Required override. Pull from session / JWT / etc.
    return this.session.userId;
  }

  protected override async canPublishPresets(
    app: string,
    tableKey: string,
    user: string,
  ): Promise<boolean> {
    return user === "admin"; // default: true
  }

  protected override async getMaxPresetsPerUser(
    app: string,
    tableKey: string,
    user: string,
  ): Promise<number> {
    return 25; // default: 10
  }

  protected override async getUserLabel(user: string): Promise<string | undefined> {
    return await this.users.getDisplayName(user); // stamped on each row
  }
}
```

`AsPresetsController<T = typeof AsPresetEntry>` extends `AsDbController<T>` (cross-link atscript-db skill `references/moost-db.md`). Overrides:

| Hook                            | Default             | When to override                                             |
| ------------------------------- | ------------------- | ------------------------------------------------------------ |
| `getCurrentUser()`              | **abstract**        | Always required. Returns opaque user id string.              |
| `getUserLabel(user)`            | returns `undefined` | Stamp display label per row. Re-resolved on every update.    |
| `canPublishPresets(a, t, u)`    | returns `true`      | Restrict public-preset creation (tiered / role / per-table). |
| `getMaxPresetsPerUser(a, t, u)` | returns `10`        | Override cap per user / app / table.                         |

The `AsPresetEntry` row schema and its indexes ship inside `@atscript/moost-ui-presets`. When you extend `AsPresetsController`, you inherit the type and the database table — see the package source if you need the exact column list. `updatedAt` is `number.timestamp.updated` (since 0.1.154, needs `@atscript/db` ≥ 0.1.156): the controller stamps it on insert, the db on every update — also updates your own code makes through the table; same column type and default as before, no schema change. Cross-link: atscript skill for `.as` syntax; atscript-db skill for `@db.*` semantics.

## REST endpoints

Inherited from `AsDbController` plus the extra capabilities endpoint:

| Method | Path                           | Purpose                                                                                |
| ------ | ------------------------------ | -------------------------------------------------------------------------------------- |
| GET    | `/capabilities?app=&tableKey=` | Returns `PresetCapabilities` `{ canPublish, presetLimit, userId }`.                    |
| GET    | `/` (and other moost-db CRUD)  | List rows; read gate applied via `transformFilter`.                                    |
| POST   | `/`                            | Insert. Server stamps `user`, `userLabel`, `aspects`, derived `label` / `publicLabel`. |
| PATCH  | `/:id`                         | Update. Shallow merge of `data`; identity fields immutable.                            |
| DELETE | `/:id`                         | Remove. Owner check; system ids rejected.                                              |

Cross-link the atscript-db skill `references/moost-db.md` for the full CRUD URL syntax and `AsDbController` hooks.

## Server enforces

What the controller enforces on writes — useful when you're building a custom client or debugging rejected requests:

- Reserved id prefixes (`sys:`, `uc:`, `ac:`) are rejected on client writes.
- Per-user preset cap (default 10, override `getMaxPresetsPerUser`).
- Public-label uniqueness on `(app, tableKey)` — composite unique index plus pre-write check.
- `type`, `user`, `app`, `tableKey` are immutable after create.
- `data` patches are shallow-merged; `user` / `userLabel` are stamped from session and can't be spoofed.
- Public-create is gated by `canPublishPresets`; private → public is the trigger (already-public rows are grandfathered).
- Bulk verbs (`insertMany`, `update`, `updateMany`, `replace`, `replaceMany`) are disabled.

Client errors surface as `PresetsHttpError`; on a rejected write the server may return codes like `preset_limit_reached`, `public_name_conflict`, `reserved_id`, `publish_forbidden`, or `action_unsupported` — switch on those if you build a custom error display.

## Wiring a Moost controller

```typescript
// src/_presets.controller.ts
import { AsPresetsController } from "@atscript/moost-ui-presets";
import { Inherit, Controller, Injectable } from "moost";

@Injectable()
@Controller("/api/db/_presets")
@Inherit()
export class PresetsController extends AsPresetsController {
  constructor(private readonly session: SessionService) {
    super();
  }
  protected async getCurrentUser(): Promise<string> {
    return this.session.userId;
  }
}
```

Mount in the Moost app; schema-sync via `DbSpace` (atscript-db). Then on the client:

```vue
<AsTableRoot
  url="/api/db/tables/products"
  :preset="{ url: '/api/db/_presets', tableKey: 'products', persistDrafts: true }"
/>
```

The default `<AsPresetPicker>` is not rendered automatically — drop one in the toolbar:

```vue
<AsTableActions />
<AsPresetPicker />
<AsFilters />
```

## PresetsClient

Framework-agnostic wire client (from `@atscript/ui-table`). Stateless; the Vue composable holds reactive state.

```typescript
import { PresetsClient, isUnavailableError, PresetsHttpError } from "@atscript/ui-table";

const client = new PresetsClient({
  url: "/api/db/_presets",
  app: "shop",
  tableKey: "products",
  // either pass `client: Client` directly, or supply `clientFactory: (url) => Client`.
});

const list = await client.list({ capabilities: true });
// { presets, userConf, capabilities, denied }
```

Methods:

| Method                                             | Notes                                                                                    |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `list({ capabilities? })`                          | Returns `{ presets, userConf, capabilities, denied }`. `capabilities=false` skips fetch. |
| `loadCapabilities()`                               | Standalone `/capabilities` request.                                                      |
| `savePreset(id, label, snapshot)`                  | Update existing.                                                                         |
| `savePresetAs(label, snapshot, { public? })`       | Insert; returns `{ id }`.                                                                |
| `renamePreset(id, label)` / `setPublic(id, value)` | Targeted PATCH calls.                                                                    |
| `deletePreset(id)`                                 | DELETE.                                                                                  |
| `upsertUserConf(existing, patch, user?)`           | Insert or update based on existing-row presence.                                         |

`isUnavailableError(err)` returns `true` for HTTP 401/403 **and 404** across `ClientError` and `PresetsHttpError` — 404 means the presets controller is not mounted on this server, which is "feature unavailable", not an error. `available` / `denied` semantics rely on this. `isAuthError` is a deprecated alias kept for compatibility (same behaviour, 404 included) since 0.1.133.

`AppPrefsClient` is the analogous client for `appConf` reads/writes — used internally by `useAppPrefs`.
