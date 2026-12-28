---
description: The components, hooks and types of @atscript/react-wf - props, callbacks and render props of a workflow and its finish screen, the handle and the state of a run, errors.
outline: [2, 3]
framework: react
counterpart: /api/vue-wf
---

# @atscript/react-wf

Shows a workflow of your server in a React 19 app: the form of each step, the requests between them, and the screen at the end. The guide is [Workflows](/workflows/). The server side is [`@atscript/moost-wf`](/api/moost-wf).

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/react-form @atscript/react-wf
```

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Checkout() {
  return <AsWfForm path="/api/wf" name="orders/checkout" types={types} />;
}
```

The components also have files of their own: `@atscript/react-wf/as-wf-form`, `/as-wf-root` and `/as-wf-finish`.

A workflow starts in the browser. A server render sends no request. A file that uses the components has `"use client"` in an app with React Server Components.

## Components

### `<AsWfForm>` {#aswfform}

One run of a workflow, with our markup. Give it the options of [`useWfForm()`](#usewfform-options), or a `wf` that you have made with it.

| Prop                                                                                                          | Default       | Meaning                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types`                                                                                                       | required      | The component for each field type, as for [`<AsForm>`](/api/react-form#asform)                                                                                                   |
| `path`, `name`, `onFinished`, …                                                                               | —             | The workflow itself: all [`UseWfFormOptions`](#usewfformoptions). Not together with `wf`                                                                                         |
| `wf`                                                                                                          | —             | A handle from `useWfForm()`, to act on the workflow from around it                                                                                                               |
| `components`, `clientFactory`                                                                                 | —             | For the forms: see [`<AsForm>`](/api/react-form#asform)                                                                                                                          |
| `firstValidation`                                                                                             | `"on-change"` | The same                                                                                                                                                                         |
| `hideRootTitle`, `hideSubmit`, `defaultOpenSections`                                                          | `false`       | The same                                                                                                                                                                         |
| `renderHeader`, `renderBefore`, `renderAfter`, `renderError`, `renderSubmit`, `renderFooter`, `renderLoading` | —             | The parts [around the fields](/forms/customization#around-the-fields), as for `<AsForm>`                                                                                         |
| `onSubmit`                                                                                                    | —             | `(data) => void`: a step is submitted, just before it is sent. Not for an action                                                                                                 |
| `navigate`                                                                                                    | —             | `(url) => void`: your router, for a redirect to a path. The browser loads a full address, and a path that `navigate` fails for. See [Routing](/workflows/finish-screens#routing) |
| `onFinishAction`                                                                                              | —             | `(action) => void`: the finish screen runs a [`WfActionRequest`](#wffinished): a redirect, a reload or a dismissal                                                               |
| `onDismiss`                                                                                                   | —             | The user closed the finish screen                                                                                                                                                |
| `renderWfLoading`                                                                                             | a spinner     | Before the first step                                                                                                                                                            |
| `renderWfError`                                                                                               | the message   | A failed request: above the step, or alone with a button when there is no step. Gets an `AsWfErrorState`                                                                         |
| `renderWfFinished`                                                                                            | the screen    | In place of the finish screen **and its actions**. Gets `{ response, payload }`. An [`<AsWfFinish>`](#aswffinish) in it needs its own `navigate` and callbacks                   |

```typescript
interface AsWfErrorState {
  error: WfFormError;
  /** The run is dead: `retry()` starts over. */
  expired: boolean;
  retry: AsWfFormHandle["retry"];
  restart: AsWfFormHandle["restart"];
}
```

For another workflow, give the component another `key`: a new `name` alone starts nothing. The type of the props is `AsWfFormProps`. For a component of yours that hands the options on, take `AsWfFormOptionsProps`, which is without `wf`.

Guide: [The Workflow on the Page](/workflows/client).

### `<AsWfRoot>` {#aswfroot}

The same without any markup: it runs the workflow, and your components inside draw it. They read it with [`useWfFormState()`](#usewfformstate-select-wf) and act on it with [`useWfFormContext()`](#usewfformcontext).

| Prop                            | Default | Meaning                                                                                                                     |
| ------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `path`, `name`, `onFinished`, … | —       | All [`UseWfFormOptions`](#usewfformoptions). Not together with `wf`. The type for "options or a handle" is `AsWfFormSource` |
| `wf`                            | —       | A handle from `useWfForm()`                                                                                                 |
| `children`                      | —       | Your components, or a function that gets an `AsWfFormRenderState`: the [state](#aswfformstate) and the handle as `wf`       |

The type of the props is `AsWfRootProps`. Guide: [Your Own Workflow UI](/workflows/own-ui).

## Parts you can replace

### `<AsWfFinish>` {#aswffinish}

The screen at the end of a run: a message, and a redirect, a countdown to one, or buttons. `<AsWfForm>` shows it by itself. Take it for markup of your own, or in `renderWfFinished`.

| Prop              | Default     | Meaning                                                                                                                                                                                       |
| ----------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payload`         | required    | `finishedPayload` of the state, or `payload` of `renderWfFinished`. `null` after a pause                                                                                                      |
| `response`        | —           | `response` of the same. After a pause the screen shows its `message`, or [a text that the run goes on elsewhere](/workflows/finish-screens#goes-on-elsewhere). Without it, nothing shows then |
| `navigate`        | —           | As in `<AsWfForm>`                                                                                                                                                                            |
| `onAction`        | —           | `(action) => void`: just before a redirect, a reload or a dismissal runs                                                                                                                      |
| `onDismiss`       | —           | A `dismiss` runs. The screen stays: closing it is your part                                                                                                                                   |
| `renderMessage`   | the message | Gets `{ message }`                                                                                                                                                                            |
| `renderCountdown` | a text      | The text that counts down. Gets `{ secondsRemaining, totalSeconds, skip, cancel }`. `cancel()` ends the countdown without the action                                                          |
| `renderSkip`      | a button    | The button of the countdown. Gets `{ button, trigger }`, `button` is `{ label, behavior }`                                                                                                    |
| `renderPrimary`   | a button    | The filled button. Gets `{ button, trigger }`                                                                                                                                                 |
| `renderOption`    | a button    | Each other button. Gets `{ button, index, trigger }`                                                                                                                                          |

`trigger()` does what the built-in button does. The type of the props is `AsWfFinishProps`. Guide: [Finish Screens](/workflows/finish-screens#customizing-the-screen).

## The workflow

### `useWfForm()` {#usewfform-options}

```typescript
function useWfForm(options: UseWfFormOptions): AsWfFormHandle;
```

A run without any markup. It starts when the component is on the page, and its open request ends with the component. It returns the same [handle](#aswfformhandle) at every render. Guide: [Your Own Workflow UI](/workflows/own-ui).

#### `UseWfFormOptions` {#usewfformoptions}

| Option            | Default            | Meaning                                                                                                                                                                                                                                 |
| ----------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`            | required           | The address of the endpoint: `"/api/wf"`                                                                                                                                                                                                |
| `name`            | required           | The [name of the workflow](/workflows/server-authoring#the-name-of-a-workflow): `"orders/checkout"`                                                                                                                                     |
| `input`           | —                  | Data for the first step of a **new** run. It counts as the answer of the user: [read this first](/workflows/start-and-expire#start-data). A request with a token goes out without it                                                    |
| `autoStart`       | `true`             | `false`: nothing is sent until you call `start()`                                                                                                                                                                                       |
| `initialToken`    | —                  | The token of a run to go on with, such as one of a link. It wins over the one that `"query"` finds                                                                                                                                      |
| `tokenTransport`  | `"body"`           | How the [token](https://wooks.moost.org/wf/tokens) travels. `"body"`: in the requests. `"cookie"`: in a [cookie](/workflows/reloads#option-c-tokentransport-cookie). `"query"`: as `"body"`, and the first one is read from the address |
| `tokenName`       | `"wfs"`            | The name of the token in requests and in the address. As in the endpoint                                                                                                                                                                |
| `wfidName`        | `"wfid"`           | The same for the name of the workflow                                                                                                                                                                                                   |
| `persistToken`    | —                  | `"session"`: [keeps the run across a reload](/workflows/reloads#keep-the-run-across-a-reload), in the `sessionStorage` of the tab. With a cookie nothing is stored, only the link is dropped                                            |
| `persistTokenKey` | `wf:<path>:<name>` | The key of that entry. `<path>` is `location.pathname`: set a key when the token stands in the path                                                                                                                                     |
| `onLinkUsed`      | —                  | Called once for each link, when it is no longer needed: [take it out of the address](/workflows/reloads#the-address-of-the-page)                                                                                                        |
| `fetchOptions`    | —                  | Headers and other options of `fetch`, read at each request. The language of the app goes out as `Accept-Language`, unless these headers have one                                                                                        |
| `fetch`           | `globalThis.fetch` | Your own function. [When it says that no answer came](/workflows/client#no-answer)                                                                                                                                                      |
| `onFinished`      | —                  | `(response) => void`: the run is over for this page: a finish, or a pause that goes on elsewhere, such as in an email                                                                                                                   |
| `onError`         | —                  | `(error) => void`: a request failed or was refused: a [`WfFormError`](#wfformerror)                                                                                                                                                     |
| `onForm`          | —                  | `(def, context) => void`: a step is shown, and each time it comes back, with errors for example                                                                                                                                         |
| `onLoading`       | —                  | `(loading) => void`: a request begins or ends                                                                                                                                                                                           |
| `onToken`         | —                  | `(token) => void`: the next request sends another token, `undefined`: none is left. Never with cookie transport. For [your own storage](/workflows/own-token-storage)                                                                   |

The options can be other objects at every render: the next request reads the new ones, and none starts another run. `tokenTransport`, `tokenName`, `wfidName`, `persistToken` and `persistTokenKey` are read once.

### `AsWfFormHandle` {#aswfformhandle}

```typescript
interface AsWfFormHandle {
  start: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  restart: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  retry: () => Promise<void>;
  submit: (data: unknown) => Promise<void>;
  action: (name: string) => Promise<void>;
  actionWithData: (name: string, data: unknown) => Promise<void>;
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  supportsAction: (name: string) => boolean;
  getState: () => AsWfFormState;
}
```

| Function                   | What it does                                                                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start`                    | Starts the workflow, or goes on with its run: [what `start()` sends](/workflows/start-and-expire#what-start-sends). It does not take the option `input`                                        |
| `restart`                  | Starts over, with the link or with a new run: [expired runs](/workflows/start-and-expire#expired-runs). It takes the option `input` when you pass none                                         |
| `retry`                    | Sends the last request again. The same as `restart` when the run is dead                                                                                                                       |
| `submit`                   | Sends the answer of the step: the data itself, as `<AsForm>` gives it to `onSubmit`                                                                                                            |
| `dispatchAction`           | Runs an action of the step the way it is declared. Without `data`, an action with data takes the data of the form, normalized. For `onAction` **and** `onUnsupportedAction` of your `<AsForm>` |
| `action`, `actionWithData` | The two kinds by themselves                                                                                                                                                                    |
| `supportsAction`           | Whether the step on the page declares the action, by its id. While rendering, take the one of `useWfFormState()`                                                                               |
| `getState`                 | What the workflow shows now, for an event handler. While rendering, take `useWfFormState()`                                                                                                    |

They can be called at any time and never reject: a failure is in `error` of the state. `start`, `restart` and `retry` can be a handler as they are: `onClick={wf.restart}`. The event is no `input`.

### `useWfFormState()` {#usewfformstate-select-wf}

```typescript
function useWfFormState(select?: undefined, wf?: AsWfFormHandle): AsWfFormState;
function useWfFormState<R>(select: (state: AsWfFormState) => R, wf?: AsWfFormHandle): R;
```

What a workflow shows, as plain values. With `select`, the component renders again only when the selected value changes: `useWfFormState((state) => state.loading)`. Without `wf` it is the workflow around the component. Outside of one it throws.

### `AsWfFormState` {#aswfformstate}

```typescript
interface AsWfFormState {
  /** The form of the step; `null` before the first answer and after the run. */
  readonly formDef: FormDef | null;
  /** The data of the step in its container. The form edits it in place. */
  readonly formData: { value: unknown } | null;
  /** What the server passes on to the step. */
  readonly formContext: Record<string, unknown>;
  /** The errors of the server, by path. `__form` is the form itself. */
  readonly errors: Record<string, string>;
  /** Another number for each new step, the same when a step comes back: the `key` of its form. */
  readonly formKey: number;
  readonly loading: boolean;
  /** The run is over for this page. */
  readonly finished: boolean;
  /** The answer that ended it. */
  readonly response: unknown;
  /** The finish that the server declares; `null` while running and after a pause. */
  readonly finishedPayload: WfFinished | null;
  readonly error: WfFormError | null;
  /** The run is dead. Nothing goes out until `restart()`. */
  readonly expired: boolean;
  /** The token that the next request sends. Always `undefined` with cookie transport. */
  readonly token: string | undefined;
  readonly supportsAction: (name: string) => boolean;
}
```

### `useWfFormContext()` {#usewfformcontext}

```typescript
function useWfFormContext(): AsWfFormHandle;
```

The handle of the workflow around the component. Outside of one it throws.

### `useWfFocus()` {#usewffocus}

```typescript
function useWfFocus<E extends HTMLElement = HTMLDivElement>(): RefObject<E | null>;
```

[Keeps the keyboard focus](/workflows/own-ui#keyboard-focus) in markup of your own. The ref goes to the element around the step, and to the one around the error screen; only one of them is on the page.

### `useWfFinish()` {#usewffinish-options}

```typescript
function useWfFinish(options: UseWfFinishOptions): UseWfFinishReturn;

interface UseWfFinishReturn {
  message: WfMessage | null;
  next: WfNext | null;
  totalSeconds: number;
  secondsRemaining: number;
  /** The countdown was cancelled: the run ends here. */
  cancelled: boolean;
  /** The button of the countdown. */
  skipButton: { label: string; behavior: "now" | "cancel" } | null;
  /** What that button does. */
  skip: () => void;
  /** Ends the countdown without the action. */
  cancel: () => void;
  primary: WfButton | null;
  options: readonly WfButton[];
  /** Runs the action of a button. */
  trigger: (button: WfButton) => void;
  /** For the element around the screen: Enter presses the primary button, else the first option. */
  onKeyDown: (event: KeyboardEvent) => void;
  /** For the element around the buttons: the first of them gets the focus. */
  actionsRef: RefObject<HTMLDivElement | null>;
}
```

`<AsWfFinish>` without its markup. It takes `payload`, `response`, `navigate`, `onAction` and `onDismiss` of [`<AsWfFinish>`](#aswffinish) (`UseWfFinishOptions`). An immediate redirect and the countdown run by themselves, once for each payload.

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
