---
description: Keep waiting workflow runs in a table of your database - the table, the store, cleaning up, finding a run by a value of its context.
---

# Store Runs in Your Database

`AsWfStore` keeps the waiting runs in a table of your [Atscript DB](https://db.atscript.dev/guide/what). They survive a restart,
all processes of the server see them, and you can look for a run by a value of its context.

## The table

```bash
npm install @atscript/db @atscript/db-sqlite better-sqlite3
```

This is for SQLite. For another database, take [its adapter](https://db.atscript.dev/adapters/). Extend the record of the package with your own key:

```atscript
// src/server/wf-state.as
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string
}
```

It has the columns `handle`, `schemaId` (the workflow), `state` (JSON), `expiresAt`, `createdAt`, `updatedAt`,
`createdBy` and `lastUpdatedBy`. The context stands in `state` as it is, readable for everybody who can read the table.
So keep passwords and card numbers out of the context.

## The store

```ts
// src/server/wf-store.ts
import { createAdapter } from "@atscript/db-sqlite";
import { AsWfStore } from "@atscript/moost-wf/store";
import { WfStateRow } from "./wf-state.as";

export const db = createAdapter("./app.db");
export const wfStates = db.getTable(WfStateRow);
export const wfStore = new AsWfStore({ table: wfStates });
```

Give `wfStore` to [`HandleStateStrategy`](/workflows/state-persistence#store-the-state), and create the table with the
[schema sync](https://db.atscript.dev/sync/), in one list with your other tables: a table that is missing in it [is deleted](https://db.atscript.dev/sync/at-startup).

| Option  | Default    | Meaning                                                                                                |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| `table` | required   | The table                                                                                              |
| `actor` |            | `() => string \| undefined`: who is at work, for `createdBy` and `lastUpdatedBy`. Called at each write |
| `clock` | `Date.now` | `{ now(): number }`, for tests                                                                         |

## Clean up {#cleanup}

An expired run no longer works, but its row stays until you delete it. **Nothing does that for you**:

```ts fragment
app.addInitHook(() => {
  const timer = setInterval(() => {
    wfStore.cleanup({ retention: 24 * 60 * 60_000 }).catch(console.error);
  }, 5 * 60_000);
  app.addDisposeHook(() => clearInterval(timer));
});
```

`app` is your `Moost`, and the second hook stops the timer at the [shutdown](https://moost.org/moost/app-dispose#programmatic-hooks-app-adddisposehook). `retention` keeps the rows for a while after they have expired, here for a day. The default is
`0`, and `Infinity` deletes nothing. The result is the number of rows. A state without an end is never deleted, so set
a `defaultTtl`.

## Find a run {#find-a-run}

A column with `@wf.store.fromContext` is a copy of a value of the context, written each time the run waits:

```atscript
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string

    @meta.label 'Order'
    @wf.store.fromContext 'orderId' // [!code highlight]
    @db.index.plain 'order_idx'
    orderId?: number // [!code highlight]
}
```

Now you can ask for the approvals that wait for an order, with a [filter](https://db.atscript.dev/api/filters):

```ts fragment
const waiting = await wfStates.findMany({
  filter: { schemaId: "/orders/approve", orderId: 100, expiresAt: { $gt: Date.now() } },
});
```

- The argument is a path with dots (`address.city`). Arrays on the way are not possible.
- The column is a `string`, a `number` or a `boolean`. Lists, objects, decimals and unions, also `'a' | 'b'`, do not compile.
- It is optional or has a default, because a run may not have the value yet. An optional column is then `null`. One with
  a default keeps what it had.
- A value of another type counts as missing. The console says so, once for each column.
- **`schemaId` begins with a slash** and has the `globalPrefix`: `/orders/approve`, or `/api/orders/approve`. In code,
  compare with [`normalizeWfId()`](/workflows/server-authoring#the-name-of-a-workflow).

Rows from before you added a column are empty there. `heal()` fills them once:

```ts fragment
await wfStore.heal({ filter: { orderId: null } }); // the number of rows it has written
```

`filter` is optional. `batchSize` says how many rows it reads at a time, 100 by default.

## One use of a token {#race-safe-consume-getanddelete}

Each request takes the run out of the table, and puts it back when the next step waits. Of two requests at the same
moment, one gets the run and the other a `410`. So two clicks on a link approve once, and a count of wrong tries in the
context also counts tries that come in parallel.

This holds for one **run**. The same order can be approved through two runs, or placed from two tabs. That is a rule of
your data: change `status` with a condition, and look at the result. Atscript DB does this with a version:
[a code that works only once](https://db.atscript.dev/api/versioning#a-code-that-works-only-once).

## Several customers in one table

To keep the runs of your own customers (tenants) apart, extend the class. The methods to override are in the
[reference](/api/moost-wf#subclassing). Two things matter:

- `findRow()` must return the whole row, without `$select`. Its key, `createdAt` and `updatedAt` say which row is used up.
- `findRow()` and `buildSetPayload()` cover reading and writing. `delete()`, `cleanup()` and `heal()` still work on the
  rows of all tenants, and so does the replace in `set()`.

## Next steps

- [Pause for an Email](/workflows/outlets-resume): runs that wait for days.
- [`AsWfStore`](/api/moost-wf#aswfstore) in the reference.
