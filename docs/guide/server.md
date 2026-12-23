---
outline: deep
---

# A Server for Tables and Forms

A table reads its columns, its rows and its actions from an address, and an edit form loads and saves a row
there. This page has a complete small server for both: one `.as` type, an SQLite file, one controller. It runs
inside the Vite dev server of your app, so there is one command to start and one port.

The server side is [atscript-db](https://db.atscript.dev) and [Moost](https://moost.org). This page shows
only the shortest way through them; their docs have the rest. With a backend of another kind, see
[Query Function](/tables/query-function).

## 1. Install

```bash
pnpm add moost @moostjs/event-http @atscript/db @atscript/db-sqlite @atscript/moost-db better-sqlite3
pnpm add -D @moostjs/vite
```

`better-sqlite3` has a build script, which pnpm runs only after `pnpm approve-builds`. For PostgreSQL, MySQL or
MongoDB take [their adapter](https://db.atscript.dev/adapters/) instead; only `db.ts` below changes.

## 2. Configure

The compiler needs the plugins for `@ui.*` and `@db.*`, and `ts()`, which writes the code and the types:

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin()],
};
```

`moostVite` runs the server in the dev server. Everything under `/api` goes to it, the rest is your app:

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

Keep the plugins you have for [styles](/styling/installation). The controllers use decorators, so the
`tsconfig` that covers `src` turns them on:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true
  }
}
```

## 3. The type

It is the table in the database, the table on the page and the form:

```atscript
// src/schemas/product.as
@meta.label 'Product'
@db.table 'products'
export interface Product {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Name'
    @meta.required 'Name is required'
    @db.index.fulltext 'products_search'
    name: string

    @meta.label 'Status'
    @meta.default 'active'
    status: 'active' | 'archived'

    @meta.label 'Price'
    @db.column.precision 10, 2
    price: decimal

    @meta.label 'Created'
    @db.default.now
    @ui.form.hidden
    createdAt?: number.timestamp

    // Counted up by the server at each save. An edit form sends it back, so that
    // two people don't overwrite each other's changes.
    @db.column.version
    @ui.form.hidden
    version: number
}
```

Every column can be sorted and filtered; no index is needed for that. `@db.index.fulltext` is for the search
box, which looks for a text in these columns.

## 4. The server

```ts
// src/server/db.ts
import { createAdapter } from "@atscript/db-sqlite";
import { Product } from "../schemas/product.as";

export const db = createAdapter("./app.db");
export const products = db.getTable(Product);
```

```ts
// src/server/products.controller.ts
import { AsDbController, TableController } from "@atscript/moost-db";
import type { Product } from "../schemas/product.as";
import { products } from "./db";

@TableController(products, "products")
export class ProductsController extends AsDbController<typeof Product> {}
```

```ts
// src/server/main.ts
import { syncSchema } from "@atscript/db/sync";
import { MoostHttp } from "@moostjs/event-http";
import { Moost } from "moost";
import { Product } from "../schemas/product.as";
import { db } from "./db";
import { ProductsController } from "./products.controller";

// Creates the table in the database, and changes it when the type has changed.
await syncSchema(db, [Product], { logger: console });

const app = new Moost({ globalPrefix: "api" });
void app.adapter(new MoostHttp()).listen(3000);
app.registerControllers(ProductsController);
await app.init();
```

Start it with `npx vite`, and add a product:

```bash
curl -X POST http://localhost:5173/api/products \
  -H "Content-Type: application/json" -d '{ "name": "Lamp", "status": "active", "price": "12.50" }'
```

`/api/products/meta` answers what the table and the form need to know, `/api/products/pages` the rows.

| File                     | What it says                                                                                       | More                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `db.ts`                  | which database, which tables                                                                       | [Adapters](https://db.atscript.dev/adapters/)                            |
| `products.controller.ts` | the address, and what of the table goes out. Hooks of the class limit rows, columns and operations | [HTTP Setup](https://db.atscript.dev/http/)                              |
| `main.ts`                | the schema sync and the start                                                                      | [Schema Sync](https://db.atscript.dev/sync/), [Moost](https://moost.org) |

::: warning Before it goes online
As it stands, everybody who reaches the address can read and change every row. See
[Permissions](https://db.atscript.dev/http/permissions) and
[Customization](https://db.atscript.dev/http/customization) for who may do what. And let the schema sync run once
per release, with `npx asc db sync`, rather than at each start of a server of several processes.
:::

## 5. The table and the form

The table needs the address, nothing else:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/products">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function Products() {
  return (
    <AsTableRoot url="/api/products">
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

A form talks to the same address with a client. This one adds a product:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { Client, ClientError } from "@atscript/db-client";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Product } from "../schemas/product.as";

const client = new Client<typeof Product>("/api/products");
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Product);
const errors = ref<Record<string, string>>({});

async function add(product: Product) {
  errors.value = {};
  try {
    await client.insert(product);
  } catch (e) {
    const entries = e instanceof ClientError ? e.errors.map((x) => [x.path, x.message]) : [];
    errors.value = entries.length
      ? Object.fromEntries(entries)
      : { __form: "The product could not be saved. Try again." };
  }
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" :errors="errors" @submit="add" />
</template>
```

:::

::: react

```tsx
import { Client, ClientError } from "@atscript/db-client";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState } from "react";
import { Product } from "./schemas/product.as";

const client = new Client<typeof Product>("/api/products");
const types = createDefaultTypes();

export function NewProduct() {
  const { def, formData } = useAsFormDef(Product);
  const [errors, setErrors] = useState<Record<string, string>>();

  async function add(product: Product) {
    setErrors(undefined);
    try {
      await client.insert(product);
    } catch (e) {
      const entries = e instanceof ClientError ? e.errors.map((x) => [x.path, x.message]) : [];
      setErrors(
        entries.length
          ? Object.fromEntries(entries)
          : { __form: "The product could not be saved. Try again." },
      );
    }
  }

  return <AsForm def={def} formData={formData} types={types} errors={errors} onSubmit={add} />;
}
```

:::

To change a stored row, with only the changes sent and two people at the same row, take
[the canonical example](/forms/canonical-example): its `client` is the one above, its type this one.

## 6. For production

`npx vite build` builds the app and the server, and `node dist/server/server.js` runs both. The port is in
`PORT`. See [the Vite plugin of Moost](https://moost.org/webapp/vite).

## Next steps

- [Tables: Hello World](/tables/hello-world) — the parts of the table on the page.
- [Actions](/tables/actions) — buttons of the table that call the server.
- [References (FK)](/forms/references) — a field that picks a row of another table.
- [Server presets](/tables/server-presets) — saved views of a table.
- [Workflows: server authoring](/workflows/server-authoring) — the server of multi-step forms.
