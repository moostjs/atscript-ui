---
description: What of Atscript UI reaches the browser, and how to make it less - which code loads late, how to name only the fields you use, and how to leave out styles.
---

# Bundle Size

You only pay for the components that you use: each is a file of its own in the packages, and a bundler leaves out what you do not import. This page says what loads later by itself, and what you can still leave out.

## Load a page when it is opened {#pages}

An app that imports all its pages at the start sends the code of all fields, tables and charts with the first page. Vite then warns: "Some chunks are larger than 500 kB after minification". Import each page with `import()`, and its code loads when somebody opens it:

::: vue

```ts
// src/router.ts
import { createRouter, createWebHistory } from "vue-router";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/orders/new", component: () => import("./NewOrder.vue") },
    { path: "/orders", component: () => import("./Orders.vue") },
  ],
});
```

More: [Lazy Loading Routes](https://router.vuejs.org/guide/advanced/lazy-loading.html). Without a router, [`defineAsyncComponent(() => import("./Orders.vue"))`](https://vuejs.org/guide/components/async.html) makes a component that loads late.

:::

::: react

```tsx fragment
// src/App.tsx
import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";

// lazy() takes the default export of the file
const NewOrder = lazy(() => import("./new-order"));
const Orders = lazy(() => import("./orders"));

export const App = () => (
  <Suspense fallback="Loading…">
    <Routes>
      <Route path="/orders/new" element={<NewOrder />} />
      <Route path="/orders" element={<Orders />} />
    </Routes>
  </Suspense>
);
```

More: [`lazy`](https://react.dev/reference/react/lazy) of React.

:::

The JavaScript of the first page in a small app, gzipped, with the framework and the router:

| The user opens first                                                     | Vue    | React  |
| ------------------------------------------------------------------------ | ------ | ------ |
| any page, when all are in one file                                       | 350 KB | 375 KB |
| a page without our components, such as a start page                      | 40 KB  | 80 KB  |
| a form with all [types of fields](#name-only-the-fields-you-use)         | 230 KB | 255 KB |
| a table with filters                                                     | 275 KB | 315 KB |
| [filters, tiles, charts and totals](/tables/kpis#whole-page) on one page | 310 KB | 350 KB |

So it helps a start page most. Forms and tables share much of their code, and the next page only loads what is new.

## What loads late

The dialogs of a table are not in the first download:

| Dialog                                                                | Its code loads                                    |
| --------------------------------------------------------------------- | ------------------------------------------------- |
| question before an action (`AsConfirmDialog`)                         | with the table: it is small                       |
| table settings (`AsConfigDialog`)                                     | when it is first opened                           |
| filter of a column (`AsFilterDialog`)                                 | when it is first opened                           |
| saved views (`AsPresetDialog`)                                        | when it is first opened                           |
| rows of a group (`AsGroupRowsDialog`)                                 | when it is first opened                           |
| the [settings of an export](/tables/export-dialog) (`AsExportDialog`) | with the first press on `<AsExportButton>`        |
| the writer of [Excel files](/tables/export#excel)                     | with the first export to Excel                    |
| the [quick view](/tables/quick-view) of a record (`AsQuickView`)      | with the first table that has one                 |
| form of an action (`AsActionFormDialog`)                              | for a table with an action that has an input form |

- **A dialog that you pass in `controls` is in the bundle** of the page that imports it.
- **Do not pass all of `createDefaultControls()`.** It imports the built-in dialogs, so all of them load at once. Pass only what you replace.
- **Loading a part can fail**, when the network is gone, or when a release has removed the old files. Keep the files of the last release for a while. [Refresh and Failures](/tables/refresh) says what the user sees.

`null` leaves a dialog out, for a table that never opens it:

::: vue

`<AsTableRoot url="/api/orders" :controls="{ configDialog: null }">`

:::

::: react

`<AsTableRoot url="/api/orders" controls={{ configDialog: null }}>`

:::

The cells of a table come with `<AsTable>`, not with `<AsTableRoot>`. A page with [its own list or cards](/tables/own-ui) in `<AsTableRoot>` has none of them.

## Name only the fields you use

`createDefaultTypes()` names every built-in field, so all of them are in the bundle. `createDefaultCellTypes()` does the same for cells. An app with few kinds of fields can write the map itself:

::: vue

```vue
<script setup lang="ts">
import { AsForm, AsInput, AsNumber, AsObject, createAsFormDef } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = { text: AsInput, number: AsNumber, object: AsObject };
const { def, formData } = createAsFormDef(Order);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

:::

::: react

```tsx
import { AsForm, AsInput, AsNumber, AsObject, useAsFormDef } from "@atscript/react-form";
import type { AsTypeComponents } from "@atscript/react-form";
import { Order } from "./order.as";

const types: AsTypeComponents = { text: AsInput, number: AsNumber, object: AsObject };

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} />;
}
```

:::

::: warning Every type that your forms reach needs an entry
A field without one shows "No component for type …" in place of its input. The names are on [Field Types](/forms/field-types).
:::

## Imports

Both of these work, and a production build leaves out the rest either way:

::: vue

```ts
import { AsInput } from "@atscript/vue-form";
import AsSelect from "@atscript/vue-form/as-select";
```

:::

::: react

```tsx
import { AsInput } from "@atscript/react-form";
import { AsSelect } from "@atscript/react-form/as-select";
```

:::

The second form helps in a test runner or a dev server that would load the whole package otherwise.

## Styles with UnoCSS

With [UnoCSS](https://unocss.dev) in your [setup](./installation#unocss), only the styles of components that you use are generated. A component counts as used when one of these stands in a file that UnoCSS reads:

- an import of it, by name or by its file
- its tag, `<AsForm>`
- a call of `createDefaultTypes()`, `createDefaultCellTypes()` or `createDefaultControls()`

A component brings the styles of all that it may show. `<AsTableRoot>` brings those of its dialogs, although their code loads later: the stylesheet is finished before anybody opens one.

The [pre-built files](/styling/prebuilt-css) cannot be reduced this way.

### Leave out components {#excludecomponents}

::: danger An excluded component has no styles anywhere
`excludeComponents` wins over every import and tag in the whole app. Name only components that no page shows.
:::

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    excludeComponents: ["as-config-dialog", "as-preset-dialog"],
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

The names are those of the components, with dashes; your editor completes them. What only an excluded component would show goes too. What another one still shows stays.

| Your app                                          | Exclude                                                                                                                                                                                                                                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| never opens the dialogs of a table                | `as-config-dialog`, `as-filter-dialog`, `as-preset-dialog`, `as-action-form-dialog`, `as-group-rows-dialog`: about a quarter of the styles of a table                                                                                                           |
| shows its own list or cards in `<AsTableRoot>`    | these dialogs, and `as-table-header-cell`, `as-table-cell-value`, `as-row-actions`, `as-column-menu`, `as-filter-field`, `as-filter-input`, `as-cell-array`, `as-cell-date`, `as-cell-json`, `as-cell-number`, `as-cell-union`, as far as you show none of them |
| has its own cells in `<AsTable>`                  | the `as-cell-…` names that you replaced. Keep `as-table-cell-value` and `as-row-actions`, unless you replaced them too                                                                                                                                          |
| has workflows whose forms use few kinds of fields | the fields that no form shows, such as `as-array`, `as-union`, `as-tuple`, `as-ref`                                                                                                                                                                             |
| replaced a built-in component everywhere          | that component, such as `as-input` or `as-filter-dialog`                                                                                                                                                                                                        |

Keep `as-confirm-dialog`: actions with a question use it.

## Next steps

- [Styles for Your Own Markup](/styling/own-markup)
- [What You Can Replace](/forms/customization) in a form, and [in a table](/tables/customization)
- [`@atscript/ui-styles`](/api/ui-styles): all options, and the functions behind them
