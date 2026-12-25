---
outline: deep
---

# State Persistence

Workflow state has to live somewhere between steps. The framework
ships two strategies; this page covers when to use which, and how to
plug an atscript-db table in as a durable backend with `AsWfStore`.

## The two strategies

### `EncapsulatedStateStrategy`

The state token is the state. Each round-trip the framework encrypts
the current `{ schemaId, indexes, context }` into a blob and
sends it back as `wfs`. The client returns the blob, the server
decrypts, runs the next step.

- No DB row, no cleanup, no migrations.
- Token lives wherever you put it (body / cookie / URL).
- **Lost if the client loses the token** (page reload without the
  token in cookie/URL).
- Token size scales with context size — keep `ctx` lean.

Good for: multi-step forms that only collect data and finish in one sitting.

::: danger Not for passwords, codes, or a step that must not run twice
The server keeps nothing, so a client can send an older token again, also after
the end of the run. A counter of tries in the context protects nothing: with one
token, each wrong code is the first try. Use `HandleStateStrategy` for sign-in,
codes, password changes and payments.
:::

### `HandleStateStrategy` (DB-backed; `AsWfStore`)

The token is a random handle; the state lives in a database row. Each
step reads/writes the row.

- Survives process restarts.
- Survives the client dropping the token (you can hand the same
  handle to another channel — see [Outlets & Resume](/workflows/outlets-resume)).
- Smaller tokens (just the handle).
- Indexable: shadow columns expose context values as real DB
  columns, so an admin UI can `SELECT FROM wf_states WHERE
  inviteEmail = 'a@b.com'`.
- Needs cleanup of expired rows.

Good for: sign-in, codes, password changes, email magic links (invite + finish-account), multi-day
approvals, "save and continue later", anything where the user
might come back after the browser tab is gone.

## Picking per workflow

`state` accepts either a single `WfStateStrategy` instance (the
shortcut — auto-registered under the name `'default'`) or a **named
registry** when you want to mix strategies across flows:

```ts
const encapsulatedStrategy = new EncapsulatedStateStrategy({ secret: WF_SECRET });
const handleStrategy = new HandleStateStrategy({ store: wfStore, hashHandles: true });

const HANDLE_STATE_WFIDS = new Set<string>(["users/invite", "approvals/multi-step"]);
const isDurable = (flowId: string) => HANDLE_STATE_WFIDS.has(normalizeWfId(flowId));

@Post("wf")
handle() {
  return handleAsOutletRequest(
    {
      allow: ALLOWED_WORKFLOWS,
      state: {
        strategies: { handle: handleStrategy, encapsulated: encapsulatedStrategy },
        default: (_wfid, flowId) => (isDurable(flowId) ? "handle" : "encapsulated"),
      },
      // ...
    },
    this.wf,
  );
}
```

`default` picks the strategy name when a flow **starts** — a plain
string or a `(wfid, flowId) => name` function. The chosen name is embedded in
the issued token as `<name>.<raw>`, so on **resume** the framework
re-selects the strategy that persisted the state automatically — no
need to inspect token shape. Each strategy keeps its own independent
storage; names must match `/^[A-Za-z0-9_-]+$/`.

Decide by `flowId`, the id the workflow is registered with, and compare it with
`normalizeWfId` from `@moostjs/event-wf`, which leaves out the leading slash.
`wfid` is what the client sent, and `users/invite` and `/users/invite` start the
same workflow: with `wfid` the caller would choose how its state is kept.

A step can also escalate at runtime with `swapStrategy('name')` (it
applies to the next pause). See the Moost docs for the full registry
contract.

## Wiring `AsWfStore`

`AsWfStore` implements `WfStateStore` from `@moostjs/event-wf`,
backed by any `AtscriptDbTable` whose row shape extends
`AsWfStateRecord`.

### 1. Define the row type

Create a `.as` file that extends the base record with your
`@meta.id` primary key (and optionally shadow columns — covered
below):

