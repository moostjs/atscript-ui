---
outline: deep
---

# Client: AsWfForm

`<AsWfForm>` runs a workflow in the browser: it owns the HTTP round-trip and
renders each step with `<AsForm>`. For full control over what is around the
steps, use `useWfForm()`, which it is made of.

## Minimal mount

::: vue

```vue
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();

function onFinished(response: unknown) {
  // response = { finished: true, ...envelope } — the marker is supplied by
  // handleAsOutletRequest; the envelope's `data` is what the step passed
  // via finishWf({ data }) server-side.
}
</script>

<template>
  <AsWfForm path="/api/wf" name="auth/login" :types="types" @finished="onFinished" />
</template>
```

:::

::: react

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Login({ done }: { done: () => void }) {
  return (
    <AsWfForm
      path="/api/wf"
      name="auth/login"
      types={types}
      onFinished={(response) => {
        // { finished: true, data, … }: `data` is what the step passed to `finishWf({ data })`.
        console.log(response);
        done();
      }}
    />
  );
}
```

:::

That's the entire integration: pick a path, name the workflow,
provide the type map, and say what happens at the end.

::: vue

## Props

```ts
interface AsWfFormProps {
  // ── Required ───────────────────────────────────────────────
  /** HTTP endpoint for the workflow trigger. */
  path: string;
  /** Workflow ID to start (the @Workflow("...") id on the server). */
  name: string;
  /** Type-to-component map for AsForm. Usually `createDefaultTypes()`. */
  types: TAsTypeComponents;

  // ── Token transport ────────────────────────────────────────
  /** "body" (default) | "cookie" | "query". */
  tokenTransport?: "body" | "cookie" | "query";
  /** Token parameter name. Default "wfs". */
  tokenName?: string;
  /** Workflow ID parameter name. Default "wfid". */
  wfidName?: string;
  /** Pre-existing token to resume from (e.g. Vue Router param). */
  initialToken?: string;
  /** "session": keep the run's token in this tab's sessionStorage across reloads. */
  persistToken?: "session";
  /** sessionStorage key for persistToken. Default `wf:<page>:<name>` (route with params filled in). */
  persistTokenKey?: string;
  /** The link is no longer needed — remove it from the URL (`@link-used`; with or without persistToken). */
  onLinkUsed?: () => void;

  // ── HTTP options ───────────────────────────────────────────
  /** Start data of a new run, sent as `input.formData`. Not sent when a run is resumed. */
  input?: Record<string, unknown>;
  /**
   * Custom fetch options (headers, credentials), read at each request: a header
   * that changes, such as a renewed access token, goes out with the next one.
   */
  fetchOptions?: RequestInit;
  /** Override the global fetch — for auth interceptors / status buses. */
  fetch?: typeof fetch;
  /** Auto-start on mount. Default true. */
  autoStart?: boolean;

  // ── AsForm forwarding ──────────────────────────────────────
  /** First-validation strategy. See Forms / Validation. */
  firstValidation?: TFormState["firstValidation"];
  /** Custom component map (named overrides). */
  components?: Record<string, Component>;
  /** Per-form client factory (FK value-help). */
  clientFactory?: ClientFactory;
  /** Forwarded to `<AsForm>`. Suppress the root field's title only (the description still renders). */
  hideRootTitle?: boolean;
  /** Forwarded to `<AsForm>`. Start the form's sections open. */
  defaultOpenSections?: boolean;
  /** Forwarded to `<AsForm>`. Suppress the default submit button. */
  hideSubmit?: boolean;

