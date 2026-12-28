---
description: A complete small server for a table and a form - one .as type, an SQLite file, one controller - inside the dev server of your Vite app.
---

# A Server for Tables and Forms

A table reads its columns and rows from an address, and a form saves a row there. This page has a complete small server for both. It runs inside the Vite dev server of your app, so there is one command to start and one port. It goes on from the app of the [Quick Start](./quick-start).

The server is made with [Atscript DB](https://db.atscript.dev/http/setup) and [Moost](https://moost.org/webapp/). This page takes the shortest way through them; their docs have the rest. If you have a server of another kind, see [Rows from Your Own Server](/tables/query-function).

## 1. Install

```bash
npm install moost @moostjs/event-http @atscript/db @atscript/db-client @atscript/db-sqlite @atscript/moost-db better-sqlite3
npm install -D @moostjs/vite
```

::: vue

```bash
npm install @atscript/vue-table
```

:::

::: react

```bash
npm install @atscript/react-table
```

:::

`better-sqlite3` is the SQLite driver. npm may warn that its install script did not run; that is fine, as the package brings ready-made binaries. pnpm needs `pnpm approve-builds` once. For PostgreSQL, MySQL, SQL Server or MongoDB take [their adapter](https://db.atscript.dev/adapters/): only `db.ts` below changes.

## 2. Configure

Add the plugin for the `@db.*` annotations to the compiler:

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), dbPlugin(), uiPlugin()],
};
```

[`moostVite`](https://moost.org/webapp/vite#middleware-mode) runs your server in the dev server. Requests that start with `/api` go to it, all others to your app:

::: vue

```ts
// vite.config.ts
import { moostVite } from "@moostjs/vite";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    atscript(),
    vue(),
    moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/api" }),
  ],
});
```

:::

::: react

```ts fragment
// vite.config.ts
import { moostVite } from "@moostjs/vite";
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    atscript(),
    react(),
    moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/api" }),
  ],
});
```

:::

The [controllers](https://moost.org/moost/controllers) use decorators. [Turn them on](https://moost.org/webapp/vite#prepare-an-existing-project) in the `tsconfig` that covers `src`, here `tsconfig.app.json`:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## 3. The type

It is the table in the database, the table on the page and the form:

```atscript
// src/order.as
@meta.label 'Order'
@db.table 'orders'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Total'
    @db.amount.currency 'EUR'
    @db.column.precision 10, 2
    total: decimal

    @meta.label 'Note'
    @db.index.fulltext 'orders_search'
    note?: string

    @meta.label 'Created'
    @db.default.now
    @ui.form.hidden
    createdAt?: number.timestamp

    // The server counts it up at each save. An edit form sends it back, so that
    // two people do not overwrite each other's changes.
    @db.column.version
    version: number
}
```

Every column can be sorted and filtered without an [index](https://db.atscript.dev/api/indexes). `@db.index.fulltext` names the columns in which the search box [looks for a text](https://db.atscript.dev/search/). `@db.default.…` lets the database [fill a column](https://db.atscript.dev/api/defaults), and more about `@db.column.version` is in [Row Versions](https://db.atscript.dev/api/versioning).

Run `npx asc` to write the types.

## 4. The server

```ts
// src/server/db.ts
import { createAdapter } from "@atscript/db-sqlite";
import { Order } from "../order.as";

export const db = createAdapter("./shop.db");
export const orders = db.getTable(Order);
```

```ts
// src/server/orders.controller.ts
import { AsDbController, TableController } from "@atscript/moost-db";
import type { Order } from "../order.as";
import { orders } from "./db";

@TableController(orders, "orders")
export class OrdersController extends AsDbController<typeof Order> {}
```

```ts
// src/server/main.ts
import { syncSchema } from "@atscript/db/sync";
import { MoostHttp } from "@moostjs/event-http";
import { Moost } from "moost";
import { Order } from "../order.as";
import { db } from "./db";
import { OrdersController } from "./orders.controller";

// Creates the table in the database, and changes it when the type has changed.
await syncSchema(db, [Order], { logger: console });

const app = new Moost({ globalPrefix: "api" });
const http = app.adapter(new MoostHttp());
app.registerControllers(OrdersController);
await app.init();
await http.listen(3000);
```

Start it with `npm run dev`, and add an order:

```bash
curl -X POST http://localhost:5173/api/orders \
  -H "Content-Type: application/json" -d '{ "due": "2027-01-15", "status": "open", "total": "12.50" }'
