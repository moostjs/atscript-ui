# Saved views and settings of the user

A saved view ("preset" in the code) keeps columns, filters and sorting under a name on your server. It needs the endpoint of [presets-server.md](presets-server.md), here `/api/presets`. No server of your own (OData, a foreign service): [in the browser](#without-a-server).

## Turn them on

The name of the app once, and `preset` at each table. Without the name the table throws.

```ts fragment
// Vue, src/main.ts
import { AS_PRESETS_APP } from "@atscript/vue-table";
createApp(App).provide(AS_PRESETS_APP, "shop").mount("#app");
```

```vue
<script setup lang="ts">
import { AsPresetPicker, AsTable, AsTableRoot } from "@atscript/vue-table";

const props = defineProps<{ userId: string }>();
const preset = {
  url: "/api/presets",
  tableKey: "orders", // your name for this table
  persistDrafts: true, // optional: unsaved changes outlive a reload
  draftScope: () => props.userId, // always with it
};
</script>

<template>
  <AsTableRoot url="/api/orders" :preset="preset">
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

React: `<AsPresetsAppProvider app="shop">` around the app, `preset={PRESET}` with an object outside of the component (type `AsPresetConfig`). `draftScope` is a text there; the user needs to be the `key` of the table as well, as `preset` is read once.

- **The default view of the user replaces the filters, sorting and columns your page starts with.** Without one it is "Standard": all columns, no filter, no sorting. A link with filters is applied after the view.
- **Without `draftScope` all users of a browser share one draft.** Kept are columns, filter inputs, sorting and groups, not the filters themselves: these are in the [address](url.md).
- `<AsPresetPicker>` shows nothing when the endpoint answers 401, 403 or 404. If the menu is missing, look at the requests.

## Without a server

`store` in place of `url` keeps the views in the browser; all else in `preset` stays. Nothing about sharing is shown then.

```ts
import { browserPresets, moveBrowserPresets } from "@atscript/vue-table"; // or react-table

export const preset = { store: browserPresets(), tableKey: "orders" };

// The app has a server later: `{ url: "/api/presets", tableKey: "orders" }`, and this once after the
// sign-in, before the first table. The same `tableKey` and app name, or no table shows the moved views.
// Without anything to move it asks nothing; it rejects when the server gives no answer.
export const takeViewsAlong = () => moveBrowserPresets({ to: "/api/presets", app: "shop" }); // { moved, left }
```

- **On this device only**, and Safari deletes them after 7 days of use without a visit. The menu does not say so: tell the developer, or the users.
- Several people on one device: `browserPresets({ user: () => userId })`; in React the text `user: userId`, and the id as `key` of the table. The same `user` for `moveBrowserPresets`. It keeps them apart, it does not protect them.
- A table that is on the page can move too: `await moveBrowserPresets(…)`, then give its `preset` the `url` in place of the `store`. It shows the moved views, and the chosen one stays. All else in `preset` is read once.
- `limit` is 50 views for a table.
- Another place: an object of the type `PresetStore` with `list({ app, tableKey })`, `put(entry)` (always the whole entry) and `remove(id)`; `watch(changed)` if it can tell of changes elsewhere; `capabilities: { canPublish, presetLimit, userId }`. The message of an error is shown.

## Views of your app

Not stored on the server, changed by nobody:

```ts
import { STANDARD_PRESET_ID, type SystemPresetInput } from "@atscript/vue-table"; // or react-table

export const systemPresets: SystemPresetInput[] = [
  {
    id: STANDARD_PRESET_ID, // replaces "Standard": how the table starts
    label: "All orders",
    content: { sorters: [{ field: "createdAt", direction: "desc" }] },
  },
  {
    id: "open",
    label: "Open",
    content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
  },
];
```

Give the list to `preset.systemPresets`. **Such a view sets everything**, also what `content` does not name: "Open" shows all columns and removes the sorting. `systemAspects: ["filterOps"]` limits all of them to the filters ("Standard" too).

## What a view holds

`columns` (choice, order, widths), `filters` (which **inputs** show), `filterOps` (the **conditions**), `sorters`, `grouping` (in a [table with totals](totals.md)), `charts` (what the user chose in [charts with a `name`](charts.md#the-user-chooses)), and `itemsPerPage` only when you name all parts in `preset.aspects`. Never: search text, page, selection, [conditions no field can hold](filtering.md#conditions-no-field-can-hold).

- A view of your app with groups: `content: { grouping: { by: ["channel"], totals: [{ fn: "count", field: "*" }] } }`. Without `totals` it shows all; without `grouping` it brings back that of the page.
- A part that is missing leaves the table as it is; an empty one clears it: `{ filterOps: {} }` removes all filters.
- `isDirty` (the `*`) compares only the parts the view has.

## Several tables, tabs, users

`setMetaCacheIdentity` of `@atscript/ui` with user and role ([core-functions.md](../../atscript-ui/references/core-functions.md#requests)) also keeps the views in memory: a table that appears again shows its view at once, and other tables and tabs with the same `tableKey` follow a save. Another id empties it, so call it at every sign-in and sign-out. After changes without this endpoint: `invalidatePresetsCache()` of `@atscript/ui-table`.

## A menu of your own

`state.preset` in Vue (refs); in React the values by `useTableState((s) => s.preset.…)` and the functions in `table.preset`.

|           |                                                                                                                                                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Values    | `available` (else show no menu), `systemPresets`, `presets` (own and public ones), `activeId`, `isDirty`, `canSaveActive`, `defaultId`, `favoriteIds`, `capabilities` (**`null` while unknown: do not offer to publish**), `lastError`, `dialogOpen` |
| Functions | `apply(id)`, `resetActive()`, `saveActive()`, `saveAs(name, { aspects, public })`, `rename(id, name)`, `remove(id)`, `togglePublic(id)`, `setDefault(id \| null)`, `toggleFav(id)`, `batch(async () => …)`                                           |

All from `saveActive` on write to the server and **reject** when it refuses (name taken, limit reached): catch it and show `lastError`. `batch` loads the views once at the end. `usePresets({ url, tableKey })` (or `store`) has the stored views without a table.

## Settings of the user

Language, time zone and the like, one record for each user and app, at the same endpoint. `useAppPrefs({ url })` stores and returns them; **your app has to use them**.

```vue
<!-- src/UserSettings.vue: put the tables into its slot -->
<script setup lang="ts">
import { ref } from "vue";
import { provideAsLocale } from "@atscript/vue-form";
import { provideCellLocale, useAppPrefs } from "@atscript/vue-table";

const { prefs, save } = useAppPrefs({ url: "/api/presets" });
provideAsLocale(() => prefs.value.language);
provideCellLocale(() => ({ timeZone: prefs.value.timezone }));

const failed = ref(false);
async function setLanguage(event: Event) {
  failed.value = false;
  try {
    await save({ language: (event.target as HTMLSelectElement).value });
  } catch {
    failed.value = true; // the old language is back
  }
}
</script>

<template>
  <select aria-label="Language" :value="prefs.language ?? 'en'" @change="setLanguage">
    <option value="en">English</option>
    <option value="de">Deutsch</option>
  </select>
  <p v-if="failed" role="alert">The language is not saved.</p>
  <slot />
</template>
```

React: the same hook, `prefs` and `available` are plain values; `<AsLocaleProvider locale={prefs.language}>` and `<AsCellLocaleProvider timeZone={prefs.timezone}>` around the app.

- Settings: `language` (at most 5 characters: `de-CH`), `timezone`, `appearance` (`system` `light` `dark`), `density` (`compact` `cozy` `comfortable`), `dateFormat` (`iso` `us` `eu`), `firstDayOfWeek` (`0` Sunday, `1`, `6`), `customJson` (1024 characters).
- For `weekStart` of a table Sunday is `7`: `prefs.firstDayOfWeek === 0 ? 7 : prefs.firstDayOfWeek`.
- `save` changes only what you pass, shows it at once, and takes it back and rejects when the server refuses. `available` is `false` without rights: hide the controls.
- **The last settings stay in the browser for the app, not for the user**: call `reset()` at sign-out, or pass `cache: false` (in all places: the first one decides).