  // ── Finish screen routing ──────────────────────────────────
  /**
   * Forwarded to `<AsWfFinish>`. Your router, for a redirect to a path
   * (`/home`); a full address is loaded by the browser. Matches the
   * `navigate` option on `@atscript/db-client`'s `Client`.
   */
  navigate?: (url: string) => void | Promise<void>;
}
```

Defaults set at the component:

| Prop             | Default  |
| ---------------- | -------- |
| `autoStart`      | `true`   |
| `tokenTransport` | `"body"` |
| `tokenName`      | `"wfs"`  |
| `wfidName`       | `"wfid"` |

## Emits

```ts
defineEmits<{
  (e: "finished", response: unknown): void;
  (e: "error", error: WfFormError): void; // { message, status?, code?, body? }
  (e: "form", def: FormDef, context?: Record<string, unknown>): void;
  (e: "submit", data: unknown): void;
  (e: "loading", isLoading: boolean): void;
  // Fired by the default AsWfFinish screen when a WfFinished envelope's
  // `next` triggers an action. See "Finish Screens".
  (e: "dismiss"): void;
  (e: "action", action: WfAction): void;
  (e: "token", token: string | undefined): void;
}>();
```

- **`@finished`** — flow completed (`{ finished: true, ... }`) or
  paused via outlet (`{ sent: true }`). Fires with the full
  response.
- **`@error`** — HTTP failure (`!res.ok`), network error, or
  `{ error }` body. Treat as recoverable. A refused request carries the
  answer's `code` and parsed `body` too, so the UI can branch on a step's
  own refusal (`if (e.code === "invite_limit") …`) — see
  [Error resolution](/api/vue-wf#error-resolution). It also fires, once, for
  the answer that ends an [expired run](#expired-runs).
- **`@form`** — fires whenever a new `FormDef` arrives (initial
  step, or schema change between steps). Useful for analytics /
  step transitions.
- **`@submit`** — fires _just before_ a form submit hits the wire.
  Fires for normal submits only — actions fire `wf.action(...)`
  internally and don't trigger this event.
- **`@loading`** — fires on every transition into / out of the
  loading state. Use for skeleton UI or button-disable.
- **`@token`** — the token the next request sends changed: a new
  `wfs` in an answer, or `undefined` once the run is over or expired. It doesn't
  fire for the start token, and never with cookie transport. It is the
  low-level API under `persistToken`.
- **`@link-used`** — the link token is no longer needed: the server
  has answered it and the run is held elsewhere (the saved entry with
  `persistToken`, or the cookie). Remove it from the URL with your
  router. It binds the `onLinkUsed` prop, so `useWfForm()` takes the
  same callback.
  See
  [Keeping the current token across reloads](/workflows/outlets-resume#keeping-the-current-token-across-reloads)
  for both.

## Slots

The default slot wraps the whole component and forwards the
composable's state for total layout control:

```vue
<AsWfForm path="/api/wf" name="hello" :types="types">
  <template #default="{ form, state, actions }">
    <!-- form: { def, formData, formContext, errors, key }
         state: { loading, error, expired, finished, response }
         actions: { start, restart, submit, retry, action, supportsAction } -->
    <pre>{{ form }}</pre>
    <button :disabled="state.loading" @click="actions.retry">Retry</button>
  </template>
</AsWfForm>
```

When the default slot is **not** overridden (the usual case), the
component renders one of these named slots based on the current
state, with sensible fallbacks:

| Slot                  | When                                                                                                                           | Slot props                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `wf.loading`          | First load (no formDef yet)                                                                                                    | — (default: `as-form-overlay` spinner on a `min-h-[100px]` wrapper, matching the overlay shown on subsequent round-trips) |
| `wf.error`            | Transport error — without a form, as a banner above a mounted form, and instead of the form of an [expired run](#expired-runs) | `{ error, retry, expired, restart }`                                                                                      |
| `wf.finished`         | `finished === true`                                                                                                            | `{ response, payload }`                                                                                                   |
| `wf.finish.message`   | finished with `message`                                                                                                        | `{ message }`                                                                                                             |
| `wf.finish.countdown` | finished with `next.trigger === 'auto'`                                                                                        | `{ secondsRemaining, totalSeconds, skip, cancel }`                                                                        |
| `wf.finish.skip`      | finished with `auto` next + `skipButton`                                                                                       | `{ button, trigger }`                                                                                                     |
| `wf.finish.primary`   | finished with `next.trigger === 'manual'`                                                                                      | `{ button, trigger }`                                                                                                     |
| `wf.finish.option`    | finished with `manual` next (each option)                                                                                      | `{ button, index, trigger }`                                                                                              |
| `form.header`         | Above the rendered form                                                                                                        | The forwarded `AsForm` `slotProps` bag                                                                                    |
| `form.before`         | Inside the form, above fields                                                                                                  | "                                                                                                                         |
| `form.after`          | Inside the form, below fields                                                                                                  | "                                                                                                                         |
| `form.error`          | `AsForm` form-level error banner                                                                                               | bag + `message`, `dismiss`                                                                                                |
| `form.submit`         | Replace the submit button                                                                                                      | bag + `text`                                                                                                              |
| `form.footer`         | Below the form                                                                                                                 | "                                                                                                                         |
| `form.loading`        | Contents of the loading overlay                                                                                                | "                                                                                                                         |

The `form.*` slots are forwarded straight through to the inner
`<AsForm>`, so each receives the **same `slotProps` bag** an AsForm slot
gets (`title`, `description`, `data`, `errors`, `formError`, `loading`,
`submit`, `reset`, …). See
[Forms — Slots & the slotProps bag](/forms/customization#slots-the-slotprops-bag)
for the full bag — it isn't restated here. `hideRootTitle` and
`hideSubmit` are likewise forwarded to `<AsForm>` (`hideRootTitle` hides the
root title only — the `@meta.description` still renders; see
[Forms — Hide props](/forms/customization#hide-props)), and **styling a wf form
is identical to styling any form** — override the relevant `as-*`
shortcut (see [Overriding a built-in `as-*` shortcut](/styling/shortcuts#overriding-a-built-in-as-shortcut)).

The `wf.finished` slot's `payload` is the typed `WfFinished` envelope
(`response` is the whole answer, for one that is no finish). When the
envelope's `next` is set, the default rendering switches into a
`AsWfFinish` screen — see [Finish Screens](/workflows/finish-screens)
for the envelope shape, the `wf.finish.*` scoped slots, the
`navigate` prop wiring, and the `@dismiss` / `@action` event contract.

Example: custom loading + finished states. The `wf.loading` slot
already has a default — the same `as-form-overlay` spinner that paints
on subsequent round-trips, on a wrapper with `min-h-[100px]` so the
page doesn't jump. Override only to swap in a branded indicator or
copy:

```vue
<AsWfForm path="/api/wf" name="auth/login" :types="types" @finished="onFinished">
  <template #wf.loading>
    <div class="spinner">Signing you in…</div>
  </template>

  <template #wf.finished="{ response, payload }">
    <!-- `payload` is the typed `WfFinished` envelope; `response` is the
         answer as it came. `payload` is `null` when the flow ended
         via an outlet pause (`{ sent: true }` / `{ outlet: '<name>' }`)
         rather than a true `finished: true` envelope. -->
    <div v-if="payload?.message" class="banner">
      {{ payload.message.text }}
    </div>
    <div class="success">
      Welcome, {{ (payload?.data as any)?.user?.username }}!
    </div>
  </template>

  <template #wf.error="{ error, retry, expired }">
    <div class="error" role="alert">
      <p>{{ (error as any).message }}</p>
      <button @click="retry">{{ expired ? "Start over" : "Try again" }}</button>
    </div>
  </template>