```

The API takes and sends each value as it is stored: a `decimal` as a text, and an [amount in cents](/forms/locale#cents) as `1999`, not 19.99.

[`/api/orders/meta`](https://db.atscript.dev/http/meta) describes the table and the form, [`/api/orders/pages`](https://db.atscript.dev/http/crud#get-pages) has the rows.

| File                   | What it says                                                                 | More                                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `db.ts`                | which database, which tables                                                 | [Connect to the Database](https://db.atscript.dev/guide/connect)                                                 |
| `orders.controller.ts` | the address, and what goes out. Its hooks limit rows, columns and operations | [Serve a Table](https://db.atscript.dev/http/setup)                                                              |
| `main.ts`              | the schema sync and the start                                                | [Sync When the App Starts](https://db.atscript.dev/sync/at-startup), [Startup](https://moost.org/moost/app-init) |

**One more table** takes the same steps: its type, a line in `db.ts`, a controller of its own, and in `main.ts` both lists, `syncSchema(db, [Order, Sale], …)` and `app.registerControllers(OrdersController, SalesController)`.

::: danger Before it goes online
As it stands, everybody who reaches the address can read, change and delete every row. See [Permissions](https://db.atscript.dev/http/permissions), [Limit Rows](https://db.atscript.dev/http/row-access) and [Hide Fields](https://db.atscript.dev/http/field-access). Sign-in and roles that do this for you: [Aooth](https://aooth.moost.org/moost/db-controllers).

**Name every table in `syncSchema()`.** One that it has created before and that is missing in the list [is deleted](https://db.atscript.dev/sync/at-startup), with its rows. With several processes, run the sync [once per release](https://db.atscript.dev/sync/ci-cd) instead, with `npx asc db sync`: while an old and a new version run side by side, each would remove what only the other one knows.
:::

## 5. The table and the form

The table needs only the address. The form sends its order there with the [client of Atscript DB](https://db.atscript.dev/http/client):

::: vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { Client, ClientError } from "@atscript/db-client";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import { ref } from "vue";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const errors = ref<Record<string, string>>({});
const saved = ref(0);

async function add(order: Order) {
  errors.value = {};
  try {
    await client.insert(order);
    saved.value++;
  } catch (e) {
    const found = e instanceof ClientError ? e.errors.map((x) => [x.path, x.message]) : [];
    errors.value = found.length
      ? Object.fromEntries(found)
      : { __form: "The order could not be saved. Try again." };
  }
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" :errors="errors" @submit="add" />
  <AsTableRoot :key="saved" url="/api/orders">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/App.tsx
import { Client, ClientError } from "@atscript/db-client";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { AsTable, AsTableRoot } from "@atscript/react-table";
import { useState } from "react";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();

export default function App() {
  const { def, formData } = useAsFormDef(Order);
  const [errors, setErrors] = useState<Record<string, string>>();
  const [saved, setSaved] = useState(0);

  async function add(order: Order) {
    setErrors(undefined);
    try {
      await client.insert(order);
      setSaved((count) => count + 1);
    } catch (e) {
      const found = e instanceof ClientError ? e.errors.map((x) => [x.path, x.message]) : [];
      setErrors(
        found.length
          ? Object.fromEntries(found)
          : { __form: "The order could not be saved. Try again." },
      );
    }
  }

  return (
    <>
      <AsForm def={def} formData={formData} types={types} errors={errors} onSubmit={add} />
      <AsTableRoot key={saved} url="/api/orders">
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

`errors` shows [what the server refused](https://db.atscript.dev/http/errors), each message at its field. The table gets a new `key` after each save, so it loads again, and its filters start over; [Refresh and Failures](/tables/refresh) has the finer ways. To change a stored order, take [An Edit Page from Start to End](/forms/canonical-example).

## A server of its own {#separate-server}

The server can also be a project of its own, next to the app. Its Vite config is on the page [Backend only](https://moost.org/webapp/vite#backend-only) of Moost, with `atscript()` before `moostVite()`; the files of steps 3 and 4 stay the same. In development it runs on port 3000.

The app then has no `moostVite()`. Its dev server passes the requests on:

::: vue

```ts
// vite.config.ts of the app
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), vue()],
  server: { proxy: { "/api": "http://localhost:3000" } },
});
```

:::

::: react

```ts fragment
// vite.config.ts of the app
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), react()],
  server: { proxy: { "/api": "http://localhost:3000" } },
});
```

:::

- **For the browser it is still one address**, so `url="/api/orders"` stays as it is. [`server.proxy`](https://vite.dev/config/server-options#server-proxy) works in development only: online, let your web server pass `/api` on in the same way.
- **A table needs only the address.** A form needs the type too. Keep one `order.as` for both projects: the app can import it by its path, such as `../../server/src/order.as`.

## 6. For production

`npx vite build` builds the app and the server, and `node dist/server/server.js` runs both. The port is in `PORT`. See [Production Server](https://moost.org/webapp/production-server) in the Moost docs.

If your own setup renders pages on the server with Vite, keep the driver of the database out of the bundle, in the Vite config: `ssr: { external: ["better-sqlite3"] }`.

## Next steps

- [Your First Table](/tables/hello-world): the parts of the table on the page.
- [Actions](/tables/actions): buttons of the table that call the server.
- [Totals per Group](/tables/totals): the same address adds up the rows, too.
- [Pick a Record](/forms/references): a field that takes a row of another table.
- [Workflows](/workflows/): forms of several steps, led by the server.
