---
outline: deep
framework: react
counterpart: /api/vue-wf
---

# @atscript/react-wf

A server workflow, step by step, for React 19: the steps' forms, the requests between them, and the finish screen. The guide is [Workflows](/workflows/), with [Client](/workflows/client) for everything about the component; this page has the signatures.

```bash
pnpm add @atscript/react-wf @atscript/react-form @atscript/ui-styles @atscript/db-client @atscript/typescript
```

Everything is exported from the package itself. The components have files of their own too: `/as-wf-form`, `/as-wf-root`, `/as-wf-finish`.

A workflow starts in the browser. A server render sends no request and has nothing to show of it: what you put around the component is what the page has until then. The components are client components: a file of a React Server Components app that uses them has `"use client"`.

## Components

### `AsWfForm`

```typescript
function AsWfForm(props: AsWfFormProps): ReactElement;

type AsWfFormProps = {
  // of <AsForm>
  types: AsTypeComponents;
  components?: AsFieldComponents;
  firstValidation?: TFormValidationStrategy;
  clientFactory?: ClientFactory;
  hideRootTitle?: boolean;
  hideSubmit?: boolean;
  defaultOpenSections?: boolean;
  renderHeader?;
  renderBefore?;
  renderAfter?;
  renderError?;
  renderSubmit?;
  renderFooter?;
  renderLoading?;
  // Its own
  onSubmit?: (data: unknown) => void;
  onFinishAction?: (action: WfActionRequest) => void;
  onDismiss?: () => void;
  navigate?: (url: string) => void | Promise<void>;
  renderWfLoading?: () => ReactNode;
  renderWfError?: (state: AsWfErrorState) => ReactNode;
  renderWfFinished?: (state: { response: unknown; payload: WfFinished | null }) => ReactNode;
} & (UseWfFormOptions | { wf: AsWfFormHandle });

interface AsWfErrorState {
  error: WfFormError;
  expired: boolean;
  retry: () => Promise<void>;
  restart: AsWfFormHandle["restart"];
}
```

