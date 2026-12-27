---
description: What a user sees when the network drops, how a table comes back by itself, and how your own components know that the app is offline.
---

# Without a Network

When the network drops, a table keeps what it shows and says from when it is. You have to do nothing for it. For your own components there is `useNetworkStatus()`.

## What the user sees {#what-the-user-sees}

::: picture
![Two times the same orders. First with the line "Offline, data from 10:00 AM" above the rows, and the button "Send a reminder" pale. Then with the filter "Paid" and the text "Not available offline" in place of the rows.](/pictures/tables-offline.webp)

1. **The network drops.** The rows stay, and a line says from when they are. The button needs the server, so it is off.
2. **A filter that was not loaded** has no rows to show. It stays set.

:::

| Situation                                                                           | What happens                                                                                                |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The network drops at a page                                                         | the rows, groups, key figures and charts stay, with "Offline, data from 14:05" once above the first of them |
| A filter, page, group or list of values that was not loaded                         | "Not available offline" in its place, and no error. The filter stays as it was typed                        |
| The filter is taken away again                                                      | the rows and numbers of before are back                                                                     |
| Actions of the server, the delete, the export                                       | off, with the hint "Not possible offline"                                                                   |
| Links, and [actions of your app](./actions)                                         | stay on                                                                                                     |
| A [workflow](/workflows/) or an [action with a form](./actions#input-forms) is sent | the form stays open with what was typed, and says that the server did not answer                            |
| The network is back                                                                 | all parts of the page load again by themselves, without a sign of loading where something is shown          |

Nothing is stored on the device: a table that was not loaded yet has no rows without a network. For the app itself to open then, make it [installable with Moost](https://moost.org/webapp/pwa).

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

## When it is offline {#when}

- The browser says that there is no network, or a request of a table gets **no answer at all**. An answer that is an error, such as 500 or 429, is an answer. A cancelled request says nothing.
- It is online again with the next answer, or when the browser says that the network is back.
- Wi-Fi without a way to the server is not seen by the browser. The table then asks the server itself for its `/meta`, as a rule a "304 Not Modified" without content: after 2, 5, 10, 20 and 40 seconds, then each minute. In a tab that is hidden it does not ask.
- With a [`queryFn`](./query-function) of your own, an error counts when it is a `TypeError` of `fetch` or has the `name` `"TransportError"`. The export stays on, as your rows may come from anywhere.

While the network is there, none of this sends a request.

## With your own markup {#own-markup}

- `queryError` of the state, and `error` of `useTableGroups()`, `useTableTotals()`, `useTableChart()` and `useTableKpis()`, have an error with the `name` `"OfflineError"` and the message "Not available offline". Its `cause` is the error of the request.
- `useTableOfflineNote()` gives the text "Offline, data from 14:05", or an empty one. `offlineNote` of the four functions above is the same. Only one part of a page has the text at a time, so show it wherever you have it.
- With [your own styles](/styling/shortcuts), `as-table-offline` is what stands in place of the rows, and `as-table-error` the same for an error.
- An action that is off has a [`disabledReason`](./action-availability), as one the server has turned off.

The words are [texts of the UI](/guide/i18n), whose codes begin with `UI_OFFLINE_`.

## Forms {#forms}

`<AsForm>` keeps what was typed, whatever happens to a save. Your app sends the save, so it also says that there was [no answer](/forms/saving-edits#no-answer). Nothing is sent later by itself: the user presses "Save" again.

## Next steps

- [Refresh and Failures](./refresh): errors that are answers
- [Actions](./actions)
- [Export](./export#throttled): a server that is asked too often
