# The workflow on the page

`<AsWfForm>` starts a workflow, shows each step as a form, sends the answers and shows the end. It starts in the browser only: a server render sends nothing. Examples: [SKILL.md](../SKILL.md#smallest-workflow). Names in React: [react.md](react.md).

## Options

Of `<AsWfForm>` and `useWfForm()`. Vue templates write them with dashes.

| Option                                                                                                 | Default                 | Meaning                                                                                                    |
| ------------------------------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `path`, `name`                                                                                         | required                | endpoint, name of the workflow                                                                             |
| `types`                                                                                                | required (`<AsWfForm>`) | component map, as for `<AsForm>`                                                                           |
| `components`, `clientFactory`, `firstValidation`, `hideRootTitle`, `hideSubmit`, `defaultOpenSections` |                         | the same as on `<AsForm>` (`<AsWfForm>` only)                                                              |
| `navigate`                                                                                             |                         | your router, for redirects to a path: [finish-screens.md](finish-screens.md#redirects) (`<AsWfForm>` only) |
| `input`                                                                                                |                         | data for the first step of a **new** run                                                                   |
| `autoStart`                                                                                            | `true`                  | `false`: nothing is sent until `start()`                                                                   |
| `initialToken`                                                                                         |                         | token of a link                                                                                            |
| `persistToken`, `persistTokenKey`, `onLinkUsed`                                                        |                         | [outlets.md](outlets.md#survive-a-reload-persisttoken-session)                                             |
| `tokenTransport`                                                                                       | `"body"`                | `"cookie"`, `"query"`                                                                                      |
| `tokenName`, `wfidName`                                                                                | `"wfs"`, `"wfid"`       | names in requests, as in the endpoint                                                                      |
| `fetchOptions`                                                                                         |                         | headers, `credentials`; read at each request                                                               |
| `fetch`                                                                                                |                         | your own function, to add a token or react to `401`. Pass `init` on: `fetch(url, { ...init, headers })`    |

## Events

| Vue                    | React                         | When                                                                                                                |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `@finished`            | `onFinished`                  | `(response)`: the run is over for this page: a finish (`response.data`), or it goes on elsewhere (`{ sent: true }`) |
| `@error`               | `onError`                     | `({ message, status?, code?, body? })`: decide by `code`, never by the text                                         |
| `@form`                | `onForm`                      | `(def, context)`: a step is shown, **and each time it comes back with errors**. To count steps compare `def`        |
| `@submit`              | `onSubmit`                    | `(data)`, before it is sent. Not for actions                                                                        |
| `@loading`             | `onLoading`                   | `(loading)`                                                                                                         |
| `@token`, `@link-used` | `onToken`, `onLinkUsed`       | [outlets.md](outlets.md#keep-the-token-yourself)                                                                    |
| `@action`, `@dismiss`  | `onFinishAction`, `onDismiss` | buttons of the finish screen, not actions of a form                                                                 |

## Screens (Vue slots)

| Slot                                                                           | Gets                                                                              |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `wf.loading`                                                                   | nothing: the wait for the first step                                              |
| `wf.error`                                                                     | `{ error, retry, expired, restart }`: above the step, or alone when there is none |
| `wf.finished`                                                                  | `{ response, payload }`: replaces the finish screen **and its redirects**         |
| `wf.finish.*`                                                                  | parts of it: [finish-screens.md](finish-screens.md#change-the-screen)             |
| `form.header`, `.before`, `.after`, `.error`, `.submit`, `.footer`, `.loading` | the slots of `<AsForm>`, with `formContext`                                       |
| default                                                                        | `{ form, state, actions }`: everything is yours then                              |

`retry()` starts over when the run has expired, so one button does: `{{ expired ? "Start over" : "Try again" }}`.

## Start data

`input` goes out with the start of a new run only. The first step takes it **as if the user had submitted it**, so that step must be one without a form that only puts the value into the context: [context.md](context.md#fill-a-form-from-the-address-of-the-page).

- With a token (link, saved run) it is left out.
- **`start()` called by your code does not take the option `input`**: pass it, `start({ coupon })`. `restart()` does take it.
- Answer the first form from code: `await wf.start(); if (wf.formDef.value) await wf.submit({ method: "invoice" });` (React: `wf.getState().formDef`).

## Retry and expired runs

| What happened                                                                          | What the page does                                                             |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A request failed                                                                       | the form stays with what was typed, the error above it; the user submits again |
| A later step failed (`resendInput: false`)                                             | the form goes away; Retry runs the failed step again, without the data         |
| `410 WF_EXPIRED`: expired, used, finished, a damaged link, a new secret                | `expired` is `true`, form and token are gone, "Start over" calls `restart()`   |
| `410 WF_INVALID_TOKEN`: the first part of the token names no strategy of this endpoint | the same                                                                       |
| `400 WF_MISSING` after a submit (cookie: another tab has finished the run)             | the same                                                                       |
| `403`, `404`, `409`, …                                                                 | form and token stay                                                            |

- **No answer:** the text is "The server did not answer. Check your connection, then try again." (`UI_OFFLINE_NOT_SENT`), never "Failed to fetch"; on the first screen with a "Retry" button that starts the workflow. The same for a 502, 503 or 504 of a proxy, without a `message` or `error` in the answer and without `Retry-After`. An error that the app's own `fetch` throws keeps its text, unless it says that no answer came: the `TypeError` of `fetch` itself (pass it on as it is, never in an error with a text of your own), an `AbortError` or `TimeoutError`, or any error with `name === "TransportError"` and no `status`: `throw Object.assign(new Error("Not sent"), { name: "TransportError" })`, or `TransportError` of `@atscript/db-client`. Then the user reads `UI_OFFLINE_NOT_SENT`, not the text of the error.
- **A time limit in your own `fetch`:** `signal: AbortSignal.any([init.signal, AbortSignal.timeout(20_000)])`. When it is over, the form shows "The server did not answer…" and `error` is told, as without a network. Keep `init.signal`: the form cancels with it.
- `restart()` sends the link again, unless the server has refused that link itself; else it starts a new run with `input`.
- **The first `410` can be a false alarm.** While a request is at work, the run is out of the store. If that request got no answer (aborted, reload, network, a bare 502 to 504 of a proxy), the next one may come too early. The form then shows a plain error and stays, and the user sends again; the second `410` ends the run. So decide by `expired`, never by the status. Across a reload this needs `persistToken`.
- Restart from code only when `expired` becomes `true` or in the error callback: that ends by itself after the link and one new run. After a timer, count the attempts.
- Behind a link that must not start a new run show a text without a button: [outlets.md](outlets.md#wait-for-a-link-in-an-email).

**One request at a time.** A new request ends the wait for the one before, but the server still finishes that one: "Save for later" pressed during a slow submit does not take the submit back.

## Buttons around the form

A dialog with its own Back button: hide the one of the form with `@ui.form.fn.hidden '() => true'` and run its action.

```vue
<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";
import { ref } from "vue";

const types = createDefaultTypes();
const checkout = ref<InstanceType<typeof AsWfForm>>();
</script>

<template>
  <AsWfForm ref="checkout" path="/api/wf" name="orders/checkout" :types="types" />
  <button v-if="checkout?.supportsAction('back')" type="button" @click="checkout.action('back')">
    Back
  </button>
</template>
```

- Always ask `supportsAction(id)` first: by the **id** of the action, not the name of the field. The data goes along when the action is declared with data.
- The ref also has `expired` and `restart`. In the default slot it is `actions.action` and `actions.supportsAction`. React: [react.md](react.md).
- Closing the dialog does not end the run: give the form an action `cancel` whose step ends it.

## Own markup

`useWfForm(options)` has everything but the look. Vue: refs `formDef`, `formData`, `formContext`, `errors`, `formKey`, `loading`, `finished`, `finishedPayload`, `response`, `error`, `expired`, `token`; functions `start`, `restart`, `submit`, `retry`, `action`, `actionWithData`, `dispatchAction`, `supportsAction`. They never reject: a failure is in `error`.

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, useAsBusyFocus } from "@atscript/vue-form";
import { AsWfFinish, useWfForm, type WfFormError } from "@atscript/vue-wf";
import { ref } from "vue";

const types = createDefaultTypes();
const wf = useWfForm({ path: "/api/wf", name: "orders/checkout", persistToken: "session" });
const { formDef, formData, formContext, formKey, errors, loading, finished, expired } = wf;
const { error, finishedPayload, response } = wf;

const step = ref<HTMLElement>();
// a locked form loses the focus: this brings it back
useAsBusyFocus(
  () => step.value,
  () => loading.value,
);
</script>

<template>
  <div v-if="formDef && formData" ref="step">
    <p v-if="error" role="alert">{{ (error as WfFormError).message }}</p>
    <AsForm
      :key="formKey"
      :def="formDef"
      :form-data="formData"
      :form-context="formContext"
      :errors="errors"
      :loading="loading"
      :types="types"
      @submit="wf.submit"
      @action="wf.dispatchAction"
      @unsupported-action="wf.dispatchAction"
    />
  </div>
  <p v-else-if="loading">One moment…</p>
  <div v-else-if="error" role="alert">
    {{ (error as WfFormError).message }}
    <button type="button" @click="wf.retry()">{{ expired ? "Start over" : "Try again" }}</button>
  </div>
  <AsWfFinish v-else-if="finished" :payload="finishedPayload" :response="response" />
</template>
```

- `formKey` is the key of the form: a new step is a new form, the same step with errors keeps what was typed.
- Show the error in both places, above the step and alone.
- Both action events go to `dispatchAction`, not to `action`, which drops the data.
- `submit` takes the record, `formData.value`, not the container.
- Without `<AsWfFinish>` redirects are your part. Pass it `response` too: when the run goes on elsewhere, the payload is `null`, and the text comes from there.

## Language

Each request asks for the locale of the app with `Accept-Language`. After a switch the step on the page stays as it is, the next answer comes in the new language, and typed values are kept. More: [i18n.md](../../atscript-ui/references/i18n.md).
