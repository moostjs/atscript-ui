---
description: Show a workflow on a page with AsWfForm - its options, events, screens of your own, headers and your own fetch, language and server rendering.
---

# The Workflow on the Page

`<AsWfForm>` starts a workflow, shows each step as a [form](/forms/), sends the answers, and shows the end.

::: vue

```vue
<!-- src/pages/checkout.vue -->
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";
import { useRouter } from "vue-router";

const types = createDefaultTypes();
const router = useRouter();
</script>

<template>
  <AsWfForm
    path="/api/wf"
    name="orders/checkout"
    :types="types"
    persist-token="session"
    :navigate="(url) => void router.push(url)"
  />
</template>
```

:::

::: react

```tsx
// src/pages/checkout.tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate } from "react-router";

const types = createDefaultTypes();

export function Checkout() {
  const navigate = useNavigate();
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/checkout"
      types={types}
      persistToken="session"
      navigate={(url) => navigate(url)}
    />
  );
}
```

:::

The example uses [Vue Router](https://router.vuejs.org) or [React Router](https://reactrouter.com); any router will do.

`path` is the endpoint, `name` the [name of the workflow](/workflows/server-authoring#the-name-of-a-workflow), and `types`
the map of components, as for any form. The rest is optional:

| Option                        | For                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| `persistToken`                | [going on after a reload](/workflows/reloads)                                          |
| `initialToken`                | [opening a run from a link](/workflows/reloads#open-a-run-from-a-link)                 |
| `input`                       | [data for the start of a run](/workflows/start-and-expire#what-start-sends)            |
| `autoStart`                   | `false`: nothing is sent until your code calls `start()`                               |
| `navigate`                    | [redirects through your router](/workflows/finish-screens#routing)                     |
| `fetch`, `fetchOptions`       | [headers and answers](#custom-fetch)                                                   |
| `components`, `clientFactory` | what a form takes: [components](/forms/customization), [references](/forms/references) |

All of them are in the reference: [Vue](/api/vue-wf), [React](/api/react-wf).

One component runs one workflow. A change of `name` or `input` does not start another run. Give the component another
`key` for that.

## Hear what happens

::: vue

```vue
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  :types="types"
  @finished="(response) => close(response)"
  @error="(error) => error.code === 'CART_LOCKED' && showLock()"
/>
```

| Event       | When                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------- |
| `@finished` | The run is over for this page: a finish, or a [pause for an email](/workflows/outlets-resume) |
| `@error`    | A request failed or was refused                                                               |
| `@form`     | A step is shown, and each time the same step comes back, with errors for example              |
| `@submit`   | A step is submitted, just before it is sent. Not for an action                                |
| `@loading`  | A request begins or ends                                                                      |

:::

::: react

```tsx fragment
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  types={types}
  onFinished={(response) => close(response)}
  onError={({ code }) => code === "CART_LOCKED" && showLock()}
/>
```

| Callback     | When                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------- |
| `onFinished` | The run is over for this page: a finish, or a [pause for an email](/workflows/outlets-resume) |
| `onError`    | A request failed or was refused                                                               |
| `onForm`     | A step is shown, and each time the same step comes back, with errors for example              |
| `onSubmit`   | A step is submitted, just before it is sent. Not for an action                                |
| `onLoading`  | A request begins or ends                                                                      |

:::

- The finish has the data of [`finishWf({ data })`](/workflows/finish-screens#data-for-the-page) in `response.data`.
- To count steps, compare the first argument of the form event (`def`): a step that comes back with errors has the same one.
- An error has a `message` and, if the server refused, `status`, `code` and the parsed `body`. Decide by the `code` that
  your step gives, not by the text.

## Screens of your own

The workflow has three screens besides its forms: the wait for the first step, a failed request, and the end.

::: vue

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types">
  <template #wf.loading>
    <p>One moment…</p>
  </template>
  <template #wf.error="{ error, retry, expired }">
    <div role="alert">
      <p>{{ (error as { message: string }).message }}</p>
      <button type="button" @click="retry()">{{ expired ? "Start over" : "Try again" }}</button>
    </div>
  </template>
</AsWfForm>
```

`#wf.finished` replaces the [finish screen](/workflows/finish-screens).

:::

::: react

```tsx fragment
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  types={types}
  renderWfLoading={() => <p>One moment…</p>}
  renderWfError={({ error, retry, expired }) => (
    <div role="alert">
      <p>{error.message}</p>
      <button type="button" onClick={() => retry()}>
        {expired ? "Start over" : "Try again"}
      </button>
    </div>
  )}
/>
```

`renderWfFinished` replaces the [finish screen](/workflows/finish-screens).

:::

The error screen shows above the form when a step is on the page, and alone when there is none. `retry()` sends the last
request again, or starts over when the run has expired.

What stands around the fields of a step (header, footer, submit button, the banner for errors) is that of any form: see
[Around the fields](/forms/customization#around-the-fields). So is its [style](/styling/shortcuts).

For more than that, build [your own workflow UI](/workflows/own-ui).

## Headers and your own `fetch` {#custom-fetch}

`fetchOptions` adds headers or `credentials`. It is read at each request, so a renewed access token goes out with the next
one. `fetch` replaces the function, for example to react to every `401`:

::: vue

```ts
import { sessionEnded } from "./session";

export const appFetch: typeof fetch = async (url, init) => {
  const response = await fetch(url, init);
  if (response.status === 401) sessionEnded();
  return response;
};
```

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types" :fetch="appFetch" />
```

:::

::: react

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { sessionEnded } from "./session";

const types = createDefaultTypes();

const appFetch: typeof fetch = async (url, init) => {
  const response = await fetch(url, init);
  if (response.status === 401) sessionEnded();
  return response;
};

export function Checkout() {
  return <AsWfForm path="/api/wf" name="orders/checkout" types={types} fetch={appFetch} />;
}
```

:::

Use the function that the rest of your app uses, and errors are handled in one place.

A time limit of your own goes beside the signal of the form, which ends a request that is no longer wanted. When the
time is over, the form says that the server did not answer, and the user can send it again:

```ts
const appFetch: typeof fetch = (url, init) => {
  const limit = AbortSignal.timeout(20_000);
  return fetch(url, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit,
  });
};
```

### Without an answer {#no-answer}

When the server cannot be reached, the user reads "The server did not answer. Check your connection, then try again."
(`UI_OFFLINE_NOT_SENT`), and not the words of the browser such as "Failed to fetch":

- **At the first request** it stands in place of the form, with a "Retry" button that starts the workflow.
- **At a later one** it stands above the form. What was typed stays, and the user submits again.
- **A proxy that answers 502, 503 or 504** because nobody is behind it counts as no answer. When the answer has a
  `message` of its own, that is shown.
- **An error that your own `fetch` throws** keeps its text, such as "No access token", unless it says that no answer
  came.

What says that no answer came, in a `fetch` of your own:

- the `TypeError` that `fetch` itself throws. Pass it on as it is: in an error with a text of your own it does not count
- an `AbortError` or a `TimeoutError`, when your function gives up
- any error with the `name` `"TransportError"` and without a `status`, such as the
  [`TransportError`](https://db.atscript.dev/http/client#errors) of `@atscript/db-client`

```ts
const appFetch: typeof fetch = async (url, init) => {
  if (navigator.onLine) return fetch(url, init);
  throw Object.assign(new Error("Not sent"), { name: "TransportError" });
};
```

The user reads the text of `UI_OFFLINE_NOT_SENT`, not that of the error. For words of your own,
[translate that code](/guide/i18n).

## Buttons around the form {#host-fired-actions}

A dialog that has its own "Cancel" or "Back" button can run an action of the step from there, with `supportsAction()`
and the action by its id. The examples are in
[Actions: From a button around the form](/workflows/actions#from-a-host-around-aswfform).

## Language {#language}

Each request asks for [the locale of the app](/guide/i18n) with `Accept-Language`. The server can then send forms, errors
and finish texts [in that language](/guide/i18n-server).

- If the user changes the language, the step on the page stays as it is. The next answer comes in the new one, and the
  typed values are kept.
- An `Accept-Language` in `fetchOptions.headers` wins. The texts that the server sends then are not added to those of the
  app.
- Without a locale, no header is added.

## Server rendering {#ssr}

A workflow starts in the browser only. The server sends no request, and the first step comes after hydration.

::: react

In Next.js, use `<AsWfForm>` in a file with `"use client"`.

:::

## Next steps

- [Starts, Retries and Expired Runs](/workflows/start-and-expire): what the page does when something fails.
- [Finish Screens](/workflows/finish-screens): messages, redirects and choices at the end.
