---
description: Let users save columns, filters and sorting of a table under a name, share them with others, and offer ready-made views of your own.
---

# Saved Views

A user sets up a table: these columns, only open orders, the oldest first. A saved view keeps this under a name, on your
server, so that it is there on every device. In the code a saved view is a **preset**.

You need the [endpoint on the server](/tables/server-presets) first. Here it is at `/api/presets`. An app without a server of its
own can [keep the views in the browser](/tables/browser-presets).

## Turn them on

Two things: the name of your app, once around everything, and the `preset` option of the table.

::: vue

```ts
// src/main.ts
import { AS_PRESETS_APP } from "@atscript/vue-table";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).provide(AS_PRESETS_APP, "shop").mount("#app");
```

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsFilters, AsPresetPicker, AsTable, AsTableRoot } from "@atscript/vue-table";

const preset = { url: "/api/presets", tableKey: "orders" };
</script>

<template>
  <AsTableRoot url="/api/orders" :preset="preset">
    <AsPresetPicker />
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/main.tsx
import { AsPresetsAppProvider } from "@atscript/react-table";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <AsPresetsAppProvider app="shop">
    <App />
  </AsPresetsAppProvider>,
);
```

```tsx
// src/OrdersPage.tsx
import {
  AsFilters,
  AsPresetPicker,
  AsTable,
  AsTableRoot,
  type AsPresetConfig,
} from "@atscript/react-table";

const PRESET: AsPresetConfig = { url: "/api/presets", tableKey: "orders" };

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders" preset={PRESET}>
      <AsPresetPicker />
      <AsFilters />
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

The views are stored under the name of the app and the `tableKey`, a name of your choice for this table. Without the name
of the app the table throws an error. `preset` is read once, when the table is made.

