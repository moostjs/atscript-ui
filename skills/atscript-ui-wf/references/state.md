# Where a waiting run is kept

|                           | `HandleStateStrategy`               | `EncapsulatedStateStrategy`                          |
| ------------------------- | ----------------------------------- | ---------------------------------------------------- |
| State is                  | in a store                          | in the token, encrypted                              |
| Needs                     | a table, or Redis                   | a secret of 32 bytes (`openssl rand -hex 32`)        |
| A used token              | is dead, or stands at the next step | **works again until it expires, also after the end** |
| A counter in the context  | counts                              | protects nothing                                     |
| End a run from the server | yes                                 | no                                                   |
| For                       | everything that has an effect       | forms of several pages that only collect data        |

Both come from `@moostjs/event-wf`. **Payments, sign-in, codes, passwords, email links: store.** `new EncapsulatedStateStrategy({ secret, defaultTtl })` otherwise; keep its context small, and a new secret ends all open runs.

## Store in your database: `AsWfStore`

```atscript
// src/server/wf-state.as
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string

    // a copy of ctx.orderId, to look for runs
    @wf.store.fromContext 'orderId'
    @db.index.plain 'order_idx'
    orderId?: number
}
```

```ts
// src/server/wf-state.ts
import { createAdapter } from "@atscript/db-sqlite";
import { AsWfStore } from "@atscript/moost-wf/store";
import { HandleStateStrategy } from "@moostjs/event-wf";
import { WfStateRow } from "./wf-state.as";

export const db = createAdapter("./app.db");
export const wfStates = db.getTable(WfStateRow);
export const wfStore = new AsWfStore({ table: wfStates });
export const wfState = new HandleStateStrategy({
  store: wfStore,
  defaultTtl: 60 * 60_000,
  hashHandles: true,
});
```

| #   | Rule                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Create the table with the schema sync, like the others: `await syncSchema(db, [Order, WfStateRow])`. **Name every table of the database:** one that an earlier sync created and that is missing in the list is deleted, with its rows. Compiler: `dbPlugin()` and `wfPlugin()`. |
| 2   | **Nothing deletes expired rows by itself**: `setInterval(() => void wfStore.cleanup().catch(console.error), 5 * 60_000).unref()`. `cleanup({ retention: ms })` keeps them longer.                                                                                               |
| 3   | **`defaultTtl`** in milliseconds counts from each pause. Without it a state never expires and is never cleaned up. One step: `@StepTTL(ms)`.                                                                                                                                    |
| 4   | **`hashHandles: true`**, off by default: the table then has no working tokens. Turning it on later is safe.                                                                                                                                                                     |
| 5   | The context stands in `state` in plain text: no passwords, no card numbers in it.                                                                                                                                                                                               |
| 6   | Of two requests with one token, one gets the run, the other a `410`. That holds for one run: that an order is approved or placed once is a rule of your data.                                                                                                                   |
| 7   | `WfStateStoreMemory` is for development: empty after a restart, not shared between processes.                                                                                                                                                                                   |

Options: `table`, `actor: () => string | undefined` (fills `createdBy`, `lastUpdatedBy`), `clock` for tests.

## Find a run

```ts fragment
const waiting = await wfStates.findMany({
  filter: { schemaId: "/orders/approve", orderId: 100, expiresAt: { $gt: Date.now() } },
});
```

- **`schemaId` begins with a slash** and has the `globalPrefix`: `/api/orders/approve`.
- The argument of `@wf.store.fromContext` is a path with dots, no lists on the way. The column is a `string`, `number` or `boolean`; lists, objects, decimals and unions (`'a' | 'b'` too) do not compile. It is optional or has a default. For a missing value, or one of another type, an optional column becomes `null`, one with a default keeps what it had.
- Rows from before the column was added: `await wfStore.heal({ filter: { orderId: null } })`, once.

## End a run from the server

`await wfState.consume(token.slice(token.indexOf(".") + 1))`: the next request with it answers `410`. A token is `<name of the strategy>.<handle>`.

## Several strategies

```ts fragment
state: {
  strategies: { stored: wfState, sealed: sealedState },
  default: (_wfid, flowId) =>
    normalizeWfId(flowId) === "orders/feedback" ? "sealed" : "stored",
},
```

Decide by the second argument: the first is what the client has written, and would let it choose the weaker one. Keep the names (letters, digits, `_`, `-`) while runs wait: they stand in the tokens.

## Extend `AsWfStore`

For several tenants override the protected `findRow(handle)` and `buildSetPayload(handle, state, opts)`. `findRow` returns the **whole** row, without `$select`. `delete()`, `cleanup()`, `heal()` and the replace in `set()` still reach the rows of all tenants. Another database or Redis: write a store with `set`, `get`, `delete`, `getAndDelete` (https://moost.org/wf/state#write-a-store).