```atscript
// In a `.as` file the import path has no `.as` extension: `/store` resolves
// to the package's raw atscript model. In `.ts` the same `/store` is the
// runtime class.
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @ui.table.exclude
    @db.default.uuid
    id: string

    // Indexable shadow columns from workflow context — covered below.
    @meta.label 'Invite Email'
    @wf.store.fromContext 'email'
    @db.index.plain 'email_idx'
    inviteEmail?: string

    @meta.label 'Invite Role'
    @wf.store.fromContext 'roleName'
    @db.index.plain 'role_idx'
    inviteRole?: string
}
```

The base `AsWfStateRecord` already declares:

| Column           | Type               | Notes                                                                                            |
| ---------------- | ------------------ | ------------------------------------------------------------------------------------------------ |
| `handle`         | `string`           | Opaque correlation token; uniquely indexed (`handle_idx`).                                       |
| `schemaId`       | `string`           | The workflow ID as it is registered ([its spelling](#querying-shadows)); indexed (`schema_idx`). |
| `state`          | JSON               | `{ context, indexes, meta? }` — the full state blob. `@db.json`, hidden from list views.         |
| `expiresAt?`     | `number.timestamp` | Optional expiry; indexed (`expires_idx`).                                                        |
| `updatedAt`      | `number.timestamp` | Set on every write; indexed (`updated_idx`).                                                     |
| `createdAt`      | `number.timestamp` |                                                                                                  |
| `createdBy?`     | `string`           | Stamped by the `actor` resolver.                                                                 |
| `lastUpdatedBy?` | `string`           |                                                                                                  |

### 2. Register the table with your db space

Standard atscript-db wiring — see
[db.atscript.dev / API / Tables](https://db.atscript.dev):

```ts
import { dbSpace } from "./db";
import { WfStateRow } from "./schemas/WfStateRow.as";

export const wfStateTable = dbSpace.table(WfStateRow);
```

### 3. Construct the store

```ts
import { AsWfStore } from "@atscript/moost-wf/store";
import { wfStateTable } from "../db";
import { useSession } from "../auth/use-session";

export const wfStore = new AsWfStore({
  // biome-ignore lint/suspicious/noExplicitAny: store touches base columns; subtype generic
  table: wfStateTable as any,
  actor: () => useSession()?.username,
});
```

Expired rows are not deleted on their own: schedule
[`cleanup()`](#cleanup) next to the store.

Three options:

- **`table`** — your `AtscriptDbTable` of `WfStateRow`. Loose
  generic because the subtype is structurally a different annotated
  type than the base; the store only touches base columns +
  shadow columns.
- **`clock`** _(optional)_ — `{ now(): number }`. Default is
  `Date.now`. Inject a fake clock in tests.
- **`actor`** _(optional)_ — returns the username/principal stamped
  onto `createdBy` / `lastUpdatedBy`. Called per write. Returning
  `undefined` leaves the columns null.

### 4. Hand it to `HandleStateStrategy`

```ts
import { HandleStateStrategy } from "@moostjs/event-wf";

const handleStrategy = new HandleStateStrategy({ store: wfStore, hashHandles: true });
```

Plug it into your workflow controller as shown at the top of this
page. `hashHandles` keeps the handles out of the table — see the next
section.

## Handles hashed at rest

A handle is a bearer credential: whoever holds it resumes the workflow (an
invite link, a password reset). With `hashHandles` the strategy stores a hash
of each handle, never the handle itself, so a database backup, replica or
leaked row is not a usable link. `AsWfStore` needs no change: the `handle`
column holds the hash: `wfh1_` + 43 characters (SHA-256), or `wfk1_` + 43
with a secret (HMAC).

```ts
// Plain SHA-256: enough for the default random handles.
new HandleStateStrategy({ store: wfStore, hashHandles: true });

// HMAC with a server secret: for a custom `generateHandle` whose handles can be guessed.
new HandleStateStrategy({ store: wfStore, hashHandles: { secret: process.env.WF_HANDLE_SECRET! } });
```

- **Off by default.** Turn it on for every `HandleStateStrategy` backed by
  `AsWfStore`.
- **Rows stored before hashing.** Rows written before you turned it on keep
  their raw handle as their key. With the default handle generator those
  handles still resume: the first resume reads the raw key once and moves the
  row to the hashed key (or consumes it if the flow finishes); the handle
  doesn't change. With a custom `generateHandle` the fallback is off unless
  you pass
  `hashHandles: { legacyHandle: (token) => /* exactly the shape you issued */ }`
  (`rawFallback: true` without `legacyHandle` throws). The fallback is
  deprecated (`rawFallback` and `legacyHandle` with it) and a later
  `@prostojs/wf` release removes it: a raw-key handle that never expires then
  stops resuming, so give flows a TTL.
- **Revoking a link.** Call `consume(handle)` on the strategy that issued it:
  it deletes the row under its hashed key, and under the raw key while the
  raw-key fallback is on. The handle is the part of the `wfs` token after the
  first `.` — the token is `<strategy name>.<handle>` (`default.<handle>` with
  a single strategy):

  ```ts
  const handle = wfs.slice(wfs.indexOf(".") + 1); // "default.<handle>" → "<handle>"
  await handleStrategy.consume(handle);
  ```

  Without the strategy instance (a separate process, a database job), the key
  is `hashWfHandle(handle, secret?)` from `@moostjs/event-wf`, with the same
  `secret` as `hashHandles` — and delete the raw handle too: a row not resumed
  since hashing was turned on still sits there, and the link would still
  resume:

  ```ts
  import { hashWfHandle } from "@moostjs/event-wf";

  await wfStore.delete(hashWfHandle(handle)); // pass the secret when you hash with one
  await wfStore.delete(handle); // a row stored before hashing was turned on
  ```

  Shadow columns (`@wf.store.fromContext`) remain the way to query rows. Full
  reference: [Hash the tokens in the store](https://moost.org/wf/state#hash-the-tokens-in-the-store)
  in the Moost docs.

- **Changing or removing the secret** invalidates every open handle.
- **New handles** are 22 URL-safe characters instead of a UUID; don't parse
  their shape.

An expired, already-used or unknown handle is refused with HTTP `410` and
`code: "WF_EXPIRED"` (a malformed token: `410`, `WF_INVALID_TOKEN`) — branch on
the code, not the message. `<AsWfForm>` then shows the message and a Start over
button: see [Expired runs](/workflows/client#expired-runs).

## Shadow columns: `@wf.store.fromContext`

The full workflow state lives inside the `state` JSON blob — opaque
to SQL. **Shadow columns** are top-level table columns that get
mirrored from `state.context` on every write, so you can query them
with regular indexes.

### Declaring a shadow

Add a column to your row that extends `AsWfStateRecord`, with
`@wf.store.fromContext 'path.in.context'`:

```atscript
@meta.label 'Invite Email'
@wf.store.fromContext 'email'
@db.index.plain 'email_idx'
@ui.form.grid.colSpan 'half'
inviteEmail?: string

@meta.label 'Invite Role'
@wf.store.fromContext 'roleName'
@db.index.plain 'role_idx'
inviteRole?: string
```

The plugin enforces a few rules at compile time:

- Path must be dot-notation only (`a.b.c`); no arrays, no wildcards.
- Field must be **optional** (`?:`) or have a default — context
  shape varies between steps and a path-miss writes null.
- Field's underlying primitive must be `string | number | boolean`.
  No arrays, decimals, objects, or unions (of literals neither). A
  `number.timestamp` is a number.
- Cannot annotate a `@meta.id` field.

### What happens on each `set()`

Every `wfStore.set(handle, state)` runs through `applyShadows`:

1. For each declared shadow field, walk the dot-path into
   `state.context`.
2. Coerce the value to the declared primitive type. Wrong type →
   write null and log once per field per process.
3. **Hit**: copy to the column.
4. **Miss on optional field**: write null (clears stale value).
5. **Miss on default-bearing field**: omit (DB default fires on
   insert; prior value sticks on update).

### Querying shadows

Once written, shadows are first-class table columns:

```ts
const pending = await wfStateTable.findMany({
  filter: { schemaId: "/users/invite", inviteEmail: "alice@example.com" },
});
```

`schemaId` holds the id as Moost registered the workflow: with a leading slash and the
`globalPrefix`, `/api/users/invite`. Rows of an app whose prefix has no slash (`"api"`)
may be older and hold `api/users/invite`; they still resume. While there are such
rows, ask for both: `schemaId: { $in: ["/api/users/invite", "api/users/invite"] }`.
In code, compare `normalizeWfId(row.schemaId)`.

The classic admin-UI use case: "show all pending invites for
this email" without scanning JSON blobs.

### Backfilling: `heal()`

Adding a shadow column after the fact? Existing rows have nothing
in the new column. `heal()` re-runs `applyShadows` over the table:

```ts
const updated = await wfStore.heal();
console.log(`Backfilled ${updated} rows.`);
```

Options:

- `filter?: Record<string, unknown>` — narrow the scan (e.g. only
  rows for one `schemaId`, or only rows whose new column is still empty:
  `{ approver: null }`).
- `batchSize?: number` — default 100.

No-op when no `@wf.store.fromContext` fields are declared.

## Cleanup

Expired rows accumulate unless you cull them. `cleanup()` deletes
where `expiresAt <= now()`:

```ts
const deleted = await wfStore.cleanup();
```

Options:

- `retention?: number` — milliseconds. Delete rows where
  `expiresAt <= now() - retention` (a grace period past expiry).
  Default 0 (drop everything ≤ now).
- `Number.POSITIVE_INFINITY` — no-op (returns 0); useful as an
  "off" switch.

Nothing calls it for you — schedule it when you construct the store:

```ts
const RETENTION_MS = 86_400_000; // 1 day grace

app.addInitHook(() => {
  const timer = setInterval(() => {
    wfStore.cleanup({ retention: RETENTION_MS }).catch((err) => {
      console.error("[wf-store] cleanup failed:", err);
    });
  }, 5 * 60_000);
  timer.unref();
  app.addDisposeHook(() => clearInterval(timer));
});
```

`app` is your `Moost` instance; `addDisposeHook` stops the timer on
`app.dispose()`, so tests and graceful shutdowns don't leak it.

## Race-safe consume: `getAndDelete`

Every resume consumes the state it reads: the engine calls
`consume(token)`, which calls `wfStore.getAndDelete`. Whether the
same token works again depends on where the run pauses next (see
[How resume works on the wire](/workflows/outlets-resume#how-resume-works-on-the-wire)).
The store guarantees:

1. `findRow(handle)` to load the state.
2. A delete of exactly the row that was read: its handle, primary
   key, `createdAt` and `updatedAt`.
3. `deletedCount === 1` gate — only the caller whose delete
   returned 1 gets the state; concurrent callers get `null`.

That's why two simultaneous clicks on a magic-link don't both
proceed. A run that pauses again is stored under the same handle: a
request that read the state before that pause gets `null`, and the
new state stays. An attempt counter in the workflow context therefore
counts parallel requests too.

## Subclassing for sharded / multi-tenant tables

Most behaviour lives in `protected` methods, designed for
extension. The two most common overrides:

```ts
class TenantedAsWfStore extends AsWfStore {
  constructor(
    private tenantId: string,
    opts: AsWfStoreOptions,
  ) {
    super(opts);
  }

  // Layer tenant scope into every read.
  protected async findRow(handle: string) {
    return (await this.table.findOne({
      filter: { handle, tenantId: this.tenantId },
    })) as never;
  }

  // Stamp tenantId on every write.
  protected buildSetPayload(handle: string, state: any, opts: any) {
    return { ...super.buildSetPayload(handle, state, opts), tenantId: this.tenantId };
  }
}
```

When overriding `findRow`, **return the whole row**, without a
`$select`. `getAndDelete` deletes only the row that `findRow`
returned, so a filter you add there (`tenantId`) holds for the
consume too. A row without its primary key, `createdAt` or
`updatedAt` makes `getAndDelete` throw.

## Where to go next

- [Outlets & Resume](/workflows/outlets-resume) — the killer use
  case for durable state: pause + resume across channels.
- [db.atscript.dev](https://db.atscript.dev) — the `AtscriptDbTable`
  API, schemas, query syntax.
- [Recipes](/workflows/recipes) — the invite + register flow uses
  `AsWfStore` end-to-end.
