---
framework: vue
counterpart: /api/react-wf
---

# @atscript/vue-wf

Vue 3 client for the HTTP workflow loop. One component (`AsWfForm`) and one composable (`useWfForm`) that round-trip JSON-typed schemas with the server-side workflow runtime (see [`@atscript/moost-wf`](/api/moost-wf)). The server tells the client what to render and when the flow is done; the client renders via `@atscript/vue-form` and ships submissions back.

## Contents

- [Subpath](#subpath)
- [Component — AsWfForm](#component-aswfform)
- [Exposed instance methods](#exposed-instance-methods)
- [Composable — useWfForm](#composable-usewfform)
- [Error resolution](#error-resolution)
- [Types](#types)

## Subpath

```typescript
// barrel
import { AsWfForm, useWfForm } from "@atscript/vue-wf";

// isolated component (for granular bundling)
import AsWfForm from "@atscript/vue-wf/as-wf-form";
```

`AsResolver()` from [`@atscript/ui-styles`](/api/ui-styles) auto-imports `AsWfForm`.

## Component — AsWfForm {#component-aswfform}

Wraps `useWfForm` and `<AsForm>`. Owns the entire workflow lifecycle — start, render, submit, action, error, finished. Slot-customizable for loading / error / finished branches.

### Props

```typescript
interface AsWfFormProps {
  /** HTTP endpoint for the workflow trigger. */
  path: string;
  /** Workflow id to start (e.g. "auth/login"). */
  name: string;
  /**
   * Start data of a new run, sent as `input.formData` (the
   * workflow protocol envelope). The start step reads it with
   * `useWfState().input().formData`, or validated via
   * `useAtscriptWf(Form).resolveInput()` (unknown keys stripped).
   * Not sent with a token: a start that resumes a run goes out without it.
   */
  input?: Record<string, unknown>;
  /**
   * Token transport.
   * - "body"   (default) — token travels inside the JSON envelope.
   * - "cookie" — token rides Set-Cookie / Cookie.
   * - "query"  — token read from the URL (for email magic links).
   */
  tokenTransport?: "body" | "cookie" | "query";
  /** Token parameter name. Default `"wfs"`. */
  tokenName?: string;
  /** Workflow id parameter name. Default `"wfid"`. */
  wfidName?: string;
  /** Additional `RequestInit`, read at each request and merged into the POST. */
  fetchOptions?: RequestInit; // Accept-Language from provideAsLocale is added unless these headers set one
  /** Custom fetch (e.g. for status-code bus hooks). Default `globalThis.fetch`. */
  fetch?: typeof fetch;
  /** Auto-start on mount. Default `true`. */
  autoStart?: boolean;
  /**
   * Pre-existing token to resume from — use when the token lives outside
   * `window.location.search` (Vue Router param, app state). Sent until a
   * request carrying it is answered, or after its value changes.
   */
  initialToken?: string;
  /**
   * `"session"`: keep the run's token in this tab's `sessionStorage`
   * (`{ link, token, pending? }`), so a reload resumes the run while the token stays out
   * of the URL. Saved wins over no link / the same link; a different link
   * starts from itself; a saved run that is dead at the start gives way to the
   * link; removed when the run is over or `expired`; storage errors leave the run in memory and
   * the link in the URL. Cookie transport: stores nothing, only the link is
   * dropped. Off by default; read at setup.
   */
  persistToken?: "session";
  /**
   * `sessionStorage` key for `persistToken`. Default `wf:<page>:<name>`, the page
   * being the Vue Router route pattern with its params filled in except the
   * link's (`/projects/42/setup`, `/invite`), else `location.pathname` — which
   * cannot tell a path-param link apart (set the key there).
   */
  persistTokenKey?: string;
  /**
   * The link (`initialToken`, or the URL's with `tokenTransport: "query"`) is no
   * longer needed — answered, and the run held elsewhere (the saved entry; with
   * cookie transport a successful answer or a `410`). Once per link. Remove it from the URL
   * (`router.replace`). Fires with or without `persistToken`; bound by `@link-used`;
   * a throwing handler is logged in development. Without it, `persistToken` with
   * no Vue Router removes `?<tokenName>=` via `history.replaceState`; with a router
   * the link stays (dev warning).
   */
  onLinkUsed?: () => void;
  /** Type-to-component map for AsForm rendering. */
  types: TAsTypeComponents;
  /** First-validation strategy. */
  firstValidation?: TFormState["firstValidation"];
  /** Custom components map forwarded to AsForm. */
  components?: Record<string, Component>;
  /** Per-form value-help client factory. */
  clientFactory?: ClientFactory;
  /** Forwarded to `<AsForm>`. Suppress the root field's title only (the description still renders). */
  hideRootTitle?: boolean;
  /** Forwarded to `<AsForm>`. Start the form's sections open. */
  defaultOpenSections?: boolean;
  /** Forwarded to `<AsForm>`. Suppress the default submit button. */
  hideSubmit?: boolean;
  /**
   * Forwarded to `<AsWfFinish>`. Your router, for a redirect to a path
   * (`/home`); the browser loads a full address, also one of your own host, and
   * a path it fails for. Pairs with `Client({ navigate })` of `@atscript/db-client`.
   */
  navigate?: (url: string) => void | Promise<void>;
}
```

### Emits

```typescript
{
  finished: (response: unknown) => void;
  error:    (error: WfFormError) => void;
  form:     (def: FormDef, context?: Record<string, unknown>) => void;
  submit:   (data: unknown) => void;
  loading:  (isLoading: boolean) => void;
  // Fired by the default AsWfFinish screen — see Finish Screens.
  dismiss:  () => void;
  action:   (action: WfActionRequest) => void;
  // The token the next request sends changed (`undefined`: none left).
  // Never fires with cookie transport. Rules under useWfForm's `token`.
  token:    (token: string | undefined) => void;
}
```

`@link-used` is not an emit but the `onLinkUsed` prop above, so the same
callback reaches `useWfForm`.

### Slots

| Slot           | Scope                                | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| default        | `{ form, state, actions }`           | Wraps everything below — opt into a fully custom shell. `form` = `{ def, formData, formContext, errors, key }` (`errors`: the server's field errors, `key`: bind as `:key` on your `<AsForm>`, a new schema remounts it), `state` = `{ loading, error, expired, finished, response }`, `actions` = `{ start, restart, submit, retry, action, supportsAction }` — `submit(data)` sends the form value (`form.formData.value`, not the `{ value }` container), `action(name, data?)` fires a workflow action (without `data` a `withData` one sends the step's data, normalized — from a custom body too), `supportsAction(name)` gates it against the current step (see [Exposed instance methods](#exposed-instance-methods)). |
| `wf.loading`   | —                                    | First-load placeholder (only fires before the first FormDef arrives).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `wf.error`     | `{ error, retry, expired, restart }` | Transport / 4xx error. Renders without a form (before the first one, or when a later step failed after taking its data), as a banner above a mounted form, and (with `expired`) instead of the form of an [expired run](/workflows/client#expired-runs). Without a form, the default adds a button: Retry, or Start over once expired.                                                                                                                                                                                                                                                                                                                                                                                         |
| `wf.finished`  | `{ response, payload }`              | Terminal state. `payload` is the typed `WfFinished` envelope. See [Finish Screens](/workflows/finish-screens) for the `wf.finish.*` sub-slots.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `form.header`  | AsForm `slotProps` bag               | Form chrome above the fields.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `form.before`  | AsForm `slotProps` bag               | Above the field tree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `form.after`   | AsForm `slotProps` bag               | Below the field tree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `form.error`   | bag + `message`, `dismiss`           | AsForm's own form-level error banner (distinct from the transport-level `wf.error`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `form.submit`  | bag + `text`                         | Replace the submit button.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `form.footer`  | AsForm `slotProps` bag               | Below the submit row.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `form.loading` | AsForm `slotProps` bag               | Contents of the loading overlay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

The `form.*` slots are forwarded verbatim to the inner `<AsForm>`, so each
carries that component's unified `slotProps` bag — documented once in
[Forms — Slots & the slotProps bag](/forms/customization#slots-the-slotprops-bag).
The `wf.finish.*` sub-slots live on the [Finish Screens](/workflows/finish-screens)
page. For the narrative on every slot (with defaults and examples), see
[Client: AsWfForm](/workflows/client).

### Exposed instance methods

Reach these via a component `ref` (`const form = ref<InstanceType<typeof AsWfForm>>()`). They are mirrored in the `default` slot bag (`actions`, `state.expired`). Lets a host fire a workflow action it renders itself — e.g. a dialog's own _Cancel_ button — without dropping `<AsWfForm>` for the headless [`useWfForm`](#composable-usewfform). See [Calling actions from the client](/workflows/actions#calling-actions-from-the-client) for the pattern.

```typescript
/** Fire the named workflow action. Auto-classifies: a `@wf.action.withData` action sends `data`, or without it the current form payload (normalized, as a submit sends it); a plain `@ui.form.action` action sends none. */
action(name: string, data?: unknown): void;
/** `true` only when the current step's form declares that action id (`@ui.form.action` id ∪ `@wf.action.withData` value). Gate the host affordance on this — firing an undeclared action is rejected server-side. */
supportsAction(name: string): boolean;
/** The run is dead (a `410`): the Start over screen shows. */
expired: boolean;
/** Start over without a page reload, see `useWfForm`. */
restart(input?: Record<string, unknown>): Promise<void>;
```

### Example

```vue
<script setup lang="ts">
import { useRouter } from "vue-router";
import { AsWfForm, type WfFormError } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
const router = useRouter();

function onError(error: WfFormError) {
  console.warn(error.status, error.message);
}
</script>

<template>
  <AsWfForm
    path="/api/auth/flow"
    name="auth/login"
    :types="types"
    @finished="router.push('/')"
    @error="onError"
  >
    <template #wf.finished="{ payload }">
      <p>{{ payload?.message?.text ?? "You are signed in." }}</p>
    </template>
  </AsWfForm>
</template>
```

## Composable — useWfForm {#composable-usewfform}

The HTTP loop without the renderer. Call it from a custom component when you want fully bespoke chrome but the same round-trip semantics.

```typescript
function useWfForm(options: UseWfFormOptions): UseWfFormReturn;
```

### `UseWfFormOptions`

```typescript
interface UseWfFormOptions {
  path: string;
  name: string;
  input?: Record<string, unknown>; // start data of a new run; not sent when a run is resumed
  tokenTransport?: "body" | "cookie" | "query";
  tokenName?: string;
  wfidName?: string;
  fetchOptions?: RequestInit; // Accept-Language from provideAsLocale is added unless these headers set one
  fetch?: typeof fetch;
  autoStart?: boolean;
  initialToken?: string;
  persistToken?: "session"; // see the AsWfForm prop
  persistTokenKey?: string;
  onLinkUsed?: () => void;
}
```

### `UseWfFormReturn`

```typescript
interface UseWfFormReturn {
  /** Current form schema. `null` when there is no inputRequired pause. */
  formDef: ShallowRef<FormDef | null>;
  /** Reactive form data container `{ value: domainData }`. Null between pauses. */
  formData: ShallowRef<Record<string, unknown> | null>;
  /** Whitelisted server context (`@wf.context.pass`). */
  formContext: ShallowRef<Record<string, unknown>>;
  /** Server-supplied field errors. */
  errors: ShallowRef<Record<string, string>>;
  /**
   * Incremented on every schema change, but not when the same form comes back
   * with errors in another language — use as `:key` on `<AsForm>` for clean remounts.
   */
  formKey: Ref<number>;
  loading: Ref<boolean>;
  finished: Ref<boolean>;
  response: ShallowRef<unknown>;
  error: ShallowRef<unknown>;
  /**
   * The run is dead: a `410` with no token to go on with (or `400 WF_MISSING` on
   * a submit or an action). Token, saved entry and form are gone, `error` holds
   * the answer, and `submit` and the actions send nothing until `restart()`.
   * A plain error instead for the first `410` after a request with the same token
   * that got no answer.
   */
  expired: Ref<boolean>;
  /**
   * The state token the next request sends: the start token (`initialToken`,
   * or the URL's with `tokenTransport: "query"`), then each answer's `wfs`,
   * refused answers included. `undefined` once the run is over
   * for this client: a finish, an outlet pause whose answer carries no `wfs`,
   * or `expired`.
   * Always `undefined` with cookie transport.
   */
  token: Readonly<Ref<string | undefined>>;

  /**
   * Begin the workflow, or resume: from the start token until it is answered, else the current token.
   * `input` goes out with a new run only.
   */
  start: (input?: Record<string, unknown>) => Promise<void>;
  /**
   * Start over without a page reload: with the link, unless it has itself been
   * answered with a `410`, else as a new run. Only the new run gets `input`, by
   * default the `input` option.
   * A call while a restart is under way joins it (a different `input` is ignored).
   */
  restart: (input?: Record<string, unknown>) => Promise<void>;
  /** Submit the current form payload. */
  submit: (data: unknown) => Promise<void>;
  /** Dispatch a stateless action (no form payload). */
  action: (name: string) => Promise<void>;
  /** Dispatch an action that ships partial form data. */
  actionWithData: (name: string, data: unknown) => Promise<void>;
  /**
   * Whether the current step's form declares the action (`@ui.form.action` id
   * or `@wf.action.withData` value) — `false` with no form.
   */
  supportsAction: (name: string) => boolean;
  /**
   * Fire a declared action the way `<AsWfForm>` does: a
   * `@wf.action.withData` one sends `data` (the form's, as `<AsForm>`'s
   * `action` event carries it) — without `data`, what `<AsForm>`'s own button
   * sends: the step's `formData`, normalized as a submit sends it; any other
   * its name alone.
   */
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  /** Re-issue the last request; `restart()` once `expired`. */
  retry: () => Promise<void>;
}
```

### Behaviour notes

- **Outlet pauses** (`{ sent: true }` / `{ outlet: 'email' }`) are treated as `finished` — the current client's role is done; someone else resumes via the token.
- **Re-validation** is detected by hashing the `inputRequired.payload`. Identical schemas keep the same FormDef and `formData` reference; the same form sent back with errors in another language, after a locale switch, gets a new FormDef and keeps `formData`; new schemas force a remount via `formKey` and start with a new form's values, `@ui.form.fn.value` reading the step's context (see [Prefill an editable field from context](/workflows/context#prefill-an-editable-field-from-context)).
- **AbortController** is created per request and cancelled when a newer request starts or the component unmounts — no race conditions during quick action chains.
- **`initialToken`** takes precedence over `tokenTransport: "query"` auto-detection so Router-level params win over query strings.
- **`token`** starts as the start token, so watching it (or `@token`) reports only the changes the run makes: `undefined` after a finish or an out-of-band pause, the handed-over token after an in-band pause that carries a `wfs`. See [Keeping the current token across reloads](/workflows/outlets-resume#keeping-the-current-token-across-reloads) for the full table.
- **`expired`** and **`restart()`**: see [Expired runs](/workflows/client#expired-runs) for what ends a run and what a restart sends in each transport.
- **`start()`** sends the start token until a request carrying it is answered, or after `initialToken` changes value; otherwise the current token. Mid-run it resumes the current pause; once the run is over it begins a new run. `input` goes out only without a token; to answer the waiting step from code, await `start()`, then call `submit(data)`. With cookie transport the browser still sends the run's cookie until the server clears it. See [What `start()` sends](/workflows/client#what-start-sends).

### Custom-shell example

```vue
<script setup lang="ts">
import { useWfForm, type WfFormError } from "@atscript/vue-wf";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";

const wf = useWfForm({ path: "/api/auth/flow", name: "auth/login" });
const types = createDefaultTypes();

function onSubmit(data: unknown) {
  wf.submit(data);
}
</script>

<template>
  <div v-if="wf.loading.value && !wf.formDef.value">Loading…</div>
  <p v-else-if="wf.finished.value">Done.</p>
  <p v-else-if="wf.expired.value" role="alert">
    This session has expired. <button @click="wf.restart()">Start over</button>
  </p>
  <p v-else-if="wf.error.value && !wf.formDef.value" role="alert">
    {{ (wf.error.value as WfFormError).message }}
    <button @click="wf.retry()">Try again</button>
  </p>
  <template v-else-if="wf.formDef.value && wf.formData.value">
    <p v-if="wf.error.value" role="alert">{{ (wf.error.value as WfFormError).message }}</p>
    <AsForm
      :key="wf.formKey.value"
      :def="wf.formDef.value"
      :form-data="wf.formData.value"
      :form-context="wf.formContext.value"
      :errors="wf.errors.value"
      :types="types"
      @submit="onSubmit"
      @action="wf.dispatchAction"
      @unsupported-action="wf.dispatchAction"
    />
  </template>
</template>
```

To keep keyboard focus across round-trips, pass `:loading` and wrap the keyed `<AsForm>` in an element given to [`useAsBusyFocus`](/api/vue-form-controls#useasbusyfocus-root-busy) — see [Keyboard focus](/workflows/client#keyboard-focus).

## Error resolution

When a request returns a non-2xx response, `error.value` (and the `error` event) is a `WfFormError`:

```ts
interface WfFormError {
  message: string; // resolved as below
  status?: number; // HTTP status; absent for a network error
  code?: string; // the body's `code`, when it is a string
  body?: unknown; // the parsed JSON body, when there is one
}
```

Branch on `code` (and read `body.params`) for a step's own refusals instead of matching the message text. A `200` answer carrying `{ error }` becomes the same shape: a string is the `message`; an object keeps its `message` / `status` / `code` and is the `body`. The message is resolved from the response body in this priority order:

1. `body.message` — the human-readable application intent. This is what `HttpError(status, message)` ships as `body.message` across the Wooks/Moost stack.
2. `body.error` — fallback when `message` is absent. Workflow-trigger refusals are `HttpError` bodies with the text in `message` and a `code` (`WF_EXPIRED`, `WF_FORBIDDEN`, …), so clause 1 picks them up.
3. A friendly message keyed off the HTTP status code — used when the body is missing, empty, or has neither field. Examples:
   - `401` → "You need to sign in to continue."
   - `403` → "You don't have permission to do that."
   - `410` → "This session has expired. Please start over."
   - `429` → "Too many requests. Please wait a moment and try again."
   - Unmapped 4xx → "Something went wrong with that request. Please try again."
   - Any 5xx → "Something went wrong on our end. Please try again in a moment."

`message` wins over `error` because, in a wooksjs `HttpError` envelope, `error` carries the HTTP reason phrase mechanically derived from the status (`"Forbidden"`, `"Conflict"`), while `message` carries the application's intended user-facing copy.

`error.value.status` is the HTTP status code regardless of which clause supplied the message. Network failures (no response, non-`AbortError` exceptions) surface as `{ message }` with no `status` field.

## Types

`UseWfFormOptions`, `UseWfFormReturn` and `WfFormError` are exported from the package root. Re-export `FormDef` / `TAsTypeComponents` / `ClientFactory` from their owning packages — `@atscript/vue-wf` only re-exports its own surface.

## Cross-links

- [Workflows — Overview](/workflows/)
- [Workflows — Hello World](/workflows/hello-world)
- [Workflows — Server Authoring](/workflows/server-authoring)
- [Workflows — Form Input](/workflows/form-input)
- [Workflows — Actions](/workflows/actions), [Context Passing](/workflows/context)
- [Workflows — Outlets & Resume](/workflows/outlets-resume), [State Persistence](/workflows/state-persistence)
- [Workflows — AsWfForm](/workflows/client), [Recipes](/workflows/recipes)
- [@atscript/moost-wf](/api/moost-wf) — server runtime
- [@atscript/vue-form](/api/vue-form) — underlying form renderer