</AsWfForm>
```

Providing `#wf.finished` opts out of the default `AsWfFinish` rendering —
the consumer takes full responsibility for the finish UI (including any
`next.action` wiring). To keep `AsWfFinish` and only restyle one piece,
override a `#wf.finish.*` sub-slot instead. See
[Finish Screens](/workflows/finish-screens) for the sub-slot contract.

:::

::: react

## Options

| Option                  | What it does                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`, `name`          | The endpoint, and the workflow to start (the id of `@Workflow` on the server)                                                                                                                 |
| `types`                 | The components of the fields, as for any form                                                                                                                                                 |
| `input`                 | Start data of a new run; not sent when a run is resumed. See [What `start()` sends](#what-start-sends)                                                                                        |
| `tokenTransport`        | How the token of the run travels: `"body"` (default), `"cookie"` or `"query"`. [`"cookie"`](/workflows/outlets-resume#option-c-tokentransport-cookie) is for a flow open in one tab at a time |
| `initialToken`          | The token of a link, to go on with its run                                                                                                                                                    |
| `persistToken`          | `"session"`: a reload goes on with the run. See [The address of the page](#the-address-of-the-page)                                                                                           |
| `fetch`, `fetchOptions` | Headers, credentials, your own `fetch`. See [Custom fetch](#custom-fetch-auth-headers-interceptors-status-buses)                                                                              |
| `autoStart`             | `false`: nothing is sent until `start()`                                                                                                                                                      |
| `navigate`              | Goes to the target of a redirect with your router. See [Finish Screens](/workflows/finish-screens)                                                                                            |

All of them, and the callbacks (`onFinished`, `onError`, `onForm`, `onSubmit`, `onLoading`, `onToken`, `onLinkUsed`,
`onFinishAction`, `onDismiss`), are in the [API reference](/api/react-wf).

A component runs one workflow. The options may change at every render, and the next request reads the new ones, but
none of them starts another run. For another workflow, give the component another `key`.

An error is one to recover from: a request that failed or was refused. It has the `message`, the `status` and the
`code` of the answer and its parsed `body`, so your page can react to a refusal of its own:
`onError={({ code }) => code === "invite_limit" && setFull(true)}`.

## Parts of your own

The parts around the fields are those of any form, and have the same props here: `renderHeader`, `renderBefore`,
`renderAfter`, `renderError`, `renderSubmit`, `renderFooter`, `renderLoading`, `components`, `hideRootTitle`,
`hideSubmit`. See [Around the fields](/forms/customization#around-the-fields). Styling a step is styling a form.

The workflow adds three screens:

| Prop               | Shows                                                              | Gets                                   |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------- |
| `renderWfLoading`  | Before the first step                                              |                                        |
| `renderWfError`    | A failed request: above the step, or alone when there is none      | `error`, `retry`, `restart`, `expired` |
| `renderWfFinished` | The end, instead of the [finish screen](/workflows/finish-screens) | `response`, `payload`                  |

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Login() {
  return (
    <AsWfForm
      path="/api/wf"
      name="auth/login"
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
      renderWfFinished={({ payload }) => <p>{payload?.message?.text ?? "Welcome!"}</p>}
    />
  );
}
```

