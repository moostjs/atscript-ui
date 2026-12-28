---
description: The types and functions of @atscript/ui-table for saved views and user settings - what a view holds, the rows on the server, drafts, hidden fields and the HTTP clients.
package: "@atscript/ui-table"
outline: [2, 3]
---

# Presets & Preferences

A saved view of a table is called a preset in the code. This page has the types and functions of [`@atscript/ui-table`](/api/ui-table) for them, and for the settings of a user. A table needs only its option `preset`: see [Saved Views](/tables/presets). You need this page for views without our tables, for a script, or for a test.

```ts
import { PresetsClient } from "@atscript/ui-table";

const client = new PresetsClient({ url: "/api/presets", app: "shop", tableKey: "orders" });
const { presets } = await client.list();
const { id } = await client.savePresetAs("Due first", {
  sorters: [{ field: "due", direction: "asc" }],
});
```

The endpoint is in [`@atscript/moost-ui-presets`](/api/moost-ui-presets).

## What a view holds

### `PresetSnapshot` {#presetsnapshot}

```typescript
interface PresetSnapshot {
  columns?: {
    /** The visible columns, in their order. */
    columnNames: string[];
    /** Only those that the user has resized: `{ total: "120px" }`. */
    columnWidths?: Record<string, string>;
  };
  /** The columns that have a filter input. */
  filters?: string[];
  /** The conditions themselves. */
  filterOps?: FieldFilters;
  sorters?: SortControl[];
  itemsPerPage?: number;
  /** The groups and totals of a table with totals. */
  grouping?: TableGroupingInput;
  /** What is chosen in charts, by their `name`: `{ main: { by: "country" } }`. */
  charts?: TableCharts;
}
```

Each key is one part of a view. **A missing part and an empty one are different:** `{ filterOps: {} }` removes all filters, `{}` leaves them as they are.

```typescript
type PresetAspect =
  | "columns"
  | "filters"
  | "filterOps"
  | "sorters"
  | "itemsPerPage"
  | "grouping"
  | "charts";
const PRESET_ASPECTS: readonly PresetAspect[];

/** Which parts a view has. */
function derivePresetAspects(content: unknown): PresetAspect[];

/** Which parts to save. A missing one counts as `false`. */
type AspectMask = Partial<Record<PresetAspect, boolean>>;
```

### `SystemPresetInput` {#presets-system-presets}

A view that your app brings, in the option `preset.systemPresets`. Users cannot change it.