::: warning The views decide how the table starts
Filters and sorting that your page gives the table at the start are replaced by the default view of the user. If there
is none, this is the view "Standard": all columns, no filters, no sorting. To start with something else, give "Standard"
[a content](#what-a-system-preset-owns). A link with filters is applied after the view.
:::

## The menu {#the-picker}

`<AsPresetPicker>` is a button with a menu:

::: picture
![The button "All orders" with a star, and its open menu: under System the views "All orders" and "Open", under My presets "Due this week", then "Save as…", "Reset changes" and "Manage presets…". Each view has four small signs.](/pictures/tables-views.webp)

1. **The current view.** The `*` says that the user has changed something.
2. **[Views of your app](#what-a-system-preset-owns).** The four signs say what a view holds: columns, filter fields, filters, sorting.
3. **Views of the user.**
4. **Keep the changes** as a new view, or take them back.
5. **Manage** the views.

:::

- **Save** stores the changes in the user's own view, **Reset** takes them back.
- **Save as…** asks for a name, and for what the new view should hold.
- **Manage presets…** opens a dialog to rename and delete views, to make one public, to choose the default view, and to mark
  favorites.

| Views    | Come from                                                        | Who sees them        | Who changes them |
| -------- | ---------------------------------------------------------------- | -------------------- | ---------------- |
| built in | your code                                                        | everybody            | nobody           |
| own      | a user                                                           | this user            | this user        |
| public   | a user who [may publish](/tables/server-presets#who-may-publish) | every signed-in user | its owner        |

The public views of others are in that dialog. One that a user marks there as a favorite is in the menu too.

A user who [may not publish](/tables/server-presets#who-may-publish), and never has, sees nothing about public views. Once others have shared
a view, the dialog also says whose it is, and has the stars for favorites.

Without the `preset` option, and when the server refuses the request, `<AsPresetPicker>` shows nothing. So a toolbar can
always have it.

## Views of your app {#what-a-system-preset-owns}

`systemPresets` are views that you deliver. They are not stored on the server:

::: vue

```vue
<script setup lang="ts">
import {
  AsPresetPicker,
  AsTable,
  AsTableRoot,
  STANDARD_PRESET_ID,
  type SystemPresetInput,
} from "@atscript/vue-table";

const systemPresets: SystemPresetInput[] = [
  {
    id: STANDARD_PRESET_ID,
    label: "All orders",
    content: { sorters: [{ field: "createdAt", direction: "desc" }] },
  },
  {
    id: "open",
    label: "Open",
    content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
  },
];
</script>

<template>
  <AsTableRoot
    url="/api/orders"
    :preset="{ url: '/api/presets', tableKey: 'orders', systemPresets }"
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
  STANDARD_PRESET_ID,
  type AsPresetConfig,
} from "@atscript/react-table";

const PRESET: AsPresetConfig = {
  url: "/api/presets",
  tableKey: "orders",
  systemPresets: [
    {
      id: STANDARD_PRESET_ID,
      label: "All orders",
      content: { sorters: [{ field: "createdAt", direction: "desc" }] },
    },
    {
      id: "open",
      label: "Open",
      content: { filterOps: { status: [{ type: "eq", value: ["open"] }] } },
    },
  ],
};

export const Orders = () => (
  <AsTableRoot url="/api/orders" preset={PRESET}>
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
);
```

:::

The entry with `STANDARD_PRESET_ID` takes the place of the built-in "Standard", and is always the first.

**A view of your app sets everything**, also what its `content` does not name. "Open" above shows all columns again and
removes the sorting. To let the user keep the columns and the sorting when they go from one view to another, say what
these views may change:

```ts
const systemAspects = ["filterOps"]; // an option of `preset`
```

"Standard" follows this too: the sorting in the example then has no effect, and the table keeps the sorting your page
gives it.

## What a view holds {#aspects}

| Name           | Part                                                                    | By default                               |
| -------------- | ----------------------------------------------------------------------- | ---------------------------------------- |
| `columns`      | which columns, their order and their width                              | yes                                      |
| `filters`      | which fields have an input in the filter bar                            | yes                                      |
| `filterOps`    | the filters themselves                                                  | yes                                      |
| `sorters`      | the sorting                                                             | yes                                      |
| `grouping`     | the groups and totals                                                   | on a [table with totals](/tables/totals) |
| `charts`       | what the user has chosen in [charts with a `name`](/tables/charts#name) | on a page with such a chart              |
| `itemsPerPage` | rows on a page                                                          | no                                       |

The option `aspects` says which parts there are for this table. Name all of them, for example to add the page size:

```ts
const aspects = ["columns", "filters", "filterOps", "sorters", "itemsPerPage"];
```

On a table with totals, a view of your app can choose the groups: `content: { grouping: { by: ["channel"] } }`. Name the `totals` too, or it shows all that the type has. A view that names no `grouping` brings back the one your page starts with.

A view of your app can choose for a chart as well: `content: { charts: { main: { by: "country" } } }`, with a `total` as `"sum(quantity)"`. `charts` needs [`@atscript/moost-ui-presets`](/tables/server-presets) in the same version as the table. [Views in the browser](/tables/browser-presets) and in a store of your own have it at once. A server that does not know `charts` gets views without them, and the choice is in the [address](/tables/url-state) alone.

The search text, the page, the selection and [conditions no field can hold](/tables/custom-conditions) are never part of
a view. How views behave in detail is in [How Saved Views Behave](/tables/preset-rules).

## A menu of your own {#a-picker-of-your-own}

::: vue

`state.preset` of `useTableContext()` has the views and the functions
([`PresetSurface`](/api/vue-table-state#presetsurface)):

```vue
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { preset } = useTableContext().state;
</script>

<template>
  <button
    v-for="view in [...preset.systemPresets.value, ...preset.presets.value]"
    :key="view.id"
    type="button"
    :aria-pressed="view.id === preset.activeId.value"
    @click="preset.apply(view.id)"
  >
    {{ view.label }}
  </button>
  <button v-if="preset.isDirty.value" type="button" @click="preset.resetActive()">Reset</button>
</template>
```

:::

::: react

`preset` of the state has the views, and `preset` of the table the functions:

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function OrderViews() {
  const table = useTableContext();
  const { system, stored, activeId, isDirty } = useTableState(({ preset }) => ({
    system: preset.systemPresets,
    stored: preset.presets,
    activeId: preset.activeId,
    isDirty: preset.isDirty,
  }));
  return (
    <>
      {[...system, ...stored].map((view) => (
        <button
          key={view.id}
          aria-pressed={view.id === activeId}
          onClick={() => table.preset.apply(view.id)}
        >
          {view.label}
        </button>
      ))}
      {isDirty && <button onClick={() => table.preset.resetActive()}>Reset</button>}
    </>
  );
}
```

`useAsPresetPicker()` has the entries of our menu with the form of "Save as…".

:::

Put it inside the table. `saveActive()`, `saveAs(name)`, `rename`, `remove`, `togglePublic` and `setDefault` write to the
server and reject when it refuses: see [When a write fails](/tables/preset-rules#when-a-preset-write-fails).

`usePresets({ url, tableKey })` has the stored views without a table, for a page that lists them.

## Next steps

- [Saved Views on the Server](/tables/server-presets): the endpoint, and who may publish
- [Saved Views without a Server](/tables/browser-presets): in the browser, or in a place of your own
- [How Saved Views Behave](/tables/preset-rules): changes, drafts, two tabs
- [Settings of the User](/tables/app-prefs): language and time zone, stored in the same place
