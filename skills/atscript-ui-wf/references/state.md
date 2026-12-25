# state

Persistent workflow state via `AsWfStore` + `@wf.store.fromContext` shadow columns.

## Contents

- [AsWfStore overview](#aswfstore-overview)
- [Constructor](#constructor)
- [AsWfStateRecord base schema](#aswfstaterecord-base-schema)
- [Extending AsWfStateRecord](#extending-aswfstaterecord)
- [Shadow columns — @wf.store.fromContext](#shadow-columns--wfstorefromcontext)
- [Shadow column constraints](#shadow-column-constraints)
- [Methods](#methods)
- [When to run heal()](#when-to-run-heal)
- [CJS limitation](#cjs-limitation)
- [Wiring AsWfStore into the workflow engine](#wiring-aswfstore-into-the-workflow-engine)
- [Recipe — invite + register flow with shadow column lookup](#recipe--invite--register-flow-with-shadow-column-lookup)

## AsWfStore overview

`AsWfStore` implements `WfStateStore` from `@moostjs/event-wf`. It is a **DB-backed persistent state store** keyed on `handle` (the workflow state token).

The default `@moostjs/event-wf` setup ships with an in-memory store. Use `AsWfStore` when:

- State must survive process restarts.
- Multiple service instances share the same flow set.
- Flows pause long enough that memory eviction is a risk (magic links, webhook callbacks).
- You want to query paused flows from an admin UI (extend the schema with shadow columns).

Import:

```typescript
import { AsWfStore, AsWfStateRecord } from "@atscript/moost-wf/store";
```

Note the `/store` subpath. **ESM-only** — see [CJS limitation](#cjs-limitation).

## Constructor

```typescript
new AsWfStore({
  table: AtscriptDbTable<TRow>,
  clock?: { now(): number },
  actor?: () => string | undefined,
})
```

| Option  | Default                     | Purpose                                                                                                                                                                 |
| ------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table` | (required)                  | `AtscriptDbTable<TRow>` from `@atscript/db` — your schema extension. See [Extending AsWfStateRecord](#extending-aswfstaterecord).                                       |
| `clock` | `{ now: () => Date.now() }` | testability — override for deterministic expiry tests                                                                                                                   |
| `actor` | `undefined`                 | callback returning the current user / service id. Stamps `createdBy` on insert, `lastUpdatedBy` on update. Invoked **at write time** — wire to your session composable. |

## AsWfStateRecord base schema

Exported by `@atscript/moost-wf` as an interface — extend it in your project.

| Column           | Type               | Annotations                                                                   | Notes                                                                                                                                                               |
| ---------------- | ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `handle`         | `string`           | `@db.index.unique 'handle_idx'`, `@expect.maxLength 256`, `@ui.table.exclude` | engine's state token; primary correlation key                                                                                                                       |
| `schemaId`       | `string`           | `@db.index.plain 'schema_idx'`, `@expect.maxLength 256`                       | workflow id as registered (`'/api/auth/login'`); older rows lack the leading slash and still resume. Compare `normalizeWfId(row.schemaId)`; query `{ $in: [both] }` |
| `state`          | object             | `@db.json`, `@ui.table.exclude`                                               | `{ context: JsonValue, indexes: number[], meta?: ... }` — opaque snapshot                                                                                           |
| `expiresAt?`     | `number.timestamp` | `@db.index.plain 'expires_idx'`                                               | optional expiry; `cleanup()` deletes past this                                                                                                                      |
| `updatedAt`      | `number.timestamp` | `@db.default.now`, `@db.index.plain 'updated_idx'`                            | bumped on every `set()`                                                                                                                                             |
| `createdAt`      | `number.timestamp` | —                                                                             | set once on insert                                                                                                                                                  |
| `createdBy?`     | `string`           | `@expect.maxLength 128`, `@ui.table.exclude`                                  | actor at insert                                                                                                                                                     |
| `lastUpdatedBy?` | `string`           | `@expect.maxLength 128`, `@ui.table.exclude`                                  | actor on each update                                                                                                                                                |

The schema deliberately **does not declare a primary key**. The consumer's extension adds `@meta.id` on whichever column they choose (`id` UUID is the typical default). The store reads/writes by `handle`, not by `@meta.id`.

See `atscript-db` skill for the `@db.*` annotation surface used here.

## Extending AsWfStateRecord

```atscript
// src/wf/wf-state.as
//
// `.as` imports omit the `.as` extension: in a `.as` file `/store` resolves to
// the raw atscript model (`/store.as` export); in `.ts` it is the runtime class.
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string

    // Shadow column — copied from state.context.email on every set()
    @wf.store.fromContext 'email'
    @db.index.plain 'wf_email_idx'
    @expect.maxLength 256
    inviteEmail?: string
}
```

Then wire it in your DB space (see `atscript-db` skill for the full DbSpace setup):

```typescript
import { defineDbSpace } from "@atscript/db";
import { WfStateRow } from "./wf-state.as";

export const wfStatesTable = dbSpace.defineTable(WfStateRow);
```

And construct the store:

```typescript
const wfStore = new AsWfStore({
  table: wfStatesTable,
  actor: () => useSession().userId,
});

// Nothing deletes expired rows unless you schedule cleanup():
app.addInitHook(() => {
  const sweep = () => wfStore.cleanup({ retention: 86_400_000 }).catch(console.error);
  const timer = setInterval(sweep, 5 * 60_000);
  timer.unref();
  app.addDisposeHook(() => clearInterval(timer));
});
```

The package's `/store.as` export ships the raw `.as` model; a `.as` file reaches it as `'@atscript/moost-wf/store'` (the `'…/store.as'` spelling resolves to the same module).

## Shadow columns — @wf.store.fromContext

```atscript
@wf.store.fromContext 'path.in.context'
inviteEmail?: string
```

A **shadow column** is a top-level DB column whose value is copied from `state.context` on every `AsWfStore.set()`. Lets you index, filter, and sort paused flows on context values without scanning the JSON `state` blob.

Path syntax: dot-notation only. `'a'`, `'a.b'`, `'a.b.c'`. **No** arrays, **no** wildcards, **no** bracket access. The plugin's validator rejects invalid syntax at compile time.

The annotation runs on every `set()`:

```typescript
// Cache built once per AsWfStore instance via scanShadowFields()
for (const spec of specs) {
  const raw = resolvePath(state.context, spec.path);
  const coerced = coerceShadowValue(raw, spec);
  if (coerced !== undefined) payload[spec.field] = coerced;
  else if (spec.optional) payload[spec.field] = null;
}
```

## Shadow column constraints

| Rule                                                                         | Why                                                                                                     | Enforced                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Field type must be `string \| number \| boolean`                             | shadow copy is by value; no nested JSON                                                                 | plugin validator (compile-time)  |
| Field must be **optional** (`?:`) OR carry `@meta.default` / `@db.default.*` | context shape varies between steps → path-miss writes `null` (optional) or relies on default (required) | plugin validator (compile-time)  |
| Cannot apply to `@meta.id` (PK)                                              | shadow must not overwrite the row identifier                                                            | plugin validator (compile-time)  |
| Path-miss on optional field → writes `null`                                  | clears stale value if context changes between pauses                                                    | runtime                          |
| Type mismatch (e.g. ctx value is an object)                                  | logs **once per field per store instance**, writes `null`, continues                                    | runtime (`onShadowTypeMismatch`) |

Required fields without DB defaults will fail the insert on first `set()` where the context path misses. Make the column optional (or give it `@db.default.*`) unless you can guarantee the path is set in every step.

Annotation supports only one path per field.

## Methods

All async. All operate on `handle`.

| Method                           | Returns                                  | Notes                                                                                                                                           |
| -------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `set(handle, state, expiresAt?)` | `Promise<void>`                          | upserts. On insert, stamps `createdAt` + `createdBy` (actor). On update, `replaceMany` + bumps `updatedAt` + `lastUpdatedBy`. Applies shadows.  |
| `get(handle)`                    | `Promise<{ state, expiresAt? } \| null>` | reads + auto-deletes if expired (fire-and-forget delete). Returns `null` past expiry.                                                           |
| `getAndDelete(handle)`           | `Promise<{ state, expiresAt? } \| null>` | **race-safe single-use consume.** Use this on resume — never `get()` then `delete()`.                                                           |
| `delete(handle)`                 | `Promise<void>`                          | explicit removal                                                                                                                                |
| `cleanup({ retention? })`        | `Promise<number>`                        | delete rows with `expiresAt <= now - retention`. No retention → delete past-expiry. `Number.POSITIVE_INFINITY` → no-op. Returns `deletedCount`. |
| `heal({ filter?, batchSize? })`  | `Promise<number>`                        | re-apply shadow columns to existing rows. Batches at `batchSize ?? 100`. Returns count of rows updated.                                         |

### getAndDelete contract

`findRow` → delete of exactly the row read (handle + primary key + `createdAt` + `updatedAt`) → check `deletedCount === 1`. Two concurrent callers: only one's delete returns `1`; the other returns `null`. A run that pauses again is stored under the SAME handle: a caller that read the state before that pause gets `null` and the new state stays, so attempt counters in the context hold under parallel requests. **If you subclass `AsWfStore` and override `findRow`, return the whole row (no `$select`)** — a row without those columns makes `getAndDelete` throw; an extra filter in `findRow` holds for the consume too.

This is why "use `getAndDelete` not `get` + `delete`": separate calls are not atomic — two concurrent resumes could both observe the row and both proceed, double-firing the post-resume flow.

### Subclass-friendly methods (protected)

Override these to customize without rewriting the public surface:

| `protected` method                     | Purpose                                                      |
| -------------------------------------- | ------------------------------------------------------------ |
| `getActor()`                           | resolve actor at write time (default: call `opts.actor?.()`) |
| `findRow(handle)`                      | sharded / multi-tenant lookup                                |
| `assembleResult(row)`                  | reattach `schemaId` to JSON blob                             |
| `buildSetPayload(handle, state, opts)` | add custom columns on write                                  |
| `applyShadows(payload, state)`         | customize shadow copy                                        |
| `scanShadowFields()`                   | use a different annotation as the source                     |
| `resolveFieldPrimitive(fieldType)`     | extend supported primitives                                  |

## When to run heal()

- After adding a new `@wf.store.fromContext` field — existing rows have `null` / missing column → run `heal()` to backfill.
- After changing a path on an existing annotation — old rows hold the value from the old path.
- After observing `[atscript-ui] AsWfStore: @wf.store.fromContext field "..." expected ... but got ...` warnings — they fire once per field per process, so you may need `heal()` once the bug is fixed.
- Optional `filter` narrows the scan (`{ schemaId: { $in: ['/api/auth/invite', 'api/auth/invite'] } }` to backfill only one flow; `{ approver: null }` for only the rows whose new column is still empty).

`heal()` is a no-op if the schema declares no `@wf.store.fromContext` fields.

## CJS limitation

`@atscript/moost-wf/store` ships ESM only. **Triggered by:** any `import` of `@atscript/moost-wf/store` or `@atscript/moost-wf/store.as` in your server code. **Fix:** set `"type": "module"` in the consumer's `package.json` and bundle ESM. CJS consumers must drop `AsWfStore` and use the in-memory store from `@moostjs/event-wf` (no persistence).

This is SKILL.md invariant 9.

## Wiring AsWfStore into the workflow engine

`MoostWf` takes no store option. The store is plugged in **per request** via `HandleStateStrategy` from `@moostjs/event-wf`, passed into `handleAsOutletRequest({ state })`. Pattern:

```typescript
import { Controller } from "moost";
import { Post } from "@moostjs/event-http";
import {
  MoostWf,
  HandleStateStrategy,
  EncapsulatedStateStrategy,
  createEmailOutlet,
} from "@moostjs/event-wf";
import { createAsHttpOutlet, handleAsOutletRequest } from "@atscript/moost-wf";
import { AsWfStore } from "@atscript/moost-wf/store";

const wfStore = new AsWfStore({
  table: wfStatesTable,
  actor: () => useSession()?.userId,
});

const handleStrategy = new HandleStateStrategy({ store: wfStore, hashHandles: true });

@Controller()
export class WorkflowsController {
  constructor(private readonly wf: MoostWf) {}

  @Post("wf")
  handle() {
    return handleAsOutletRequest(
      {
        allow: ["auth/invite" /* ... */],
        // Single-strategy shortcut: pass the instance directly (registered as
        // name 'default'). Use AsWfStore on every flow. For mixed persistence
        // use the named registry — see the note below.
        state: handleStrategy,
        outlets: [createAsHttpOutlet(), createEmailOutlet(sendEmail)],
        token: { read: ["body", "query", "cookie"], write: "body", name: "wfs" },
      },
      this.wf, // `MoostWf` itself: a hand-built runner that drops `strategy` or `eventContext` fails at the first pause
    );
  }
}
```

`state` accepts a single `WfStateStrategy` instance (auto-registered as name `'default'`) or a named registry `{ strategies: Record<name, WfStateStrategy>, default: name | ((wfid, flowId) => name) }`. Mix `HandleStateStrategy` (outlet-resumable, durable) with `EncapsulatedStateStrategy` (stateless) by registering both and routing per `flowId`, the registered id (`wfid` is the client's spelling, `users/invite` or `/users/invite`: by it the caller would choose the strategy):

```typescript
state: {
  strategies: { handle: handleStrategy, encapsulated: encapsulatedStrategy },
  default: (_wfid, flowId) => (RESUMABLE.has(normalizeWfId(flowId)) ? "handle" : "encapsulated"),
},
```

**Encapsulated tokens can be replayed.** The server keeps nothing: a client can send an older token again, also after the end of the run, so a counter of tries in the context protects nothing. Use `HandleStateStrategy` for passwords, codes, payments and every step that must not run twice; encapsulated only for forms that collect data. Give both a `defaultTtl`, without it a token never expires.

The active strategy name is embedded in the issued token as `<name>.<raw>`, so resume always re-selects the strategy that persisted the state — each can keep its own storage. Names must match `/^[A-Za-z0-9_-]+$/`. A step can also escalate at runtime via `swapStrategy('name')`. Full registry reference: the `moostjs` skill (`event-wf.md` · State strategies). `AsWfStore` implements `WfStateStore` from `@moostjs/event-wf`; `HandleStateStrategy` accepts any `WfStateStore` implementation. Adapter bootstrap stays vanilla: `app.adapter(new MoostWf())` with no options.

### Handles hashed at rest (`hashHandles`)

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Always pass `hashHandles: true` (or `{ secret }` for a guessable custom `generateHandle`) with `AsWfStore`: the `handle` column then holds `wfh1_…` (`wfk1_…` with a secret), never the client's token. Off by default.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2   | No `AsWfStore` change needed — hashing lives in the strategy. Revoke a link: `await handleStrategy.consume(handle)` (deletes the hashed key, and the raw key while the raw-key fallback is on). `handle` = the `wfs` token after its first `.` (token = `<strategy name>.<handle>`; `default.<handle>` with one strategy). Without the strategy instance (separate process / job): `wfStore.delete(hashWfHandle(handle, secret?))` (`hashWfHandle` from `@moostjs/event-wf`) AND `wfStore.delete(handle)` (a row from before hashing, not yet resumed, still resumes via the fallback). Ref: moost docs `wf/outlets` · Hashing Handles. |
| 3   | Rows stored with a raw default (UUID) handle before hashing was on still resume — the first resume reads the raw key once and moves the row to the hashed key (or consumes it if the flow finishes); the handle doesn't change. The raw-key fallback is transitional (a future `@prostojs/wf` release removes it) — give flows a TTL. Custom `generateHandle` → fallback off unless `hashHandles: { legacyHandle: (token) => boolean }`; `rawFallback: true` without it throws.                                                                                                                                                         |
| 4   | New handles are 22 base64url chars, not UUIDs — never parse token shape. Changing the secret invalidates all open handles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 5   | Expired / used / unknown handle → `410` `code: "WF_EXPIRED"`; malformed token → `410` `WF_INVALID_TOKEN`. Branch on `code`. Client: [Expired runs](client.md#expired-runs).                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Recipe — invite + register flow with shadow column lookup

End-to-end pattern: admin invites a user by email → store stamps `inviteEmail` shadow column → admin "resend invite" UI queries `wf_states` by `inviteEmail`.

### Form

```atscript
@wf.context.pass 'email'
export interface InviteForm {
    @meta.label 'Email'
    email: string.email
}
```

### Schema extension

```atscript
// src/wf/wf-state.as
import { AsWfStateRecord } from '@atscript/moost-wf/store'

@db.table 'wf_states'
export interface WfStateRow extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string

    @wf.store.fromContext 'email'
    @db.index.plain 'wf_email_idx'
    @expect.maxLength 256
    inviteEmail?: string
}
```

### Workflow

```typescript
@Workflow("admin/invite")
@WorkflowSchema<{ email?: string }>([{ id: "collect" }, { id: "send-email" }])
flow() {}

@Step("collect")
collect(
  @WfInput() input: InviteForm,
  @WorkflowParam("context") ctx: { email?: string },
) {
  ctx.email = input.email;          // → copied to shadow column on engine.set()
}

@Step("send-email")
async sendEmail(@WorkflowParam("context") ctx: { email?: string }) {
  return outletEmail(ctx.email!, "invite", { ... });   // pause via outlet
}
```

When the engine pauses (between `collect` and `send-email`, or at the outlet), `AsWfStore.set()` runs and `state.context.email` lands in `wf_states.inviteEmail`.

### Admin "resend" query

```typescript
const paused = await wfStatesTable.findMany({
  filter: { inviteEmail: { $eq: "u@x.io" } },
  controls: { $sort: { updatedAt: -1 }, $limit: 1 },
});
```

Indexed lookup by email, no JSON scan. Cross-link `atscript-db` skill's `queries.md` for the filter operator surface.

### When the resume succeeds

The follow-up `getAndDelete(handle)` removes the row atomically. Don't `delete()` separately.