| Option    | Default                  | Meaning                               |
| --------- | ------------------------ | ------------------------------------- |
| `id`      | required                 | `"open"`. It becomes `"sys:open"`     |
| `label`   | required                 | The name in the menu                  |
| `content` | `{}`: it changes nothing | A [`PresetSnapshot`](#presetsnapshot) |

```typescript
/** The list as a table has it, with the view "Standard" before the others. */
function resolveSystemPresets(input?: SystemPresetInput[], t?: UiT): SystemPreset[];

interface SystemPreset {
  id: string;
  label: string;
  content: PresetSnapshot;
}
```

An entry with the id `"standard"` replaces the view "Standard". Of two entries with one id, the first counts. Guide: [Views of your app](/tables/presets#what-a-system-preset-owns).

### Ids {#presets-id-helpers}

```typescript
/** Whether a view is one of your app. */
function isSystemPresetId(id: string | null | undefined): boolean;
/** `"open"` → `"sys:open"` */
function normaliseSystemPresetId(id: string): string;
/** The id of the record with the favorites and the default view of a user. */
function userConfId(user: string, app: string, tableKey: string): string;
/** The id of the record with the settings of a user. */
function appConfId(user: string, app: string): string;

const STANDARD_PRESET_ID: "sys:standard";
const SYSTEM_PRESET_PREFIX: "sys:";
const USER_CONF_PREFIX: "uc:";
const APP_CONF_PREFIX: "ac:";
/** All three. The server refuses a new view whose id begins with one. */
const RESERVED_ID_PREFIXES: readonly ["sys:", "uc:", "ac:"];
```

## Compare views {#presets-dirty-detection}

```typescript
/** Whether `current` differs from `active`, in the parts that `active` has. */
function isDirtyAgainst(active: PresetSnapshot, current: PresetSnapshot): boolean;

/** A view as a table would save it: without empty filters and default widths. Compare this one. */
function canonicalPresetSnapshot(
  snapshot: PresetSnapshot,
  defaultWidths: Readonly<Record<string, string>>,
): PresetSnapshot;

/** JSON with sorted keys: the same text for the same content. */
function stableStringify(value: unknown): string;
```

Guide: [What counts as a change](/tables/preset-rules#what-counts-as-a-change).

## Drafts {#presets-local-draft}

What a table with `persistDrafts` keeps in the browser.

```typescript
/** A view without its conditions: they are never in a draft. */
type PresetDraft = Omit<PresetSnapshot, "filterOps">;
type DraftPersistedAspect =
  | "columns"
  | "filters"
  | "sorters"
  | "itemsPerPage"
  | "grouping"
  | "charts";
const DRAFT_PERSISTED_ASPECTS: readonly DraftPersistedAspect[];

/** Only the parts in `availableAspects`. */
function serializeDraft(
  snapshot: PresetSnapshot,
  availableAspects: readonly PresetAspect[],
): PresetDraft;
function deserializeDraft(
  draft: PresetDraft,
  availableAspects: readonly PresetAspect[],
): PresetSnapshot;

function isEmptyDraft(draft: PresetDraft): boolean;
/** Whether there is no difference left to keep. */
function draftMatchesPreset(
  draft: PresetDraft,
  presetSnapshot: PresetSnapshot,
  availableAspects: readonly PresetAspect[],
): boolean;
```

Guide: [Keep changes that are not saved](/tables/preset-rules#drafts).

## Fields a user may not see {#hidden-field-pruning}

A view or a link can name a field that is gone, or hidden for this user. A table takes it out with these functions. Guide: [Fields Hidden by Role](/tables/hidden-fields).

```typescript
/** Takes unknown fields out of a view. Without any column left, all columns are shown. */
function prunePresetSnapshot(
  snapshot: PresetSnapshot,
  known: KnownFields,
): { snapshot: PresetSnapshot; dropped: DroppedFields | null };

/** The same for conditions over several columns. One with an unknown field goes as a whole. */
function pruneResidualFilters(
  exprs: FilterExpr[],
  known: ReadonlySet<string>,
): { kept: FilterExpr[]; dropped: DroppedFields | null };

/** Puts them back before a view is saved, so that it loses nothing for others. */
function restoreDroppedEntries(captured: PresetSnapshot, dropped: DroppedFields): PresetSnapshot;

interface KnownFields {
  /** All columns, your own ones too. */
  columns: ReadonlySet<string>;
  /** Only those of the server: they can have filters. */
  server: ReadonlySet<string>;
  /** For a table with totals: `(input) => resolveGrouping(input, tableDef)`. */
  resolveGrouping?: (grouping: TableGroupingInput) => {
    grouping: TableGrouping;
    dropped: DroppedGrouping | null;
  };
}
```

### `DroppedFields` {#droppedfields}

What was left out. A table hands it to your listener, `@fields-dropped` in Vue and `onFieldsDropped` in React.

```typescript
interface DroppedFields {
  /** All fields, each once. */
  fields: string[];
  columns: string[];
  /** Filter inputs. */
  filterFields: string[];
  /** Conditions. **The table shows more rows than was meant.** */
  filters: FieldFilters;
  residual: FilterExpr[];
  sorters: SortControl[];
  /** Levels and totals. */
  grouping?: DroppedGrouping;
}
```

The types of the groups are in [Groups and totals](/api/ui-table#tablegrouping).

A lost column width alone is not reported: `dropped` is then `null`.

## On the server {#presets-http-clients}

### `PresetsClient` {#presetsclient}

```typescript
class PresetsClient {
  constructor(cfg: PresetsClientConfig);

  /** The own and the public views. */
  list(opts?: { capabilities?: boolean }): Promise<PresetsListResult>;
  loadCapabilities(): Promise<PresetCapabilities>;

  /** A new view. The server makes its id. */
  savePresetAs(
    label: string,
    snapshot: PresetSnapshot,
    opts?: PresetsSaveAsOptions,
  ): Promise<PresetsSaveResult>;
  /** Replaces the content of a view. */
  savePreset(id: string, label: string, snapshot: PresetSnapshot): Promise<void>;
  renamePreset(id: string, label: string): Promise<void>;
  setPublic(id: string, value: boolean): Promise<void>;
  deletePreset(id: string): Promise<void>;
  /** Favorites and default view. `existing` is `userConf` of `list()`. */
  upsertUserConf(
    existing: AsPresetEntryRow | null,
    patch: Partial<UserConfData>,
    user?: string,
  ): Promise<void>;
}

interface PresetsListResult {
  presets: AsPresetEntryRow[];
  userConf: AsPresetEntryRow | null;
  /** `null` if it could not be loaded, `undefined` if you did not ask for it. */
  capabilities: PresetCapabilities | null | undefined;
  /** The server answered 401, 403 or 404: this user has no saved views. The lists are empty. */
  denied: boolean;
}

interface PresetsSaveAsOptions {
  /** For all users. */
  public?: boolean;
}
interface PresetsSaveResult {
  id: string;
}
```

Every call is a request. `list()` also asks what the user may do; `{ capabilities: false }` saves that. All others throw when the server refuses: see [the answers](/api/errors#presets).

#### `PresetsClientConfig`

| Option          | Default             | Meaning                                                                                                                              |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `url`           | required            | Where the controller is: `"/api/presets"`                                                                                            |
| `app`           | required            | The name of your app                                                                                                                 |
| `tableKey`      | required            | The name of the table                                                                                                                |
| `clientFactory` | that of the app     | Makes the [HTTP client](/api/ui-clients#clientfactory), for example with a token                                                     |
| `client`        | none                | A client that is ready. It wins over `clientFactory`                                                                                 |
| `locale`        | that of the browser | The language of the answers: `"de"`, or a function that returns it (type `PresetsLocale`). Not with a `client`: that one has its own |
| `fetch`         | that of the client  | Another `fetch` for `loadCapabilities()` alone                                                                                       |

### Rows and answers {#presets-application-types}

```typescript
interface AsPresetEntryRow {
  id: string;
  /** A view, or the record of a user for one table or for the app. */
  type: "preset" | "userConf" | "appConf";
  app: string;
  tableKey?: string;
  user: string;
  userLabel?: string;
  public?: boolean;
  label?: string;
  publicLabel?: string;
  aspects?: PresetAspect[];
  data: AsPresetEntryData;
  createdAt: number;
  updatedAt: number;
}

type AsPresetEntryData = PresetData | UserConfData | AppConfData;

interface PresetData {
  label: string;
  content?: PresetSnapshotWire;
}
interface UserConfData {
  defaultPresetId?: string;
  favPresetIds?: string[];
}

/** What the user may do. */
interface PresetCapabilities {
  canPublish: boolean;
  /** How many views a user may have for one table. */
  presetLimit: number;
  userId: string;
  /** What this server stores in a view. Missing on an older one: a table then sends no `charts`. */
  aspects?: readonly PresetAspect[];
}
```

The settings of a user, `AppConfData`, are explained in [Settings of the User](/tables/app-prefs#the-settings):

```typescript
interface AppConfData {
  appearance?: "system" | "light" | "dark";
  language?: string;
  timezone?: string;
  density?: "compact" | "cozy" | "comfortable";
  dateFormat?: "iso" | "us" | "eu";
  firstDayOfWeek?: 0 | 1 | 6;
  customJson?: string;
}
```

`AsPresetsErrorCode` has the codes of the refusals, and `PresetLimitReachedBody` is the body of `preset_limit_reached`, with `limit` and `count`. [Errors](/api/errors#presets) lists them.

### `toWireSnapshot()`, `fromWireSnapshot()` {#towiresnapshot}

```typescript
function toWireSnapshot(snapshot: PresetSnapshot): PresetSnapshotWire;
function fromWireSnapshot(wire: PresetSnapshotWire): PresetSnapshot;

interface PresetSnapshotWire {
  columns?: { columnNames: string[]; columnWidths?: PresetColumnWidthEntry[] };
  filters?: string[];
  filterOps?: PresetFilterOpEntry[];
  sorters?: PresetSorterEntry[];
  itemsPerPage?: number;
  grouping?: PresetGrouping;
  charts?: PresetChartEntry[];
}
interface PresetColumnWidthEntry {
  field: string;
  width: string;
}
interface PresetFilterOpEntry {
  field: string;
  conditions: FilterCondition[];
}
interface PresetSorterEntry {
  field: string;
  direction: "asc" | "desc";
}
interface PresetGrouping {
  by: GroupingField[];
  totals?: GroupingTotal[];
  sort?: GroupingSort;
}
interface PresetChartEntry {
  /** The `name` of the chart. */
  name: string;
  by?: string;
  total?: string;
}
```

The database stores a list where a `PresetSnapshot` has a column as a key. `PresetsClient` converts what you save. The `data.content` of a row that you load is in this form.

### `AppPrefsClient` {#appprefsclient}

```typescript
class AppPrefsClient {
  constructor(cfg: AppPrefsClientConfig);
  load(): Promise<AppPrefsLoadResult>;
  /** Changes only the settings in `patch`. `existing` is `row` of `load()`. */
  save(
    existing: AsPresetEntryRow | null,
    patch: Partial<AppConfData>,
    user?: string,
  ): Promise<string | null>;
}

interface AppPrefsLoadResult {
  row: AsPresetEntryRow | null;
  prefs: AppConfData | null;
  /** The server answered 401, 403 or 404. */
  denied: boolean;
}
```

The settings of the user, at the same address. In a page, use `useAppPrefs()` of the package for [Vue](/api/vue-table-state#useappprefs) or [React](/api/react-table-state#useappprefs). `AppPrefsClientConfig` has `url`, `app`, `client`, `clientFactory` and `locale` of [`PresetsClientConfig`](#presetsclient).

### `isUnavailableError()` {#isunavailableerror}

```typescript
function isUnavailableError(err: unknown): boolean;

class PresetsHttpError extends Error {
  readonly status: number;
}
```

Whether an error means 401, 403 or 404. `loadCapabilities()` throws a `PresetsHttpError`, the other functions a `ClientError` of `@atscript/db-client`. `isAuthError` is the old name of this function.

## In a place of your own {#presetstore}

```typescript
interface PresetStore {
  /** The entries the user sees in this table. */
  list(scope: PresetScope): Promise<PresetEntry[]>;
  /** Writes a new entry, or the whole of the one with this `id`. */
  put(entry: PresetEntry): Promise<void>;
  remove(id: string, scope: PresetScope): Promise<void>;
  /** Calls `changed` when somebody else has written. Returns what ends it. */
  watch?(changed: () => void, scope: PresetScope): () => void;
  /** Default: no limit, nobody may publish, all parts of a view are kept, and the user is "me". */
  capabilities?: Partial<PresetCapabilities>;
}

interface PresetScope {
  app: string;
  tableKey: string;
}

interface PresetEntry extends PresetScope {
  id: string;
  /** A view, or the default view and the favorites of the user. */
  type: "preset" | "userConf";
  data: PresetData | UserConfData;
  /** Whose it is. Left out: the user's own. */
  user?: string;
  /** The name of `user`, for others. */
  userLabel?: string;
  public?: boolean;
  createdAt?: number;
  updatedAt?: number;
}
```

The `store` of `preset`, for [an app without an endpoint](/tables/browser-presets#own-store). `browserPresets()` ([Vue](/api/vue-table-state#browserpresets), [React](/api/react-table-state#browserpresets)) makes one for the browser.

- **To hide the views from a user**, reject in `list` with `new PresetsHttpError(403, "…")`, as an endpoint does. Any other error leaves the menu there, with the views of your app.
- **To share views**, set `capabilities` to `{ canPublish: true, userId }`, store `user` with each entry, and give the entries with `public` to everybody. Who may change an entry is for your service to check.

## Views kept in memory {#presets-session-cache}

```typescript
/** How long views count as fresh, in milliseconds. Default `30000`. `0`: always ask again. Below `0`: keep none. */
function setPresetsCacheMaxAge(ms: number): void;
/** Forgets all. After a change that your server made without the controller. */
function invalidatePresetsCache(): void;
/** Whether views are kept at all. */
function isPresetsCacheActive(): boolean;
```

Views are kept only in a browser, and only after [`setMetaCacheIdentity()`](/api/ui-clients#meta-cache) has said who is signed in. A server render keeps none. Guide: [Several tables and tabs](/tables/preset-rules#session-cache).

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

| Export                                                                                                                                                                                              | What it does                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `presetsCacheKey`, `cachedPresetRows`, `cachedPresetCapabilities`, `loadPresetRows`, `loadPresetCapabilities`, `publishPresetsWrite`, `subscribePresetsCache`, `PresetRows`, `PresetsCacheListener` | read, fill and watch the views in memory                                           |
| `sharedPresetsClient`                                                                                                                                                                               | one HTTP client for each address and language                                      |
| `ASPECT_LABELS`, `aspectsOf`, `readPresetLabel`, `ownerNameOf`                                                                                                                                      | the names of the parts, and the parts, the name and the owner of a view for a menu |
