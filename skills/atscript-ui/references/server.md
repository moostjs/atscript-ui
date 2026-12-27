# A small server for a table and a form

For an app without a backend: one type, an SQLite file, one controller, inside the dev server of the Vite app (one command, one port). It uses Atscript DB and Moost; their skills `atscript-db` and `moostjs` have the rest. A server of another kind: `queryFn` of the table, in the skill `atscript-ui-tables`.

```bash
npm install moost @moostjs/event-http @atscript/db @atscript/db-client @atscript/db-sqlite @atscript/moost-db better-sqlite3
npm install -D @moostjs/vite
```

pnpm needs `pnpm approve-builds` once for `better-sqlite3`. PostgreSQL, MySQL, SQL Server and MongoDB: another adapter, only `db.ts` changes.

**Config.** `dbPlugin()` in `atscript.config.js` ([getting-started.md](getting-started.md#compiler)), `experimentalDecorators` and `emitDecoratorMetadata` in the `tsconfig` that covers `src`, and in `vite.config.ts` next to the other plugins:

```ts
import { moostVite } from "@moostjs/vite";

moostVite({ entry: "/src/server/main.ts", middleware: true, prefix: "/api" });
```

```atscript
// src/order.as: the table in the database, the table on the page, and the form
@meta.label 'Order'
@db.table 'orders'
@db.http.path '/api/orders'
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
    @db.index.fulltext 'orders_search' // the search box looks here
    note?: string

    @meta.label 'Created'
    @db.default.now
    @ui.form.hidden
    createdAt?: number.timestamp

    @db.column.version // counts saves, so that two users do not overwrite each other
    version: number
}
```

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

// Name EVERY table: one that an earlier sync created and that is missing here is deleted, with its rows.
await syncSchema(db, [Order]);

const app = new Moost({ globalPrefix: "api" });
const http = app.adapter(new MoostHttp());
app.registerControllers(OrdersController);
await app.init();
await http.listen(3000);
```

`npx asc`, `npm run dev`; then `/api/orders/meta` describes the table, `/api/orders/pages` has the rows, and in the browser `new Client<typeof Order>("/api/orders")` of `@atscript/db-client` writes: `insert(order)`, `update({ id, ...patch })`, `replace(order)`. A write that the server refuses rejects with a `ClientError`; its `errors` are `{ path, message }[]` for the fields of the form. The API takes values as they are stored: a `decimal` as text, an amount in cents as `1999`.

**A server of its own**, next to the app: its Vite config has `atscript()` and `moostVite({ entry: "/src/server/main.ts" })` without `middleware` and `prefix` (skill `moostjs`), and `npx vite` runs it on port 3000. The app has no `moostVite()`, but `server: { proxy: { "/api": "http://localhost:3000" } }`, so every `url` stays `/api/…`. The proxy is for development only: online the web server has to pass `/api` on. Keep one `order.as` for both, such as `import { Order } from "../../server/src/order.as"` in the app.

| Rule                                                                       | Why                                                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Before it goes online, add permissions and row rules (`atscript-db`)       | as it stands everybody can read, change and delete every row |
| `loading` on the form while a new record is sent                           | Enter twice sends two orders                                 |
| In production run `npx asc db sync` once per release, not at each start    | several processes would sync at once                         |
| `npx vite build`, then `node dist/server/server.js`; the port is in `PORT` | builds the app and the server                                |

Next: the table on the page ([atscript-ui-tables](../../atscript-ui-tables/SKILL.md)), the edit page ([canonical-example.md](../../atscript-ui-forms/references/canonical-example.md)).
