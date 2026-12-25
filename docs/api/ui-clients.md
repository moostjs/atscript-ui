---
description: The functions of @atscript/ui for requests - how the clients of forms and tables are made, and the memory of /meta, which has to be emptied when another user signs in.
package: "@atscript/ui"
outline: [2, 3]
---

# Clients & the Meta Cache

Tables, pickers and saved views send their requests through a `Client` of [`@atscript/db-client`](https://db.atscript.dev/http/client). With these functions of [`@atscript/ui`](/api/ui) you say how such a client is made, and you control how long the description of a table (`/meta`) is kept.

## Make the clients

### `setDefaultClientFactory()` {#setdefaultclientfactory}

```typescript
function setDefaultClientFactory(factory: ClientFactory): void;
```

How every table, form and picker of the app gets its client: with a token, headers, or a `fetch` of your own, such as the one of Aooth that [renews the session](https://aooth.moost.org/auth/client). Call it once, before the first of them. A form, a table or a workflow with its own `clientFactory` uses that one. The form and table packages export it too.

```ts
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/ui";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, headers: { "X-Shop": "berlin" } }),
);
```

Guide: [Sign the requests](/forms/references#authenticated-fetches-clientfactory).

### `ClientFactory` {#clientfactory}

```typescript
type ClientFactory = (url: string, options?: ClientFactoryOptions) => ClientLike;

type ClientFactoryOptions = Pick<ClientOptions, "metaKey" | "metaStore"> & { locale?: string };
```

**Pass `options` on**, as `{ ...options }` above. They have the language of the user, for translated answers, and what the cache below needs.

`ClientLike` is a type of `@atscript/db-client`: a `Client`, or an object of yours [with the same functions](https://db.atscript.dev/http/client-like).

::: warning Do you keep your clients? Then one for each address and language
A client answers in the language that it was made for. If you keep it by its address alone, a user who switches the language gets the texts of the other one:

```ts fragment
const clients = new Map<string, Client>();
setDefaultClientFactory((url, options) => {
  const key = `${options?.locale ?? ""} ${url}`;
  const client = clients.get(key) ?? new Client(url, { ...options, fetch: appFetch });
  clients.set(key, client);
  return client;
});
```

On a server, never give one client to several requests: it remembers the `/meta` of the first user.
:::

### `getDefaultClientFactory()` {#getdefaultclientfactory}

```typescript
function getDefaultClientFactory(): TypedClientFactory;

type TypedClientFactory = <T extends AtscriptClientShape = AtscriptClientShape>(
  url: string,
  options?: ClientFactoryOptions,
) => ClientLike<T>;

/** Back to `new Client(url, options)`, for tests. */
function resetDefaultClientFactory(): void;
```

The factory of the app, for requests of your own. With a type you get a typed client:

```ts fragment
const orders = getDefaultClientFactory()<typeof Order>("/api/orders");
await orders.insert(order);
```

## The meta cache {#meta-cache}

A table, a picker and a filter with the same address share one request to `/meta`, and its answer is kept in the browser.

### `setMetaCacheIdentity()` {#setmetacacheidentity}

```typescript
function setMetaCacheIdentity(key: string | null | undefined): void;
function getMetaCacheIdentity(): string | null | undefined;
```

::: danger Call it after every sign-in and sign-out
What `/meta` says depends on the user. If another user signs in without a reload of the page, the tables still show the columns and the actions of the user before.
:::

Tells who is signed in. Another key than before empties the cache, the same one keeps it. Name the user **and** the role, as both decide what `/meta` has: `` `${user.id}:${user.role}` ``, and `null` when nobody is signed in. Call it also when you read the current user again. Tables that stay on the page keep their columns: give them the user as `key`, so that they are made anew.

It also switches on the [memory for saved views](/tables/preset-rules#session-cache).

### `resetMetaCache()` {#resetmetacache}

```typescript
function resetMetaCache(): void;
/** Calls you at every reset, for a memory of your own that belongs to the user. Returns the function that ends it. */
function onMetaCacheReset(listener: () => void): () => void;
```

Empties the cache, with the rows and texts of the [dictionaries](/api/ui-value-help). Components that are on the page keep what they have, until they are made anew. A client that you made yourself outside of the cache needs its own `client.invalidateMeta()`.

### `getMetaEntry()` {#getmetaentry}

```typescript
function getMetaEntry(
  url: string,
  factory?: ClientFactory,
  options?: MetaEntryOptions,
): MetaCacheEntry;

interface MetaCacheEntry {
  client: ClientLike;
  meta: Promise<MetaResponse>;
  type: Promise<TAtscriptAnnotatedType>;
  resolved?: Promise<ResolvedValueHelp>;
}
```

The kept `/meta` of an address, with its client and the type of its rows. A request is only sent for the first one who asks. After a failure the next call asks again. `factory` and `metaKey` count only for this first call. `resolved` is there after somebody has read the address as a [dictionary](/api/ui-value-help#resolvevaluehelp).

There is one entry for each address **and** language. In a page that is rendered on a server nothing is kept: each call makes a new entry, so no user sees what another one may see. Do not change the objects that you get, others use them too.

#### `MetaEntryOptions`

| Option    | Default                 | Meaning                                                                                                          |
| --------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `metaKey` | the address             | For [addresses with a parameter](#parametric-mounts-metakey)                                                     |
| `texts`   | the language of the app | The texts of the app. Their locale is that of the request, and the texts that the server sends are added to them |

### `getMetaTableDef()` {#getmetatabledef}

```typescript
function getMetaTableDef(
  entry: MetaCacheEntry,
  texts?: { locale(): string | undefined; t: UiT },
): Promise<TableDef>;
```

The [definition of the table](/api/ui-tables#tabledef), made once for each entry and language.

### `retainMetaEntry()`, `setMetaCacheMaxEntries()` {#retainmetaentry}

```typescript
function retainMetaEntry(entry: MetaCacheEntry): () => void;
function setMetaCacheMaxEntries(max?: number): void;
```

The cache keeps the 100 entries that were used last. `setMetaCacheMaxEntries()` changes that: `Infinity` for no limit, nothing for 100 again.

Tables and pickers on the page hold their entry, so that it is not dropped. If you use an entry for longer, hold it as well, and call the returned function at the end:

```ts fragment
const release = retainMetaEntry(getMetaEntry("/api/orders"));
// later
release();
```

A reset drops held entries too.

## Addresses with a parameter {#parametric-mounts-metakey}

A controller under `/api/shops/:shop/orders` has the same `/meta` for every shop, but another address for each. Name the pattern as `metaKey`, and only the first shop loads it. For the next one the server answers `304`, without a body:

```ts fragment
getMetaEntry(`/api/shops/${shop}/orders`, undefined, { metaKey: "/api/shops/:shop/orders" });
```

A table has the prop `metaKey` for it (Vue: `meta-key`).

- Use it only when `/meta` does not depend on the parameter. If it does, the answers are still right, but nothing is saved.
- An API on another domain has to [allow the header `If-None-Match` and show `ETag`](https://db.atscript.dev/http/client-meta#meta-store-cors). Otherwise `/meta` is loaded each time.