`payload` is what the server declared as the end; it is `null` when the run paused to go on elsewhere, for example
with a link in an email. With `renderWfFinished` you take over the whole end, its redirects included. To change a
button only, render [`<AsWfFinish>`](/workflows/finish-screens#customizing-the-screen) there.

:::

## Expired runs

The server answers `410` when it can't go on with a run: the token has
expired or was already used, or a step refuses to continue (the password
changed meanwhile, the account was deactivated). Unless that answer carries
a token under `tokenName`, the run is dead, and:

- the form is gone (`formDef` and `formData` are `null`), as are the run's
  token and its saved entry (`persistToken`);
- `expired` is `true`, and `error` keeps the answer's message, status and code;
- `submit` and the actions send nothing.

`<AsWfForm>` then shows the message and a **Start over** button (text code
`UI_WF_START_OVER`) in place of the form. The
button calls `restart()`, which gives a fresh form without a page reload:

- **It sends the link** when there is one that hasn't itself been answered
  with a `410`: the current `initialToken` (or the URL's), else the one the
  run started from, even if it has left the URL.
- **Otherwise it sends no token**, so the server starts a new run.
- **`input`** goes out with the new run only, not with the link. It defaults to
  the `input` prop. Call `restart({ … })` to send something else.
- **While a restart is under way**, another call joins it and sends nothing: a
  different `input` or a changed link is ignored.

`retry()` and `start()` do the same once the run is expired, so an error screen
of your own with a Retry button keeps working.

**The first `410` is not always final.** The server takes a run out of its
store as a request arrives and puts it back once the step has run, and it goes
on when the client stops waiting. So when the request before got no answer (an
action aborted a slow submit, the page was reloaded meanwhile, the network
failed), the next `410` for the same token may be about a run that is back a
moment later. It is a plain error then: the form and its input stay, and the
user can send again. A second `410` means the run is expired. Across a reload
this works only with `persistToken` in body and query transport, which saves that
a request is out. Without it, and with cookie transport (which stores nothing), a
link reloaded during its first load can show as expired. Opening the link again
helps.

**Restarting from a handler.** Prefer the button. If the app calls `restart()`
by itself, react to `expired`, not to the status: a `410` can be a plain error.
Called right when `expired` turns true or in the error callback, it ends by itself when the
server refuses everything: the link is sent, then one new run, then the expired
state stays. A handler that calls it later (after an `await` or a timer) sends one
request per `410`, so count the attempts there.

**Every error screen has a button.** Without a form, the default error screen
shows the message with a Retry button (`UI_RETRY`), or Start over once the run is
expired. There is no form before the first step has loaded, and when a step has
taken the user's data and the one after it fails (`resendInput: false`): the form
of the first one goes then, so that its data can't be sent to the next step.

A page that makes no sense without its link (an invitation) can leave the
button out:

::: vue

```vue
<template #wf.error="{ error, retry, expired }">
  <p role="alert">{{ (error as any).message }}</p>
  <button v-if="!expired" @click="retry">Try again</button>
</template>
```

Headless, or in the default slot (`state.expired`, `actions.restart`):

```vue
<template>
  <div v-if="wf.expired.value" role="alert">
    {{ (wf.error.value as WfFormError).message }}
    <button @click="wf.restart()">Start over</button>
  </div>
  <!-- … loading, finished, the form -->
</template>
```

A custom default slot of the form "the form if `form.def`, else a spinner"
needs a branch for `state.expired` or `state.error`. Without one, it spins forever
once the run is gone.

:::

::: react

```tsx fragment
<AsWfForm
  {...options}
  renderWfError={({ error, retry, expired }) => (
    <div role="alert">
      <p>{error.message}</p>
      {!expired && <button onClick={() => retry()}>Try again</button>}
    </div>
  )}
/>
```

A shell of your own of the form "the step if there is one, else a spinner" needs
a branch for `error` and `expired`. Without one, it spins forever once the run is
gone.

:::

- **A saved run that is dead when the page opens** gives way to the link by
  itself: `start()` sends the link once, and no error shows in between.
- **Other refusals don't end a run.** A `403`, `404` or `409` leaves the form
  in place. The one exception is `400 WF_MISSING` on a submit or an action:
  the server found no token at all, which with cookie transport means the run
  was finished in another tab.
- **Cookie transport:** the server ignores a dead cookie on a start, so
  `restart()` gets a new run, and its cookie replaces the dead one. If the
  cookie holds a live run (another tab went on with it), `restart()` joins that
  run at its current step. When your own step or `beforeResume` throws the
  `410`, the state behind the cookie may still exist, and a restart would run
  into the same refusal: clear the cookie in that answer.
- **Two tabs with `persistToken`** (a duplicated tab) each keep their own
  entry. When one gets the `410`, only its entry goes.

## Keyboard focus

A round-trip freezes the step's form (`inert`, see
[`loading`](/forms/customization#hide-props)), which takes keyboard focus
away from the element that had it. When the answer lands and nothing else
holds focus:

- **The same step** (a server error, re-validation) — focus goes back to that
  element: the input the user pressed Enter in, or the submit button.
- **A new step** — focus goes to its first field control the user can edit, an
  invalid one first — also when a focus trap around the workflow (a modal
  dialog) caught the focus the old step dropped.
- **A manual finish screen** — its primary button, else its first option (see
  [Finish Screens](/workflows/finish-screens#rendering-on-the-client)).
- **An error with no form** (an expired run, a failed restart, a next step that
  failed) — the Start over or Retry button, and after it the form's first field
  control.

Focus that was outside the workflow when the request started, or that moved
elsewhere meanwhile, stays where it is. What the auto-start brings (the first
step, or an expired link) never takes focus, so a page that embeds a workflow keeps its own starting
point.

## Host-fired actions

Sometimes the button that fires a workflow action lives in the **host**
around `<AsWfForm>`, not in the rendered form — most often a dialog's own
_Cancel_ button.

::: vue

Reach the surface via a component `ref`: `action(name, data?)`
fires the named action (auto-classifying — a `@wf.action.withData` action ships
the current form payload, normalized like a submit's, a plain `@ui.form.action`
action ships none), and
`supportsAction(name)` gates it. **Gate on the action id, not the field name**
(the field is typically `cancelAction` while the id is `cancel`); firing an
undeclared action is rejected server-side.

```vue
<script setup lang="ts">
import { ref } from "vue";
import { createDefaultTypes } from "@atscript/vue-form";
import { AsWfForm } from "@atscript/vue-wf";

const types = createDefaultTypes();
const form = ref<InstanceType<typeof AsWfForm>>();
</script>

<template>
  <AsWfForm ref="form" path="/api/wf" name="auth/mfa" :types="types" />
  <button v-if="form?.supportsAction('cancel')" @click="form.action('cancel')">Cancel</button>
</template>
```

The same two are exposed in the default-slot `actions` bag
(`{ start, restart, submit, retry, action, supportsAction }`), so a custom shell can fire
and gate inline without a `ref`. For the full pattern (hiding the built-in
button, the server-side cleanup payoff) see
[Calling actions from the client — from a host](/workflows/actions#from-a-host-around-aswfform);
for the headless equivalent, see [`useWfForm()`](#usewfform-composable).

:::

::: react

Make the workflow with `useWfForm`, and hand it to `<AsWfForm wf={wf}>`. Its
functions are then there for the page:

```tsx
import { AsWfForm, useWfForm, useWfFormState } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function MfaDialog() {
  const wf = useWfForm({ path: "/api/wf", name: "auth/mfa" });
  const canCancel = useWfFormState((state) => state.supportsAction("cancel"), wf);
  return (
    <dialog open>
      <AsWfForm wf={wf} types={types} />
      {canCancel && (
        <button type="button" onClick={() => wf.dispatchAction("cancel")}>
          Cancel
        </button>
      )}
    </dialog>
  );
}
```

`dispatchAction(name)` sends the action as the step declares it: a
`@wf.action.withData` action with the data of the step, normalized as for a
submit, a plain `@ui.form.action` one without. `supportsAction(name)` says whether
the current step declares it, by the **id of the action**, not the name of the
field. The server refuses one that is not declared. See
[Calling actions from the client](/workflows/actions#from-a-host-around-aswfform).

:::

::: vue

## `useWfForm()` composable

Same plumbing without the rendering layer. Use it when:

- You want to render multiple workflows under one shell (login + MFA
  with shared chrome).
- You need to drive the flow programmatically (kick off via a button
  click, not on mount).
- You're embedding the flow in a non-standard layout (modal, wizard
  stepper, multi-pane).

```ts
import { useWfForm } from "@atscript/vue-wf";

const wf = useWfForm({
  path: "/api/wf",
  name: "auth/login",
  autoStart: false,
  tokenTransport: "cookie",
});

// Programmatic kick-off.
async function login() {
  await wf.start({/* optional start data for a new run */});
}
```

### Return shape

The reactive state (`formDef`, `formData`, `formContext`, `errors`,
`formKey` — bind it as `:key` on your `<AsForm>` —, `loading`, `finished`,
`response`, `error`, `expired`, `token`) and the methods (`start`, `restart`,
`submit`, `action`, `actionWithData`, `supportsAction`, `dispatchAction`, `retry`) are typed in
[`UseWfFormReturn`](/api/vue-wf#usewfformreturn).

:::

::: react

## `useWfForm()`

The same without any markup. Use it when:

- a button starts the workflow, not the page (`autoStart: false`, then `wf.start()`);
- the page around it needs to know the step, or acts on the run;
- the steps go into a layout of your own.

It returns the handle of the workflow, the same object at every render, with the
functions to act on it: `start`, `restart`, `submit`, `dispatchAction`, `retry`
([`AsWfFormHandle`](/api/react-wf#aswfformhandle)). What it shows is read with
`useWfFormState(select, wf)`: `formDef`, `formData`, `errors`, `loading`,
`finished`, `error`, `expired`, …
([`AsWfFormState`](/api/react-wf#usewfformstate-select-wf)). The component renders
again only when the selected value changes.

```tsx
import { AsWfForm, useWfForm, useWfFormState } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function LoginOnDemand() {
  const wf = useWfForm({ path: "/api/wf", name: "auth/login", autoStart: false });
  const { formDef, loading, finished, error } = useWfFormState(undefined, wf);
  if (!formDef && !loading && !finished && !error) {
    return <button onClick={() => wf.start()}>Sign in</button>;
  }
  return <AsWfForm wf={wf} types={types} />;
}
```

:::

### What `start()` sends

`start(input?)` posts the workflow id with a token or with `input`. The token
is:

- **The start token** (`initialToken`, or the URL's with
  `tokenTransport: "query"`), until a request carrying it has been
  answered, or after its value changes.
- **Otherwise the run's current token.** Mid-run, `start()` resumes the
  current pause.
- **None once the run is over** (finished, or paused out of band), so
  `start()` begins a new run. With cookie transport the browser still
  sends the run's cookie until the server clears it. Once the run is
  [expired](#expired-runs), `start()` is `restart()`.

**`input` is the start data of a new run.** It goes out as `input.formData` with a
start that has no token. A start with a token resumes a run, and it goes out
without `input`, also at the automatic start and after a reload. The server
would take it as the answer to the step that waits, and `input` often holds values
from the address bar. Such a value must never answer a step: a link from another
site could approve a consent step that the user has not seen.

With cookie transport, the form can't see whether the cookie holds a run, so a start
without a link always sends `input`. The server ignores it when it resumes the run.

The first step of a new run gets `input` as if the user had submitted it. So the
step has to check it like any other input, and a value from the address bar must
not decide anything there. To prefill a form with such a value, start with a step
that only puts it into the context, and
[pass it to the form](/workflows/context#prefill-an-editable-field-from-context).

Retry after a failed first step sends the start data again, because no step waits
for an answer yet. Retry sends data, of a start or of a submit, only to the step
that failed on it: when the server answers that a later step failed
(`resendInput: false`), that step runs again without the data.

With `persistToken`, a saved run goes on even if `input` has changed since. Where
each value needs a run of its own, such as each plan of a signup, make the value
a part of `persistTokenKey`.

To answer the waiting step from code, resume the run first and submit the data
then, with values that your app knows to be right:

::: vue

```ts fragment
await wf.start();
if (wf.formDef.value) await wf.submit({ code });
```

:::

::: react

```ts fragment
await wf.start();
if (wf.getState().formDef) await wf.submit({ code });
```

:::

The check leaves the submit out when the start was refused and there is no step to
answer.

::: vue

### A shell of your own

A rolled-your-own shell. Note that the placeholder text below is just
illustrative — `<AsWfForm>` renders an `as-form-overlay` spinner on a
`min-h-[100px]` wrapper during the first round-trip by default, so when
you stick with the wrapper component you get the overlay for free:

```vue
<script setup lang="ts">
import { ref } from "vue";
import { useWfForm, type WfFormError } from "@atscript/vue-wf";
import { AsForm, createDefaultTypes, useAsBusyFocus } from "@atscript/vue-form";

const wf = useWfForm({ path: "/api/wf", name: "auth/login" });
const types = createDefaultTypes();

const stepEl = ref<HTMLElement>();
useAsBusyFocus(
  () => stepEl.value,
  () => wf.loading.value,
);
</script>

<template>
  <div v-if="wf.loading.value && !wf.formDef.value">Loading…</div>
  <div v-else-if="wf.finished.value">Welcome!</div>
  <div v-else-if="wf.expired.value" role="alert">
    This session has expired. <button @click="wf.restart()">Start over</button>
  </div>
  <div v-else-if="wf.error.value && !wf.formDef.value" role="alert">
    {{ (wf.error.value as WfFormError).message }}
    <button @click="wf.retry()">Try again</button>
  </div>
  <div v-else-if="wf.formDef.value && wf.formData.value" ref="stepEl">
    <p v-if="wf.error.value" role="alert">{{ (wf.error.value as WfFormError).message }}</p>
    <AsForm
      :key="wf.formKey.value"
      :def="wf.formDef.value"
      :form-data="wf.formData.value"
      :types="types"
      :errors="wf.errors.value"
      :form-context="wf.formContext.value"
      :loading="wf.loading.value"
      @submit="wf.submit"
      @action="wf.dispatchAction"
      @unsupported-action="wf.dispatchAction"
    />
  </div>
</template>
```

A request can fail with a form on the page and without one, so the shell shows
`error` in both places; without a form it needs a button for `retry()`.

Notice `:key="wf.formKey.value"` — when the schema changes between
steps, `formKey` increments; binding it as `:key` forces `AsForm` to
remount so the field components don't try to reconcile against a
new schema. The default `<AsWfForm>` does this for you.

`:loading` freezes the form during a round-trip. `useAsBusyFocus` on the
wrapper, which outlives the keyed `<AsForm>`, applies the
[focus rule](#keyboard-focus) when a new step remounts it.

:::

::: react

### Markup of your own

`<AsWfRoot>` hands the workflow to what is inside, which reads it with
`useWfFormState()` and acts on it with `useWfFormContext()`, its handle. A step is a form like any other: here with our fields, or
with [your own](/forms/own-ui-react).

```tsx
import {
  AsWfRoot,
  useWfFocus,
  useWfForm,
  useWfFormContext,
  useWfFormState,
} from "@atscript/react-wf";
import { AsForm, createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Login() {
  const wf = useWfForm({ path: "/api/wf", name: "auth/login" });
  return (
    <AsWfRoot wf={wf}>
      <Screen />
    </AsWfRoot>
  );
}

function Screen() {
  const wf = useWfFormContext();
  const state = useWfFormState();
  const screen = useWfFocus();
  if (state.finished) return <p>Welcome!</p>;
  if (!state.formDef && !state.error) return <p>One moment…</p>;
  return (
    <div ref={screen}>
      {state.error && <p role="alert">{state.error.message}</p>}
      {state.formDef ? (
        <AsForm
          key={state.formKey}
          def={state.formDef}
          formData={state.formData!}
          formContext={state.formContext}
          errors={state.errors}
          loading={state.loading}
          types={types}
          onSubmit={(data) => void wf.submit(data as Record<string, unknown>)}
          onAction={(name, data) => void wf.dispatchAction(name, data)}
        />
      ) : (
        <button onClick={() => wf.retry()}>{state.expired ? "Start over" : "Try again"}</button>
      )}
    </div>
  );
}
```

- **`key={state.formKey}`** starts a new form for each step. The same step with an error keeps
  its key, and what the user typed.
- **`useWfFocus()`** gives the ref for the element around the step, and keeps
  [the focus](#keyboard-focus) as `<AsWfForm>` does.

:::

## Custom fetch: auth headers, interceptors, status buses

::: vue

The `fetch` prop swaps the function used for every request. The most
common reason: forward an Authorization header _and_ react to 401s
in a global app banner:

```ts
import { inject } from "vue";

const onAuthExpired = inject<() => void>("onAuthExpired");

async function authedFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = localStorage.getItem("token");
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) onAuthExpired?.();
  return res;
}
```

```vue
<AsWfForm path="/api/wf" name="auth/login" :types="types" :fetch="authedFetch" />
```

:::

::: react

The `fetch` option swaps the function used for every request. The most common
reason: an Authorization header, and a page that reacts to a 401.

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { sessionEnded } from "./session";

const types = createDefaultTypes();

const authedFetch: typeof fetch = async (url, init) => {
  const headers = new Headers(init?.headers);
  const token = localStorage.getItem("token");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401) sessionEnded();
  return response;
};

export function Approve() {
  return <AsWfForm path="/api/wf" name="orders/approve" types={types} fetch={authedFetch} />;
}
```

:::

A wrapper-friendly status bus typically wraps the global `fetch`
once at app boot. The same wrapper passed here keeps the workflow
client in sync with the rest of the app's HTTP behavior.

## Language

The workflow takes [the locale of the app](/guide/i18n) and sends it as `Accept-Language` on every start, submit, action and resume —
unless `fetchOptions.headers` already sets an `Accept-Language` (any case;
then the answer's `$i18n` texts are not merged — they are in the app's
language, not the provided one). Without a provided locale no header is sent.

When the server answers with a form whose schema carries `$i18n` texts, they
join the app's texts for the locale the request was sent in — a late answer
for a previous locale never lands in the current one. Status messages for
refused requests ("This session has expired…") come from those texts, else
English.

A locale switch applies on the next round-trip: an open step is not
re-requested. See [Language & Translations](/guide/i18n).

## Aborting

Every `start` / `submit` / `action` aborts the previous in-flight
request:

```ts
abortController?.abort();
abortController = new AbortController();
```

So calling `wf.action('resend')` while a slow `wf.submit(...)` is
mid-flight stops waiting for the submit and dispatches the action. The user
never sees a "delayed" response from the old request. The server does go on
with the submit. While it does, it may refuse the action with a `410`, which is
then a plain error, not the end of the run (see [Expired runs](#expired-runs)).
A second `restart()` while one is under way sends nothing.

The exception is cookie transport. There, a `start()`, or
a `retry()` of a start, waits for the request in flight to settle and then
goes with the state it left. A start sends `{ wfid }` with the cookie, and
a cookie whose state the in-flight request has just consumed reads as no
token, so the server would start a second run. Aborting the fetch does not
stop the server.

The component also aborts on unmount, unless another form takes over at once.
A form that is replaced by one with the same start (another `key`, a `v-if`, the
same page rendered by another route) hands its request on: the start of a run
with a token goes out once, and the new form shows the answer. The two have to
ask the same: the same `path`, headers, token and `name`; with cookie
transport the same `input` and the same `fetch` function, too. A start after the
answer, or later than the unmount, sends its own request.

::: react

## The address of the page

A link in an email carries the token of a run. The server may renew that token
as the run goes on, and the one of the link stops working. `persistToken: "session"`
keeps the current one in this tab, so a reload goes on with the run. The link then
has to leave the address, and only your router can do that:

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate, useParams } from "react-router";

const types = createDefaultTypes();

/** The page of `/invite/:token?`. */
export function AcceptInvite() {
  const navigate = useNavigate();
  const { token } = useParams();
  return (
    <AsWfForm
      path="/api/wf"
      name="users/invite"
      types={types}
      initialToken={token}
      persistToken="session"
      // The path has the token of the link in it, so the run needs a name of its own.
      persistTokenKey="invite"
      onLinkUsed={() => navigate("/invite", { replace: true })}
      onFinished={() => navigate("/", { replace: true })}
    />
  );
}
```

- **`persistTokenKey`** is needed when the token is a part of the path. Without it
  the key is the path, and the path without the token is another one. For a token
  in the query (`?wfs=…`) the default is fine.
- **`onLinkUsed`** is called once, when the server has answered the link and the run
  is saved. Replace the address, don't push a new one: the link must not stay in
  the history.
- **One route for both addresses.** `/invite/:token?` keeps the component on the
  page when the token leaves the path. With two routes the page is mounted again
  and goes on from the saved run, which costs another request.
- **Other routers** work the same way: with Next.js `useRouter().replace("/invite")`
  from `next/navigation`.

While developing, the console says when one of the two is missing. What is stored,
and when a saved run gives way to a link:
[Keeping the current token across reloads](/workflows/outlets-resume#keeping-the-current-token-across-reloads).

:::

## SSR

::: vue

`<AsWfForm>` calls `start(input)` from `onMounted` by default, which `fetch`es `path` to retrieve the first form schema. Under SSR (`createSSRApp`) `onMounted` runs at hydration time on the client — but if a parent mounts a child `<AsWfForm>` during server rendering (e.g. inside a `<Suspense>` boundary that awaits child effects), the `fetch` fires in Node and either crashes (no `globalThis.fetch` polyfill) or hits your own server from itself.

Two equivalent guards:

```vue
<!-- 1. Set autoStart="false" and trigger explicitly after hydration. -->
<AsWfForm v-slot="{ actions }" path="/wf" name="…" :types :auto-start="false">
  <button @click="actions.start()">Begin</button>
</AsWfForm>

<!-- 2. v-if on a client-only ref. -->
<AsWfForm v-if="hydrated" path="/wf" name="…" :types />
```

```ts
import { onMounted, ref } from "vue";
export function useHydrated() {
  const hydrated = ref(false);
  onMounted(() => (hydrated.value = true));
  return hydrated;
}
```

The `<AsForm>` shell itself is SSR-safe — it has nothing to render until `formDef` is populated, so the only concern is the auto-`fetch` on mount. `useWfForm()` direct callers get the same `autoStart: false` knob.

:::

::: react

A workflow starts in the browser only. The server renders nothing in its
place and sends no request; the first step comes after hydration. The component is
a client component: in Next.js, use it in a file with `"use client"`.

:::

## Reference

::: vue

- Component: [`AsWfForm`](/api/vue-wf#component-aswfform)
- Composable: [`useWfForm`](/api/vue-wf#composable-usewfform)

:::

::: react

- Component: [`AsWfForm`](/api/react-wf#aswfform)
- Hook: [`useWfForm`](/api/react-wf#usewfform-options)

:::

## Where to go next

- [Form Input & Validation](/workflows/form-input) — how server-side
  errors flow back into `wf.errors`.
- [Outlets & Resume](/workflows/outlets-resume) — magic-link
  patterns using `initialToken`.
- [Recipes](/workflows/recipes) — end-to-end flows.
