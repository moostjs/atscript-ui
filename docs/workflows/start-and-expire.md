---
description: What a workflow sends when it starts, what Retry and Start over do, what a 410 means, and why only one request runs at a time.
---

# Starts, Retries and Expired Runs

`<AsWfForm>` starts the workflow, sends a request again after a failure, and starts over when the run is gone. Read this
page when you give a workflow start data, call these functions from code, or build an error screen.

::: picture

```sequence
Page | Server
Page -> Server: 1. an answer
~ nothing comes back
Page: shows the error and keeps the form
Page -> Server: the same answer again
Page -> Server: 2. an answer
Server -> Page: 410, this run is gone
Page: shows the message and "Start over"
Page -> Server: starts a new run
```

1. **A request fails.** The user can send the form again: see [Retry](#retry).
2. **The run is gone**, for example because its time is over. Nothing can go on with it: see [Expired runs](#expired-runs).

:::

## What `start()` sends {#what-start-sends}

By default the form calls `start()` when it appears. The request has the name of the workflow, and:

- **the token of a link** (`initialToken`), until the server has answered it, or
- **the token of the run**, if one goes on, or
- **no token**. Then the server starts a new run.

### Start data

`input` is for a new run only. The first step gets it:

::: vue

```vue
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  :types="types"
  :input="{ coupon: route.query.coupon }"
/>
```

:::

::: react

```tsx fragment
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  types={types}
  input={{ coupon: query.get("coupon") }}
/>
```

:::

::: warning `input` answers the first step
The first step takes it as if the user had submitted it. If that step has a form, a link such as
`/checkout?agreed=true` could answer the form before the user has seen it. So let the first step be one
[without a form that only puts the value into the context](/workflows/context#prefill-an-editable-field-from-context),
and check it there like any other input.
:::

A start with a token never carries `input`: the server would take it as the answer to the step that waits. With
[cookie transport](/workflows/reloads#option-c-tokentransport-cookie) the form cannot see whether there is a run, so it
always sends `input`, and the server ignores it when it goes on with a run.

### Start from code

With `autoStart: false`, nothing is sent until you call `start()`. **It does not take the `input` option by itself**, so
pass the data:

::: vue

```vue
<script setup lang="ts">
import { useWfForm } from "@atscript/vue-wf";

const wf = useWfForm({ path: "/api/wf", name: "orders/checkout", autoStart: false });
</script>

<template>
  <button v-if="!wf.formDef.value" type="button" @click="wf.start({ coupon: 'XMAS' })">
    Check out
  </button>
  <!-- … the step, see "Your Own Workflow UI" -->
</template>
```

:::

::: react

```tsx
import { AsWfForm, useWfForm, useWfFormState } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function CheckoutOnDemand() {
  const wf = useWfForm({ path: "/api/wf", name: "orders/checkout", autoStart: false });
  const { formDef, loading, finished, error } = useWfFormState(undefined, wf);
  if (!formDef && !loading && !finished && !error) {
    return (
      <button type="button" onClick={() => wf.start({ coupon: "XMAS" })}>
        Check out
      </button>
    );
  }
  return <AsWfForm wf={wf} types={types} />;
}
```

:::

To answer the first form from code, wait for it. The check leaves the submit out when the start was refused:

::: vue

```ts fragment
await wf.start();
if (wf.formDef.value) await wf.submit({ method: "invoice" });
```

:::

::: react

```ts fragment
await wf.start();
if (wf.getState().formDef) await wf.submit({ method: "invoice" });
```

:::

## Retry

A failed request leaves the form on the page, with what the user typed, and the error above it. The user submits again.
Without a form, the error screen has a Retry button. It calls `retry()`, which sends the last request again.

It can also be that the server has taken the answer, and a later step failed. Then the form goes away, so that the same
answer cannot reach the next step. Retry runs the failed step again, without the data. The server says so with `resendInput: false`, see
[Errors and retries](https://moost.org/wf/errors#in-a-run-started-by-a-form).

## Expired runs {#expired-runs}

The server answers `410` when a run cannot go on: the token [has expired](https://wooks.moost.org/wf/tokens#expiry), was used, or a step refuses with that status.
The form then goes away, and the error screen shows the message with a **Start over** button. The button calls
`restart()`:

- With a link that the server has not refused itself, it sends the link again.
- Otherwise it starts a new run, with `input`. `restart({ … })` sends other data.

`retry()` and `start()` do the same once a run has expired, so an error screen with one button is enough.

Behind a link that must not start a new run, such as an approval, show a text without a button. The example is in
[Pause for an Email](/workflows/outlets-resume#the-page-of-the-link).

### The first `410` can be a false alarm

While the server works on a request, the run is not in its store. If that request got no answer (the network failed, or
the page was reloaded, or a proxy gave up with a 502, 503 or 504), the next one can come too early and get a `410`, although the run is back a moment later. The
form knows this case: it shows a plain error and keeps the step, and the user sends again. A second `410` ends the run.

So decide by `expired`, not by the status. Across a reload this needs
[`persistToken`](/workflows/reloads#keep-the-run-across-a-reload). Without it, a link that is reloaded while it loads can
show as expired. Opening it again helps.

### Start over from code

Prefer the button. If your code calls `restart()`, do it when `expired` becomes true or in the error callback. It then
ends by itself: the link is tried once, then one new run. Code that restarts after a timer sends a request for each
`410`, so count the attempts.

### Other refusals

`403`, `404`, `409` and the rest do not end a run. The form stays, and the token stays valid if the server refused before
a step ran. The exception is `400` with the code `WF_MISSING` after a submit: with cookie transport, another tab has
finished the run.

With cookie transport, a step or `beforeResume` that answers `410` by itself has to delete the cookie as well. Otherwise
the new start finds the same run and is refused again.

## One request at a time {#aborting}

A new request ends the wait for the one before. **The server still finishes that one.** If the user presses "Save for
later" during a slow submit, the submit counts, and the action may get a `410`. That is the false alarm from above.

- A second `restart()` while one is on its way sends nothing. It ends with the first one.
- With cookie transport, a start waits for the open request, as it could start a second run otherwise.
- When the form leaves the page, its request ends too. If another form that goes on with the same run takes its place at
  once, for example after a change of `key`, both share one request, so a link is not used twice. A start without a token
  is sent again.

## Next steps

- [The Workflow on the Page](/workflows/client): the error screen and the callbacks.
- [Token rules](https://wooks.moost.org/wf/tokens#use-a-token-again): what a second use of a token does.
