---
description: Keep a workflow run across a reload, open one from a link, and take the token out of the address - with sessionStorage or a cookie.
---

# Links and Reloads

The page needs the token of the run for every request. This page shows how it gets the token from a link, how it keeps
the token across a reload, and how to take it out of the address.

By default the page holds the token in memory only. A reload starts a new run, or goes back to the link.

## Keep the run across a reload

`persistToken: "session"` keeps the token in the `sessionStorage` of the tab:

::: vue

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types" persist-token="session" />
```

:::

::: react

```tsx fragment
<AsWfForm path="/api/wf" name="orders/checkout" types={types} persistToken="session" />
```

:::

A reload shows the step where the run waits. What the user has typed since the last answer is gone. The entry goes away
when the run ends or has expired. If the storage is full or switched off, the run works, and only the reload starts over.

::: warning Shared computers
A reopened tab or a restored browser session brings the entry back, for the next person too. A script that somebody
smuggles into your page can read it. Keep `defaultTtl` short, and check the owner of the run on the server in
[`beforeResume`](/workflows/server-authoring#the-endpoint).
:::

A duplicated tab has a copy of the entry. Both tabs then work on one run, and one of them gets a `410` in the end.

## Open a run from a link

The page finds the token and gives it to the form as `initialToken`. A complete example is in
[Pause for an Email](/workflows/outlets-resume#the-page-of-the-link). If the token stands in the query under the name of
the token (`?wfs=…`), `tokenTransport: "query"` reads it by itself.

A request with a token goes on with its run, so nothing else of the page is sent with it, not even
[`input`](/workflows/start-and-expire#what-start-sends).

## Take the link out of the address {#the-address-of-the-page}

A token in the address stays in the history, and people copy addresses. Keep it in the tab instead, and remove the link
when the form says that it is used, here with [Vue Router](https://router.vuejs.org) or [React Router](https://reactrouter.com):

::: vue

```vue
<!-- src/pages/approve.vue -->
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";
import { useRoute, useRouter } from "vue-router";

const types = createDefaultTypes();
const route = useRoute();
const router = useRouter();

function dropLink() {
  const { wfs, ...query } = route.query;
  void router.replace({ query });
}
</script>

<template>
  <AsWfForm
    path="/api/wf"
    name="orders/approve"
    :types="types"
    :initial-token="typeof route.query.wfs === 'string' ? route.query.wfs : undefined"
    persist-token="session"
    @link-used="dropLink"
  />
</template>
```

- **Use `replace`**, not `push`: the link must not stay in the history.
- **A token in the path** (`/approve/:token?`): make the parameter optional and drop it with
  `router.replace({ name: "approve" })`. The form knows the route, and finds its entry again without the token.
- **Without a listener**, an app without Vue Router gets `?wfs=` removed by itself. An app with Vue Router keeps the link,
  and the console says so in development.

:::

::: react

```tsx
// src/pages/approve.tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate, useSearchParams } from "react-router";

const types = createDefaultTypes();

export function Approve() {
  const [query] = useSearchParams();
  const navigate = useNavigate();
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/approve"
      types={types}
      initialToken={query.get("wfs") ?? undefined}
      persistToken="session"
      onLinkUsed={() => navigate("/approve", { replace: true })}
    />
  );
}
```

- **Use `replace`**: the link must not stay in the history. With Next.js it is `useRouter().replace("/approve")` of
  `next/navigation`.
- **A token in the path** (`/approve/:token?`) needs a `persistTokenKey` of your choice, such as `"approve"`. By default
  the entry has the name of the path, and that changes with the token. Use one route with an optional parameter, or the
  page is mounted again and asks the server once more.
- **Without `onLinkUsed`**, `?wfs=` is removed behind the back of your router, and its next navigation can bring the link
  back. The console says so in development.

:::

Without a link the page now goes on with its saved run.

::: warning With neither, it starts a new run
The manager who reloads the page after the decision, or opens `/approve` by hand, sees the first form, the one of the
customer. If only a link may open the page,
[let the server refuse a start](https://moost.org/wf/access#start-in-one-place-resume-in-another) at this address, and give
the page [an error screen without "Start over"](/workflows/outlets-resume#the-page-of-the-link).
:::

::: danger Do not write a token back into the address
The server [can change the token](https://wooks.moost.org/wf/tokens#when-the-token-changes) as the run goes on, for example after a person has set a password. The current one can do
more than the link could.
:::

## Keeping the current token across reloads {#keeping-the-current-token-across-reloads}

What `persistToken` does in detail:

- **One entry for each page and workflow**, with the key `wf:<page>:<name>`. The page is the path, so
  `/orders/42/approve` and `/orders/43/approve` have two runs. Give a `persistTokenKey` when one page shows the same
  workflow twice. In React also with hash routing, where every page has the same path. With Vue Router the entry follows
  the route.
- **The saved run wins over the same link.** Opening the email again in this tab goes on where the run is now. Another link
  starts from itself.
- **A dead saved run gives way to the link**, once and without an error in between.
- **`onLinkUsed` comes once for each link**: when the server has answered it and the token is saved. If saving fails, the
  link stays.
- **The option is read once**, when the form appears.

If each value of `input` needs a run of its own, such as each plan of a subscription, make the value a part of
`persistTokenKey`. Otherwise the saved run goes on, whatever `input` says.

## The token in a cookie {#option-c-tokentransport-cookie}

With a cookie, no script of the page can read the token, and it survives a reload. The server writes it
(`token: { write: "cookie" }` in the [endpoint](/workflows/server-authoring#the-endpoint)), and the form gets
`tokenTransport: "cookie"`.

::: warning One browser, one cookie
An answer goes to the run that the cookie holds **now**. With `approve/7` open in one tab and `approve/9` in the other,
sending the first form approves 9. Use it for a workflow that is open once at a time, such as a sign-in.
:::

- The server has to know that it runs behind HTTPS, and each endpoint needs a cookie name of its own. See
  [the token in a cookie](https://wooks.moost.org/wf/tokens#the-token-in-a-cookie).
- A link still has to leave the address, or the next reload sends it in place of the cookie. `persistToken: "session"`
  does that here and stores nothing. `onLinkUsed` comes when an answer has set the cookie.
- A second tab, or a reload, while a request is on its way can start a second run.

## Next steps

- [Keep the Token Yourself](/workflows/own-token-storage): another storage than the tab.
- [Starts, Retries and Expired Runs](/workflows/start-and-expire): what a `410` means.
