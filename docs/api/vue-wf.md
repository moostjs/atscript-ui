---
description: The components, the composable and the types of @atscript/vue-wf - props, events and slots of a workflow and its finish screen, the state of a run, errors.
outline: [2, 3]
framework: vue
counterpart: /api/react-wf
---

# @atscript/vue-wf

Shows a workflow of your server in a Vue 3 app: the form of each step, the requests between them, and the screen at the end. The guide is [Workflows](/workflows/). The server side is [`@atscript/moost-wf`](/api/moost-wf).

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/vue-form @atscript/vue-wf
```

```vue
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
</script>

<template>
  <AsWfForm path="/api/wf" name="orders/checkout" :types="types" />
</template>
```

Both components also have a file of their own, `@atscript/vue-wf/as-wf-form` and `/as-wf-finish`, with the component as the default export. With [`AsResolver()`](/api/ui-styles#asresolver) you use `<AsWfForm>` without an import.

A workflow starts in the browser. A server render sends no request.

## Components

### `<AsWfForm>` {#component-aswfform}

One run of a workflow, with our markup.

| Prop                                                      | Default       | Meaning                                                                                                                                                                          |
| --------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`                                                    | required      | The address of the endpoint: `"/api/wf"`                                                                                                                                         |
| `name`                                                    | required      | The [name of the workflow](/workflows/server-authoring#the-name-of-a-workflow): `"orders/checkout"`                                                                              |
| `types`                                                   | required      | The component for each field type, as for [`<AsForm>`](/api/vue-form#asform)                                                                                                     |
| `input`, `autoStart`, `tokenTransport`, `persistToken`, … | —             | How it runs: all other [`UseWfFormOptions`](#usewfformoptions)                                                                                                                   |
| `components`, `clientFactory`                             | —             | For the forms: see [`<AsForm>`](/api/vue-form#asform)                                                                                                                            |
| `firstValidation`                                         | `"on-change"` | The same                                                                                                                                                                         |
| `hideRootTitle`, `hideSubmit`, `defaultOpenSections`      | `false`       | The same                                                                                                                                                                         |
| `navigate`                                                | —             | `(url) => void`: your router, for a redirect to a path. The browser loads a full address, and a path that `navigate` fails for. See [Routing](/workflows/finish-screens#routing) |

For another workflow, give the component another `key`: a new `name` alone starts nothing.

| Event      | Arguments        | When                                                                                                                                               |
| ---------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `finished` | `(response)`     | The run is over for this page: a finish, or a pause that goes on elsewhere, such as in an email                                                    |
| `error`    | `(error)`        | A request failed or was refused: a [`WfFormError`](#wfformerror)                                                                                   |
| `form`     | `(def, context)` | A step is shown, and each time it comes back, with errors for example                                                                              |
| `submit`   | `(data)`         | A step is submitted, just before it is sent. Not for an action                                                                                     |
| `loading`  | `(isLoading)`    | A request begins or ends                                                                                                                           |
| `token`    | `(token)`        | The next request sends another token, `undefined`: none is left. Never with cookie transport. For [your own storage](/workflows/own-token-storage) |
| `dismiss`  | —                | The user closed the finish screen                                                                                                                  |
| `action`   | `(action)`       | The finish screen runs a [`WfActionRequest`](#wffinished): a redirect, a reload or a dismissal. Not an action of a form                            |

`@link-used` works too. It is the option [`onLinkUsed`](#usewfformoptions).

| Slot                                                                                                   | Gets                                     | In place of                                                                                             |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `wf.loading`                                                                                           | —                                        | The spinner before the first step                                                                       |
| `wf.error`                                                                                             | `{ error, retry, expired, restart }`     | The message of a failed request: above the step, or alone with a button when there is no step           |
| `wf.finished`                                                                                          | `{ response, payload }`                  | The finish screen **and its actions**. `payload` is a [`WfFinished`](#wffinished), `null` after a pause |
| `wf.finish.message`, `wf.finish.countdown`, `wf.finish.skip`, `wf.finish.primary`, `wf.finish.option`  | as in [`<AsWfFinish>`](#aswffinish)      | One part of the finish screen                                                                           |
| `form.header`, `form.before`, `form.after`, `form.error`, `form.submit`, `form.footer`, `form.loading` | as in [`<AsForm>`](/api/vue-form#asform) | The parts [around the fields](/forms/customization#around-the-fields)                                   |
| default                                                                                                | `{ form, state, actions }`, see below    | Everything. You then draw the form yourself                                                             |

What the default slot gets:

| Object    | Holds                                                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form`    | `def`, `formData`, `formContext`, `errors`, and `key` for the `:key` of your `<AsForm>`                                                                                                                                                  |
| `state`   | `loading`, `error`, `expired`, `finished`, `response`                                                                                                                                                                                    |
| `actions` | `start`, `restart`, `submit`, `retry`, `supportsAction`, as in [`UseWfFormReturn`](#usewfformreturn), and `action(name, data?)`, which is its `dispatchAction`. `submit` takes the data itself: `form.formData.value`, not the container |

Guide: [The Workflow on the Page](/workflows/client).

#### On a template ref {#exposed-instance-methods}

`ref<InstanceType<typeof AsWfForm>>()` has four members, for [buttons around the form](/workflows/actions#from-a-host-around-aswfform):

```typescript fragment
/** Runs an action of the step as it is declared: with the data of the form, or without. */
action(name: string, data?: unknown): void;
/** Whether the step on the page declares the action. */
supportsAction(name: string): boolean;
/** The run is dead, and the page offers to start over. */
expired: boolean;
/** Starts over. */
restart(input?: Record<string, unknown>): Promise<void>;
```

## Parts you can replace

### `<AsWfFinish>` {#aswffinish}

The screen at the end of a run: a message, and a redirect, a countdown to one, or buttons. `<AsWfForm>` shows it by itself. Take it for markup of your own, or to put it elsewhere from the slot `wf.finished`.

| Prop       | Default  | Meaning                                                                                                                                                                                       |
| ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payload`  | required | `finishedPayload` of [`useWfForm()`](#composable-usewfform), or `payload` of the slot. `null` after a pause                                                                                   |
| `response` | —        | `response` of the same. After a pause the screen shows its `message`, or [a text that the run goes on elsewhere](/workflows/finish-screens#goes-on-elsewhere). Without it, nothing shows then |
| `navigate` | —        | As in `<AsWfForm>`                                                                                                                                                                            |

| Event     | Arguments  | When                                                        |
| --------- | ---------- | ----------------------------------------------------------- |
| `action`  | `(action)` | Just before a redirect, a reload or a dismissal runs        |
| `dismiss` | —          | A `dismiss` runs. The screen stays: closing it is your part |

| Slot        | Gets                                               | In place of                                                                 |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| `message`   | `{ message }`                                      | The message                                                                 |
| `countdown` | `{ secondsRemaining, totalSeconds, skip, cancel }` | The text that counts down. `cancel()` ends the countdown without the action |
| `skip`      | `{ button, trigger }`                              | The button of the countdown. `button` is `{ label, behavior }`              |
| `primary`   | `{ button, trigger }`                              | The filled button                                                           |
| `option`    | `{ button, index, trigger }`                       | Each other button                                                           |

`trigger()` does what the built-in button does. Guide: [Finish Screens](/workflows/finish-screens#customizing-the-screen).

## The workflow

### `useWfForm()` {#composable-usewfform}

```typescript
function useWfForm(options: UseWfFormOptions): UseWfFormReturn;
```

A run without any markup. It starts when the component is mounted, and its open request ends with the component. Guide: [Your Own Workflow UI](/workflows/own-ui).

#### `UseWfFormOptions` {#usewfformoptions}

| Option            | Default            | Meaning                                                                                                                                                                                                                                                       |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`            | required           | The address of the endpoint                                                                                                                                                                                                                                   |
| `name`            | required           | The workflow to start                                                                                                                                                                                                                                         |
| `input`           | —                  | Data for the first step of a **new** run. It counts as the answer of the user: [read this first](/workflows/start-and-expire#start-data). A request with a token goes out without it                                                                          |
| `autoStart`       | `true`             | `false`: nothing is sent until you call `start()`                                                                                                                                                                                                             |
| `initialToken`    | —                  | The token of a run to go on with, such as one of a link. It wins over the one that `"query"` finds                                                                                                                                                            |
| `tokenTransport`  | `"body"`           | How the [token](https://wooks.moost.org/wf/tokens) travels. `"body"`: in the requests. `"cookie"`: in a [cookie](/workflows/reloads#option-c-tokentransport-cookie). `"query"`: as `"body"`, and the first one is read from the address                       |
| `tokenName`       | `"wfs"`            | The name of the token in requests and in the address. As in the endpoint                                                                                                                                                                                      |
| `wfidName`        | `"wfid"`           | The same for the name of the workflow                                                                                                                                                                                                                         |
| `persistToken`    | —                  | `"session"`: [keeps the run across a reload](/workflows/reloads#keep-the-run-across-a-reload), in the `sessionStorage` of the tab. With a cookie nothing is stored, only the link is dropped                                                                  |
| `persistTokenKey` | `wf:<page>:<name>` | The key of that entry. `<page>` is the path of the route, without a parameter that holds the link. Without a router, or outside of a component, it is `location.pathname`: set a key when the token stands in the path                                        |
| `onLinkUsed`      | —                  | Called once for each link, when it is no longer needed: [take it out of the address](/workflows/reloads#the-address-of-the-page). For a page that [Vue Router](https://router.vuejs.org) has no route for, use `history.replaceState(history.state, "", url)` |
| `fetchOptions`    | —                  | Headers and other options of `fetch`, read at each request. The language of the app goes out as `Accept-Language`, unless these headers have one                                                                                                              |
| `fetch`           | `globalThis.fetch` | Your own function. [When it says that no answer came](/workflows/client#no-answer)                                                                                                                                                                            |

`tokenTransport`, `tokenName`, `wfidName`, `persistToken` and `persistTokenKey` are read once.

### `UseWfFormReturn` {#usewfformreturn}

```typescript
interface UseWfFormReturn {
  /** The form of the step; `null` before the first answer and after the run. */
  formDef: ShallowRef<FormDef | null>;
  /** The data of the step in its container, `{ value }`. The form edits it in place. */
  formData: ShallowRef<Record<string, unknown> | null>;
  /** What the server passes on to the step. */
  formContext: ShallowRef<Record<string, unknown>>;
  /** The errors of the server, by path. `__form` is the form itself. */
  errors: ShallowRef<Record<string, string>>;
  /** Another number for each new step, the same when a step comes back: the `:key` of its form. */
  formKey: Ref<number>;
  loading: Ref<boolean>;
  /** The run is over for this page. */
  finished: Ref<boolean>;
  /** The answer that ended it. */
  response: ShallowRef<unknown>;
  /** The finish that the server declares; `null` while running and after a pause. */
  finishedPayload: ShallowRef<WfFinished | null>;
  /** A `WfFormError`, or `null`. */
  error: ShallowRef<unknown>;
  /** The run is dead. Nothing goes out until `restart()`. */
  expired: Ref<boolean>;
  /** The token that the next request sends. Always `undefined` with cookie transport. */
  token: Readonly<Ref<string | undefined>>;

  start: (input?: Record<string, unknown>) => Promise<void>;
  restart: (input?: Record<string, unknown>) => Promise<void>;
  retry: () => Promise<void>;
  submit: (data: unknown) => Promise<void>;
  action: (name: string) => Promise<void>;
  actionWithData: (name: string, data: unknown) => Promise<void>;
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  supportsAction: (name: string) => boolean;
}
```

| Function                   | What it does                                                                                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start`                    | Starts the workflow, or goes on with its run: [what `start()` sends](/workflows/start-and-expire#what-start-sends). It does not take the option `input`                                       |
| `restart`                  | Starts over, with the link or with a new run: [expired runs](/workflows/start-and-expire#expired-runs). It takes the option `input` when you pass none                                        |
| `retry`                    | Sends the last request again. The same as `restart` when the run is dead                                                                                                                      |
| `submit`                   | Sends the answer of the step: the data itself, as `<AsForm>` emits it                                                                                                                         |
| `dispatchAction`           | Runs an action of the step the way it is declared. Without `data`, an action with data takes the data of the form, normalized. For `@action` **and** `@unsupported-action` of your `<AsForm>` |
| `action`, `actionWithData` | The two kinds by themselves                                                                                                                                                                   |
| `supportsAction`           | Whether the step on the page declares the action, by its id                                                                                                                                   |

They never reject: a failure is in `error`. `WfFinished` is [below](#wffinished).

There is no composable for the finish screen or for the focus: take `<AsWfFinish>`, and [`useAsBusyFocus()`](/api/vue-form-controls#useasbusyfocus-root-busy) of `@atscript/vue-form` around the step.

## Types

### `WfFormError` {#wfformerror}

```typescript
interface WfFormError {
  /** A text to show. */
  message: string;
  /** Absent for a network error. */
  status?: number;
  /** The `code` of the answer, to tell errors apart. */
  code?: string;
  /** The JSON of the answer. */
  body?: unknown;
}
```

`message` is the first of these: the `message` of the answer, its `error`, or a text for the status, such as `UI_WF_STATUS_401` ("You need to sign in to continue."). Decide by `code` or `status`, never by the text: it changes with the language. The codes are in [Messages & Error Codes](/api/errors#workflows).

Without an answer it is `UI_OFFLINE_NOT_SENT` ("The server did not answer. Check your connection, then try again."), also when a proxy answers 502, 503 or 504 without a text and without `Retry-After`. An error that your own `fetch` throws keeps its text, unless it [says that no answer came](/workflows/client#no-answer).

### `WfFinished` {#wffinished}

```typescript
interface WfFinished<TData = unknown> {
  finished: true;
  data?: TData;
  message?: WfMessage;
  next?: WfNext;
  aborted?: boolean;
  reason?: string;
}

interface WfMessage {
  level: "info" | "success" | "warn" | "error";
  text: string;
}

type WfNext =
  | { trigger: "immediate"; action: WfActionRequest }
  | {
      trigger: "auto";
      timeoutMs: number;
      action: WfActionRequest;
      /** `behavior` is `"now"` unless given. */
      skipButton?: { label: string; behavior?: "now" | "cancel" };
    }
  | { trigger: "manual"; primary?: WfButton; options?: WfButton[] };

interface WfButton {
  label: string;
  action: WfActionRequest;
}

type WfActionRequest =
  | { type: "redirect"; target: string; reason?: string }
  | { type: "reload" }
  | { type: "dismiss" };
```

What [`finishWf()` and `abortWf()`](/api/moost-wf#finishwf) send. `aborted` and `reason` come from `abortWf()`. Guide: [Finish Screens](/workflows/finish-screens).
