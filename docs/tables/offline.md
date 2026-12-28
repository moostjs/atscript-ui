---
description: What a user sees when the network drops, how to keep rows on the device for a new start, and how your own components know that the app is offline.
---

# Without a Network

When the network drops, a table keeps what it shows and says from when it is. You have to do nothing for it. With a [store on the device](#store) it also opens without a network. For your own components there is `useNetworkStatus()`.

## What the user sees {#what-the-user-sees}

::: picture
![Two times the same orders. First with the line "Offline, data from 10:00 AM" and "Try now" above the rows, and the button "Send a reminder" pale. Then with the filter "Paid" and the text "Not available offline" in place of the rows.](/pictures/tables-offline.webp)

1. **The network drops.** The rows stay, and a line says from when they are, with **Try now** beside it. The button "Send a reminder" needs the server, so it is off.
2. **A filter that was not loaded** has no rows to show. It stays set.

:::

| Situation                                                                           | What happens                                                                                                                        |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| The network drops at a page                                                         | the rows, groups, key figures and charts stay, with "Offline, data from 14:05" once above the first of them                         |
| A filter, page, group or list of values that was not loaded                         | "Not available offline" in its place, and no error. The filter stays as it was typed                                                |
| The filter is taken away again                                                      | the rows and numbers of before are back                                                                                             |
| Actions of the server, the delete, the export                                       | off, with the hint "Not possible offline"                                                                                           |
| Links, and [actions of your app](./actions)                                         | stay on                                                                                                                             |
| A [workflow](/workflows/) or an [action with a form](./actions#input-forms) is sent | the form stays open with what was typed, and says that the server did not answer                                                    |
| The network is back                                                                 | all parts of the page that are older load again by themselves, without a sign of loading                                            |
| The user does not want to wait, and presses "Try now"                               | the table asks the server at once. Without an answer the button says "No answer yet" for five seconds, then it can be pressed again |

The same happens when the server is gone and the proxy before it answers 502, 503 or 504 to everything.

This needs nothing in your app. After a new start of the app a table has no rows without a network, unless [they are kept on the device](#store).

## Rows after a new start {#store}

The client of Atscript DB can keep what a user has seen, or a whole small table, on the device. The tables, key figures, charts and pickers then also open without a network, with the same "Offline, data from 14:05". You decide it for each model:

| In the model             | Without a network                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `@db.http.offline`       | what the user has seen: the same filter, order and page                               |
| `@db.http.offline 'all'` | other filters, searches, orders and totals, too. For small tables: at most 5,000 rows |

Give the store to all clients once, before the first table:

```ts
// src/offline.ts
import { Client } from "@atscript/db-client";
import { createOfflineStore } from "@atscript/db-client/offline";
import { setDefaultClientFactory, setMetaCacheIdentity } from "@atscript/ui";

const offline = createOfflineStore();
setDefaultClientFactory((url, options) => new Client(url, { ...options, offline }));

/** Call it when the server has said who is signed in, and with `null` at sign-out. */
export async function setUser(id: string | null) {
  await offline.setUser(id);
  setMetaCacheIdentity(id);
}
```

- **Without a user nothing is kept.** Call `setUser()` before the first table shows, for example with `await` in `src/main.ts` before the app is mounted. Another user starts with an empty store, and `null` deletes everything.
- **An app without a sign-in** gives a fixed name, such as `await setUser("everyone")`.
- **Do not call `setUser(null)` because a request got no answer.** Without a network nobody can say who is signed in, and the rows would be gone. An app that starts without a network has those of the last user who did not sign out.
- **With a sign-in**, let the server name the user of each answer too, so that nobody ever gets the rows of the user before. Aooth does it, and its [example for the app](https://aooth.moost.org/auth/client#offline) shows the start, a session that ends and a refresh that fails. Without Aooth: [`offlineOwner()`](https://db.atscript.dev/http/offline#owner).
- The rows are **not encrypted**, so leave the annotation out where they must not lie on a shared computer. What is kept, for how long, and what the server can delete: [Work offline](https://db.atscript.dev/http/offline) of Atscript DB.
- A table with [columns of codes](./value-labels) reads the names from their own table: mark that one, too.
- When the server answers all but one request, the rows of the device stand for that one, with the note. The table asks for them again after pauses that grow, up to a minute.
- Actions of the server, the delete and the [export](./export) stay off. Nothing that a user writes waits on the device.
- A form that saves what it has read should ask the server: `client.one(id, undefined, { offline: false })`.
- With a [`queryFn`](./query-function), return the answer of the client itself, or the time is lost: a copy such as `{ ...page }` does not have it.

For the app itself to open without a network, make it [installable with Moost](https://moost.org/webapp/pwa).

## Your own components {#network-status}

::: vue

```vue
<!-- src/OfflineBar.vue -->
<script setup lang="ts">
import { useNetworkStatus } from "@atscript/vue-table";

const network = useNetworkStatus();
</script>

<template>
  <p v-if="!network.online" role="status">You are offline.</p>
</template>
```

:::

::: react

```tsx
// src/offline-bar.tsx
import { useNetworkStatus } from "@atscript/react-table";

export function OfflineBar() {
  const network = useNetworkStatus();
  return network.online ? null : <p role="status">You are offline.</p>;
}
```

:::

It works anywhere in the app, also outside of a table. When the server renders the page, `online` is `true`.

For a button of your own, `network.retryNow()` asks the server at once, and `network.retry` says what the button can show: `"ready"`, `"asking"`, or `"unanswered"` for five seconds after nothing has answered. Until it is `"ready"` again a press does nothing, so nobody can flood the server. All buttons of a page share this. Mark it with `aria-disabled` and not with `disabled`, and it keeps the keyboard focus.

## When it is offline {#when}

- The browser says that there is no network, or a request of a table gets **no answer at all** and the server does not answer a question either. A 502, 503 or 504 counts as no answer: a proxy says so when nobody is behind it. The question is the `/meta` of a table, as a rule a "304 Not Modified" without content.
- **One request that fails alone** does not make the page offline. An ad blocker, a missing CORS header, a second API that is down or a 504 for one slow query stops one chart, and that chart shows its error with "Try again". The others go on.
- An answer that is an error, such as 500 or 429, is an answer. A request that the table itself cancels says nothing. One that your own `fetch` gives up after some time counts as one without an answer; take `AbortSignal.timeout()` for it, so that a [store on the device](#store) answers in its place.
- A 502, 503 or 504 that says **when to come again** (`params.retryAfter`, as Atscript DB makes it of `Retry-After`) comes from a server that is there. The table [waits and asks again](./export#throttled), and is not offline.
- When the proxy itself answers `/meta`, such as a cache of a CDN, or your server answers it while a service behind it is gone, the page stays online. Then each part has its own error.
- It is online again when the server answers something that was asked since, or when the browser says that the network is back.
- Wi-Fi without a way to the server is not seen by the browser. The table then repeats its question after 2, 5, 10, 20 and 40 seconds, then each minute. "Try now" does not change these pauses. In a tab that is hidden it does not ask.
- **A connection that comes and goes** does not load the page again and again: after each loss that follows within two minutes, the page waits longer before it takes the server for back, up to a minute.
- With a `fetch` of your own in the `Client` of Atscript DB, each error that it throws counts as no answer. In a [client of your own](/api/ui-clients#clientfactory) or a [`queryFn`](./query-function), an error counts when it is the `TypeError` of `fetch` as it is, or has the `name` `"TransportError"` and no `status`: [an example](/workflows/client#no-answer).
- With a `queryFn` the export stays on, as your rows may come from anywhere.

While all requests are answered, none of this sends one.

## With your own markup {#own-markup}

- `queryError` of the state, and `error` of `useTableGroups()`, `useTableTotals()`, `useTableChart()` and `useTableKpis()`, have an error with the `name` `"OfflineError"` and the message "Not available offline". Its `cause` is the error of the request.
- `useTableOfflineNote()` gives the text "Offline, data from 14:05", or an empty one. `offlineNote` of the four functions above is the same. Only one part of a page has the text at a time, so show it wherever you have it. A button beside it: [`retryNow()`](#network-status) of `useNetworkStatus()`, with the texts `UI_OFFLINE_RETRY`, `UI_OFFLINE_RETRYING` and `UI_OFFLINE_NO_ANSWER`.
- With [your own styles](/styling/shortcuts), `as-table-offline` is what stands in place of the rows, and `as-table-error` the same for an error.
- An action that is off has a [`disabledReason`](./action-availability), as one the server has turned off.

The words are [texts of the UI](/guide/i18n), whose codes begin with `UI_OFFLINE_`.

## Forms {#forms}

`<AsForm>` keeps what was typed, whatever happens to a save. Your app sends the save, so it also says that there was [no answer](/forms/saving-edits#no-answer). Nothing is sent later by itself: the user presses "Save" again.

## Next steps

- [Work offline](https://db.atscript.dev/http/offline): what Atscript DB keeps on the device
- [Refresh and Failures](./refresh): errors that are answers
- [Actions](./actions)
- [Export](./export#throttled): a server that is asked too often
