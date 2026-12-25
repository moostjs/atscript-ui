---
description: Turn the list of your models into the routes and the menu of your app, so that a new model has a page without any change in the app.
---

# Routes and Menu from Your Models

An app for the office often has one table page for each model. With `buildModelRoutes()` you write the page, the route and
the menu once. A new `.as` file then has its page and its menu entry by itself.

## 1. Say how a model is shown {#ui-nav-—-model-level-navigation}

```atscript
// src/sales.as
@db.table 'orders'
@db.http.path '/api/orders'
@meta.label 'Orders'
@ui.nav.group 'Sales'
@ui.nav.order 1
export interface Order {
    @meta.id
    id: number.int

    status: 'open' | 'paid' | 'shipped'
}

@db.table 'audit_log'
@ui.nav.hidden
export interface AuditLog {
    @meta.id
    id: number.int

    text: string
}
```

These annotations stand above the interface, not above a field:

| Annotation              | Meaning                                        |
| ----------------------- | ---------------------------------------------- |
| `@meta.label 'Orders'`  | the name in the menu                           |
| `@db.http.path '…'`     | the address on the server                      |
| `@ui.nav.group 'Sales'` | the group in the menu                          |
| `@ui.nav.order 1`       | the place in the menu, the lowest number first |
| `@ui.nav.hidden`        | marks a model that should not be in the menu   |

## 2. Get the list of models

The compiler writes it, when you give `dbPlugin` a file name:

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), dbPlugin({ manifest: "models.ts" }), uiPlugin()],
};
```

`npx asc -f dts` writes `src/models.ts` with all your tables and views in `atscriptModels`. More about this file:
[Generated List of Models](https://db.atscript.dev/sync/model-manifest).

```ts
// src/model-routes.ts
import { buildModelRoutes } from "@atscript/ui";
import { atscriptModels } from "./models";

export const modelRoutes = buildModelRoutes(atscriptModels).filter((route) => !route.hidden);
```

Each entry has `path` (`api/orders`), `label`, `kind` (`table` or `view`), `group`, `order`, `hidden`, and the type itself as
`model`.

::: warning `hidden` is not a lock
The entry is in the list with `hidden: true`, and your app decides what to do with it. The list with all your models and
their annotations is part of your app in the browser. Who may read a table is for the server to decide:
[Permissions](https://db.atscript.dev/http/permissions).
:::

## 3. Pages and menu

The pages here begin with `/data/`. Do not use `path` alone as the address of a page: on the same server, a reload of
`/api/orders` would reach the API and not your app. The routes are those of [Vue Router](https://router.vuejs.org/guide/) and
[React Router](https://reactrouter.com/start/data/routing).

::: vue

```vue
<!-- src/ModelPage.vue -->
<script setup lang="ts">
import type { TModelRoute } from "@atscript/ui";
import { AsFilters, AsTable, AsTableRoot } from "@atscript/vue-table";

defineProps<{ route: TModelRoute }>();
</script>

<template>
  <h1>{{ route.label }}</h1>
  <AsTableRoot :key="route.path" :url="`/${route.path}`">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

```ts
// src/router.ts
import { createRouter, createWebHistory } from "vue-router";
import { modelRoutes } from "./model-routes";
import ModelPage from "./ModelPage.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: modelRoutes.map((route) => ({
    path: `/data/${route.path}`,
    component: ModelPage,
    props: { route },
  })),
});
```

```vue
<!-- src/SideMenu.vue -->
<script setup lang="ts">
import type { TModelRoute } from "@atscript/ui";
import { modelRoutes } from "./model-routes";

const groups = new Map<string, TModelRoute[]>();
for (const route of modelRoutes) {
  const name = route.group ?? "Other";
  groups.set(name, [...(groups.get(name) ?? []), route]);
}
</script>

<template>
  <nav>
    <section v-for="[name, routes] in groups" :key="name">
      <h2>{{ name }}</h2>
      <RouterLink v-for="route in routes" :key="route.path" :to="`/data/${route.path}`">
        {{ route.label }}
      </RouterLink>
    </section>
  </nav>
</template>
```

:::

::: react

```tsx
// src/ModelPage.tsx
import { AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";
import type { TModelRoute } from "@atscript/ui";

export function ModelPage({ route }: { route: TModelRoute }) {
  return (
    <>
      <h1>{route.label}</h1>
      <AsTableRoot key={route.path} url={`/${route.path}`}>
        <AsFilters />
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

```tsx
// src/router.tsx
import type { TModelRoute } from "@atscript/ui";
import { createBrowserRouter, Outlet } from "react-router";
import { modelRoutes } from "./model-routes";
import { ModelPage } from "./ModelPage";
import { SideMenu } from "./SideMenu";

const Layout = () => (
  <>
    <SideMenu />
    <Outlet />
  </>
);

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Layout,
    children: modelRoutes.map((route: TModelRoute) => ({
      path: `data/${route.path}`,
      element: <ModelPage route={route} />,
    })),
  },
]);
```

```tsx
// src/SideMenu.tsx
import type { TModelRoute } from "@atscript/ui";
import { NavLink } from "react-router";
import { modelRoutes } from "./model-routes";

const groups = new Map<string, TModelRoute[]>();
for (const route of modelRoutes) {
  const name = route.group ?? "Other";
  groups.set(name, [...(groups.get(name) ?? []), route]);
}

export const SideMenu = () => (
  <nav>
    {[...groups].map(([name, routes]) => (
      <section key={name}>
        <h2>{name}</h2>
        {routes.map((route) => (
          <NavLink key={route.path} to={`/data/${route.path}`}>
            {route.label}
          </NavLink>
        ))}
      </section>
    ))}
  </nav>
);
```

:::

The `key` makes a new table for another model: a table belongs to one address.

## The rules {#the-contract}

- **Which models:** those with `@db.table`, `@db.view` or `@db.view.for`. Others in the list are left out.
- **Path:** `@db.http.path`, else the name in `@db.table` or `@db.view`, else the id of the type. Slashes at the start and
  at the end go away. A controller that is made with `@TableController(Order)` uses the same rule, so the path fits. When the
  controller names another path, or your app has a [global prefix](https://moost.org/moost/controllers#set-a-prefix-for-the-whole-app), add it yourself.
- **Label:** `@meta.label`, else the last part of the path in words: `openOrders` becomes "Open Orders", and `open_orders` "Open orders".
- **Order:** by `@ui.nav.order`. Models without it come last, in the order of the list.

## Next steps

- [Your First Table](/tables/hello-world)
- [`buildModelRoutes`](/api/ui-tables#buildmodelroutes): all fields of an entry
- [Permissions](https://db.atscript.dev/http/permissions)