A workflow with our markup. Give it either the options of [`useWfForm`](#usewfform-options), or a `wf` that you made with it. The props of the form are those of [`<AsForm>`](/api/react-form#asform).

| Prop               | What it does                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onSubmit`         | The user submitted a step. Its data goes out after this                                                                                                                     |
| `navigate`         | Your router, for a redirect to a path. The browser loads a full address, also one of your own host, and a path this fails for: [Routing](/workflows/finish-screens#routing) |
| `onFinishAction`   | The finish screen runs an action: a redirect, a reload or a dismissal                                                                                                       |
| `onDismiss`        | The user closed the finish screen                                                                                                                                           |
| `renderWfLoading`  | In place of the spinner before the first step                                                                                                                               |
| `renderWfError`    | In place of the message of a failed request: above the step, or alone when there is no step                                                                                 |
| `renderWfFinished` | In place of the finish screen. An `<AsWfFinish>` in it gets its own `navigate` and callbacks                                                                                |

`AsWfFormOptionsProps` is the type for a component of yours that takes the options and hands them on.

### `AsWfRoot`

```typescript
type AsWfRootProps = (UseWfFormOptions | { wf: AsWfFormHandle }) & {
  children?: ReactNode | ((state: AsWfFormRenderState) => ReactNode);
};
/** What the form shows, and the form. */
interface AsWfFormRenderState extends AsWfFormState {
  wf: AsWfFormHandle;
}
```

A workflow without markup: [Markup of your own](/workflows/client#markup-of-your-own). What is inside reads it with [`useWfFormState`](#usewfformstate-select-wf) and acts on it with [`useWfFormContext`](#usewfformcontext).

### `AsWfFinish`

```typescript
interface AsWfFinishProps extends UseWfFinishOptions {
  renderMessage?: (state: { message: WfMessage }) => ReactNode;
  renderCountdown?: (state: {
    secondsRemaining: number;
    totalSeconds: number;
    skip: () => void;
    cancel: () => void;
  }) => ReactNode;
  renderSkip?: (state: {
    button: { label: string; behavior: "now" | "cancel" };
    trigger: () => void;
  }) => ReactNode;
  renderPrimary?: (state: { button: WfButton; trigger: () => void }) => ReactNode;
  renderOption?: (state: { button: WfButton; index: number; trigger: () => void }) => ReactNode;
}
```

The finish screen: the message, the countdown and the buttons the server declares. See [Customizing the screen](/workflows/finish-screens#customizing-the-screen).

## Hooks

### `useWfForm(options)` {#usewfform-options}

```typescript
function useWfForm(options: UseWfFormOptions): AsWfFormHandle;

interface UseWfFormOptions {
  /** The endpoint of the workflows: `"/api/wf"`. */
  path: string;
  /** The workflow to start: `"auth/login"`. */
  name: string;
  /** Start data of a new run, for its first step. Not sent when a run is resumed. */
  input?: Record<string, unknown>;
  /** Default `true`: start when the component is on the page. */
  autoStart?: boolean;

  // The token of the run
  /** Default `"body"`. */
  tokenTransport?: "body" | "cookie" | "query";
  /** Default `"wfs"`. */
  tokenName?: string;
  /** Default `"wfid"`. */
  wfidName?: string;
  /** A token to go on with, such as one from the route. */
  initialToken?: string;
  /** Keeps the run across a reload of the page. */
  persistToken?: "session";
  persistTokenKey?: string;
  /** The link is no longer needed: take it out of the address. */
  onLinkUsed?: () => void;

  // The requests
  fetchOptions?: RequestInit;
  fetch?: typeof fetch;

  // What happens
  onForm?: (def: FormDef, context: Record<string, unknown>) => void;
  onLoading?: (loading: boolean) => void;
  onError?: (error: WfFormError) => void;
  onToken?: (token: string | undefined) => void;
  onFinished?: (response: unknown) => void;
}
```

Runs a workflow for the component, and returns its handle, the same object at every render. The options can be another object at every render: the next request reads the new ones, and none starts another run. For another workflow, give the component another `key`. `tokenTransport`, `tokenName`, `wfidName`, `persistToken` and `persistTokenKey` are read once.

`onFinished` also comes for a pause that goes on elsewhere, such as in an email. The token options are explained in [Outlets & Resume](/workflows/outlets-resume), and what a router needs in [The address of the page](/workflows/client#the-address-of-the-page).

### `AsWfFormHandle`

```typescript
interface AsWfFormHandle {
  start: (input?: Record<string, unknown>) => Promise<void>;
  restart: (input?: Record<string, unknown>) => Promise<void>;
  retry: () => Promise<void>;
  submit: (data: unknown) => Promise<void>;
  action: (name: string) => Promise<void>;
  actionWithData: (name: string, data: unknown) => Promise<void>;
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  supportsAction: (name: string) => boolean;
  getState: () => AsWfFormState;
}
```

They can be called at any time, and `start`, `restart` and `retry` can be a handler as they are: `onClick={wf.restart}`. While rendering, read the form with [`useWfFormState`](#usewfformstate-select-wf).

`input` goes out with a new run only. To answer the waiting step of a resumed run from code, await `start()`, then call `submit(data)`.

| Function                   | What it does                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `start`                    | Starts the workflow, or goes on with its run: [What `start()` sends](/workflows/client#what-start-sends)          |
| `restart`                  | Starts over, with the link or with a new run: [Expired runs](/workflows/client#expired-runs)                      |
| `retry`                    | Sends the last request again; the same as `restart` when the run is dead                                          |
| `submit`                   | Submits the step                                                                                                  |
| `dispatchAction`           | Runs an action of the step the way it is declared, with or without the form's data: [Actions](/workflows/actions) |
| `action`, `actionWithData` | The two kinds by themselves                                                                                       |
| `supportsAction`           | Whether the step declares the action. While rendering, the one of `useWfFormState`                                |
| `getState`                 | What the form shows now, for an event handler                                                                     |

### `useWfFormState(select?, wf?)` {#usewfformstate-select-wf}

```typescript
function useWfFormState(select?: undefined, wf?: AsWfFormHandle): AsWfFormState;
function useWfFormState<R>(select: (state: AsWfFormState) => R, wf?: AsWfFormHandle): R;

interface AsWfFormState {
  /** The step's form; `null` before the first answer and after the run. */
  readonly formDef: FormDef | null;
  /** For `useAsForm`: the step's data in a container, which the form edits in place. */
  readonly formData: { value: unknown } | null;
  /** What the server passes on to the step. */
  readonly formContext: Record<string, unknown>;
  /** The server's errors of the step, by path. */
  readonly errors: Record<string, string>;
  /** Another number for each new step: the `key` of its form. */
  readonly formKey: number;
  readonly loading: boolean;
  /** The run is over for this page. */
  readonly finished: boolean;
  /** The answer that ended it. */
  readonly response: unknown;
  /** The finish the server declares; `null` while running and after a pause. */
  readonly finishedPayload: WfFinished | null;
  readonly error: WfFormError | null;
  /** The run is dead: nothing goes out until `restart()`. */
  readonly expired: boolean;
  /** The token the next request sends. `undefined` with cookie transport and after the run. */
  readonly token: string | undefined;
  /** Whether the step declares the action: whether to show your button for it. */
  readonly supportsAction: (name: string) => boolean;
}
```

What a workflow shows, as plain values. With `select`, the component renders again only when the selected value changes: `useWfFormState((state) => state.loading)`. `wf` is a handle; without it, the workflow around the component, inside `<AsWfForm>` or `<AsWfRoot>`.

### `useWfFormContext()`

```typescript
function useWfFormContext(): AsWfFormHandle;
```

The handle of the workflow around the component.

### `useWfFocus()`

```typescript
function useWfFocus<E extends HTMLElement = HTMLDivElement>(): RefObject<E | null>;
```

Keeps the keyboard focus in markup of your own: across a request, on to the first field of a new step, and to the button of an error screen. The ref goes to the element around the step, and to the one around the error screen; only one of them is on the page.

### `useWfFinish(options)` {#usewffinish-options}

```typescript
function useWfFinish(options: UseWfFinishOptions): UseWfFinishReturn;

interface UseWfFinishOptions {
  /** `finishedPayload` of `useWfFormState`. */
  payload: WfFinished | null;
  navigate?: (url: string) => void | Promise<void>;
  onAction?: (action: WfActionRequest) => void;
  onDismiss?: () => void;
}

interface UseWfFinishReturn {
  message: WfMessage | null;
  next: WfNext | null;
  // A countdown
  totalSeconds: number;
  secondsRemaining: number;
  /** The run ends here. */
  cancelled: boolean;
  skipButton: { label: string; behavior: "now" | "cancel" } | null;
  /** What the skip button does. */
  skip: () => void;
  cancel: () => void;
  // Buttons
  primary: WfButton | null;
  options: readonly WfButton[];
  trigger: (button: WfButton) => void;
  /** For the element around the screen: Enter presses the primary button. */
  onKeyDown: (event: KeyboardEvent) => void;
  /** For the element around the buttons: the first one gets the focus. */
  actionsRef: RefObject<HTMLDivElement | null>;
}
```

`<AsWfFinish>` without its markup. It runs an immediate redirect and the countdown by itself; each payload runs its action once.

## Types

```typescript
interface WfFormError {
  /** A text to show. */
  message: string;
  /** Absent for a network error. */
  status?: number;
  /** The server's `code`, to tell errors apart by. */
  code?: string;
  /** The answer's JSON. */
  body?: unknown;
}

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

interface WfButton {
  label: string;
  action: WfActionRequest;
}

type WfActionRequest =
  | { type: "redirect"; target: string; reason?: string }
  | { type: "reload" }
  | { type: "dismiss" };

type WfNext =
  | { trigger: "immediate"; action: WfActionRequest }
  | {
      trigger: "auto";
      timeoutMs: number;
      action: WfActionRequest;
      skipButton?: { label: string; behavior?: "now" | "cancel" };
    }
  | { trigger: "manual"; primary?: WfButton; options?: WfButton[] };
```

`message` of an error is the first of these that the answer has: its `message`, its `error`, else a text for the status (`UI_WF_STATUS_401`, … in the [catalog of texts](/guide/i18n)). The finish is explained in [Finish Screens](/workflows/finish-screens).

## See also

- [Client](/workflows/client), [Actions](/workflows/actions), [Finish Screens](/workflows/finish-screens), [Outlets & Resume](/workflows/outlets-resume).
- [`@atscript/moost-wf`](/api/moost-wf): the server side.
- [`@atscript/react-form`](/api/react-form).
