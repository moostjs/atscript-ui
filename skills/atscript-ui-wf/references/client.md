# client

`<AsWfForm>` props/emits/slots, `useWfForm()` composable, custom auth fetch, resume from URL.

## Contents

- [<AsWfForm> props](#aswfform-props)
- [Emits](#emits)
- [Slots](#slots)
- [useWfForm(options) composable](#usewfformoptions-composable)
- [UseWfFormOptions](#usewfformoptions)
- [Error message resolution](#error-message-resolution)
- [Expired runs](#expired-runs)
- [Auth — custom fetch override](#auth--custom-fetch-override)
- [Same-form re-validation behavior](#same-form-re-validation-behavior)
- [AbortController behavior](#abortcontroller-behavior)
- [Custom shell pattern](#custom-shell-pattern)
- [Recipe — minimal mount with custom slots](#recipe--minimal-mount-with-custom-slots)
- [Recipe — resume from URL parameter](#recipe--resume-from-url-parameter)
- [SSR considerations](#ssr-considerations)

## <AsWfForm> props

| Prop                  | Type                                     | Default              | Purpose                                                                                                                                                                                                                                         |
| --------------------- | ---------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`                | `string`                                 | (required)           | HTTP endpoint for the workflow trigger (e.g. `/api/wf/trigger`)                                                                                                                                                                                 |
| `name`                | `string`                                 | (required)           | Workflow id (`wfid`) to start (e.g. `'auth/login'`)                                                                                                                                                                                             |
| `input`               | `Record<string, unknown>`                | `undefined`          | Start data of a new run — sent as `input.formData` (protocol envelope), only with a start that has no token ([Start data](#start-data)); server reads `useWfState().input().formData` or `useAtscriptWf(Form).resolveInput()`. Never unwrapped. |
| `tokenTransport`      | `'body' \| 'cookie' \| 'query'`          | `'body'`             | Where to read / write the state token                                                                                                                                                                                                           |
| `tokenName`           | `string`                                 | `'wfs'`              | Token field name in JSON body / URL query                                                                                                                                                                                                       |
| `wfidName`            | `string`                                 | `'wfid'`             | Workflow-id field name in the JSON body                                                                                                                                                                                                         |
| `fetchOptions`        | `RequestInit`                            | `{}`                 | `fetch` options (headers, credentials, etc.), read and merged at each request                                                                                                                                                                   |
| `fetch`               | `typeof fetch`                           | `globalThis.fetch`   | Override `fetch` itself — for auth wrappers / status bus                                                                                                                                                                                        |
| `autoStart`           | `boolean`                                | `true`               | Auto-call `start(input)` on mount                                                                                                                                                                                                               |
| `initialToken`        | `string`                                 | `undefined`          | Pre-existing state token (resume). Takes precedence over `tokenTransport: 'query'` auto-detection                                                                                                                                               |
| `types`               | `TAsTypeComponents`                      | (required)           | Type-to-component map for `AsForm` rendering (use `createDefaultTypes()` from `@atscript/vue-form`)                                                                                                                                             |
| `firstValidation`     | `TFormState['firstValidation']`          | undefined            | First-validation strategy forwarded to `AsForm` (see `atscript-ui-forms` skill)                                                                                                                                                                 |
| `components`          | `Record<string, Component>`              | undefined            | Custom components map forwarded to `AsForm`                                                                                                                                                                                                     |
| `clientFactory`       | `ClientFactory`                          | undefined            | Per-form FK value-help client factory forwarded to `AsForm`                                                                                                                                                                                     |
| `hideRootTitle`       | `boolean`                                | `false`              | Forwarded to the inner `AsForm` — suppress the root field's `@meta.label` heading (title only; description still renders)                                                                                                                       |
| `defaultOpenSections` | `boolean`                                | `false`              | Forwarded to the inner `AsForm` — start its sections open                                                                                                                                                                                       |
| `hideSubmit`          | `boolean`                                | `false`              | Forwarded to the inner `AsForm` — suppress the default submit button                                                                                                                                                                            |
| `navigate`            | `(url: string) => void \| Promise<void>` | undefined            | Your router, for finish-screen redirects to a path; a full address, own host included → `window.location.assign`. See [finish-screens.md](finish-screens.md). Matches `Client({ navigate })` of `@atscript/db-client`                           |
| `persistToken`        | `'session'`                              | `undefined` (off)    | keep the run's token in this tab's `sessionStorage` (`{ link, token }`) across reloads, never in the URL. Rules: [outlets.md → Follow the token across reloads](outlets.md#follow-the-token-across-reloads)                                     |
| `persistTokenKey`     | `string`                                 | `'wf:<page>:<name>'` | storage key for `persistToken` (page = route pattern with params filled in except the link's, else pathname — set the key there for path-param links) — set it for two runs of one workflow on a page                                           |
| `onLinkUsed`          | `() => void`                             | undefined            | the link is no longer needed (answered + held by the saved entry / cookie) — remove it from the URL (`router.replace`). Bound by `@link-used`; with or without `persistToken`                                                                   |

`path`, `name`, `types` are the only required props.

## Emits

| Event       | Signature                                                             | Fires when                                                                                                                                                                                                              |
| ----------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `finished`  | `(response: unknown) => void`                                         | flow completes (`{ finished: true, ... }`) OR outlet pause (`{ sent: true }` / `{ outlet: '...' }`)                                                                                                                     |
| `error`     | `(error: WfFormError) => void` — `{ message, status?, code?, body? }` | network failure, non-2xx response, or `{ error: {...} }` body (see [Error message resolution](#error-message-resolution)); branch on `code` for a step's own refusals                                                   |
| `form`      | `(def: FormDef, context?: Record<string, unknown>) => void`           | each time the rendered form / context changes (initial render, schema swap, re-validation)                                                                                                                              |
| `submit`    | `(data: unknown) => void`                                             | user submitted the form (fires **before** the HTTP request is sent)                                                                                                                                                     |
| `loading`   | `(isLoading: boolean) => void`                                        | request lifecycle — `true` on send, `false` on response/error                                                                                                                                                           |
| `token`     | `(token: string \| undefined) => void`                                | the token the next request sends changed; `undefined` = run over. Not for the start token, never with cookie transport — see [outlets.md → Follow the token across reloads](outlets.md#follow-the-token-across-reloads) |
| `link-used` | `() => void` — the `onLinkUsed` prop                                  | once the link is no longer needed (answered + held elsewhere; [outlets.md](outlets.md#follow-the-token-across-reloads) rule 4) — drop it from the URL with your router                                                  |

Side-effects are wired internally via watchers that translate composable refs to emits.

## Slots

All slots are typed via slot props.

### Default slot — full custom shell

```vue
<AsWfForm v-slot="{ form, state, actions }" path="..." name="..." :types>
  <!-- form: { def, formData, formContext, errors, key } -->
  <!-- state: { loading, error, expired, finished, response } -->
  <!-- actions: { start, restart, submit, retry, action, supportsAction } -->
  <pre>{{ form.formContext }}</pre>
</AsWfForm>
```

| Slot prop | Shape                                                                                                                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `form`    | `{ def: FormDef \| null, formData: Record<string, unknown> \| null, formContext: Record<string, unknown>, errors: Record<string, string>, key: number }` — `errors` (server field errors → `<AsForm :errors>`), `key` (→ `<AsForm :key>`, remount on a new schema) |
| `state`   | `{ loading: boolean, error: unknown, expired: boolean, finished: boolean, response: unknown }`                                                                                                                                                                     |
| `actions` | `{ start: (input?) => Promise<void>, restart: (input?) => Promise<void>, submit: (data) => void, retry: () => Promise<void>, action: (name, data?) => void, supportsAction: (name) => boolean }`                                                                   |

When you supply the default slot's contents, you take over the entire layout. A custom body renders its own `<AsForm :key="form.key" :def="form.def" :form-data="form.formData" :form-context="form.formContext" :errors="form.errors" @submit="actions.submit" @action="actions.action" @unsupported-action="actions.action">`; a button in its slots fires an action with the AsForm slot's `action(name)`. The component still ships the named slots below for the standard layout — opt-in by **omitting** the default slot.

### Host-fired actions

A host can fire a workflow action it renders itself (e.g. a dialog's own Cancel button) via a component `ref` or the default-slot `actions` bag.

| Member                 | Rule                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action(name, data?)`  | Fires the named action. Auto-classifies — a `@wf.action.withData` action ships the current form payload (normalized; from a custom default-slot body too), a plain `@ui.form.action` action ships none. Host need not know which.                                                                                                   |
| `supportsAction(name)` | `true` only when the **current** step's form declares that action id. **Gate the host affordance on this** — keyed on the declared action id (`@ui.form.action` id ∪ `@wf.action.withData` value), **NOT** the field name (field is typically `cancelAction`, id is `cancel`); firing an undeclared action is rejected server-side. |

```vue
<script setup lang="ts">
import { ref } from "vue";
import { AsWfForm } from "@atscript/vue-wf";
const form = ref<InstanceType<typeof AsWfForm>>();
</script>

<template>
  <AsWfForm ref="form" path="/wf/trigger" name="auth/mfa" :types />
  <button v-if="form?.supportsAction('cancel')" @click="form.action('cancel')">Cancel</button>
</template>
```

Full pattern (hidden built-in button, server-side cleanup payoff): [../../atscript-ui-wf docs → from a host](https://ui.atscript.dev/workflows/actions#from-a-host-around-aswfform).

### Workflow lifecycle slots

| Slot          | Slot props                                                                                                                               | When                                                                                                                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wf.loading`  | (none)                                                                                                                                   | initial load (no form yet) — default fallback renders an `as-form-overlay` spinner inside a `min-h-[100px]` wrapper, matching the overlay shown between subsequent round-trips. Override only to swap in a custom indicator.                                                                              |
| `wf.error`    | `{ error, retry, expired, restart }`                                                                                                     | transport error — renders without a form (before the first one, or a later step failed: `resendInput: false`), as a banner above a mounted form when a round-trip fails, and instead of the form of an [expired run](#expired-runs). (Field-level validation errors render inline on the form, not here.) |
| `wf.finished` | `{ response, payload }` — `payload: WfFinished \| null` is the typed envelope; `response` is the same data untyped, kept for back-compat | flow finished. Default renders `<AsWfFinish :payload>` — override to opt out and render fully custom.                                                                                                                                                                                                     |

```vue
<AsWfForm ...>
  <template #wf.loading>
    <Spinner />
  </template>
  <template #wf.error="{ error, retry }">
    <ErrorBanner :error="error" />
    <button @click="retry">Try again</button>
  </template>
  <template #wf.finished="{ payload }">
    <SuccessPanel :envelope="payload" />
  </template>
</AsWfForm>
```

### Form-level slots — forwarded to inner AsForm

These pass through to the `AsForm` component and carry the same **slot-props bag** (`title`, `data`, `errors`, `submit`, `submitText`, …) documented in [atscript-ui-forms customization.md → AsForm slot-props bag](../../atscript-ui-forms/references/customization.md#asform-slot-props-bag). The vue-wf wrapper adds `loading` to each slot prop.

| Slot          | Slot props (added)                       | Purpose                                                  |
| ------------- | ---------------------------------------- | -------------------------------------------------------- |
| `form.header` | `loading: boolean` + AsForm header props | above the form fields                                    |
| `form.before` | `loading` + AsForm before props          | between header and fields                                |
| `form.after`  | `loading` + AsForm after props           | between fields and submit                                |
| `form.submit` | `loading` + `disabled`, `text`, …        | replace the submit button entirely                       |
| `form.footer` | `loading` + AsForm footer props          | below the submit row                                     |
| `form.error`  | `{ error, retry }`                       | inline error inside the form (after a form has rendered) |

```vue
<AsWfForm ...>
  <template #form.submit="{ text, disabled, loading }">
    <button :disabled="disabled || loading" class="my-btn">
      <Spinner v-if="loading" /> {{ text }}
    </button>
  </template>
</AsWfForm>
```

### Style overrides

The form chrome and finish screen emit only `as-*` shortcuts. Restyle a built-in hook (e.g. `as-wf-finish-*`, `as-form-*`) exactly as for a plain form — the override mechanics (append-not-replace merge, `!`-important, single-variant-key) live once in [atscript-ui-styles shortcuts.md → Overriding a built-in shortcut](../../atscript-ui-styles/references/shortcuts.md#overriding-a-built-in-shortcut).

## useWfForm(options) composable

Return shape:

```typescript
interface UseWfFormReturn {
  formDef: ShallowRef<FormDef | null>;
  formData: ShallowRef<Record<string, unknown> | null>;
  formContext: ShallowRef<Record<string, unknown>>;
  errors: ShallowRef<Record<string, string>>;
  /** Increments each time the form schema changes (not for the same form sent back with errors in another language) — use as :key on AsForm to force remount. */
  formKey: Ref<number>;
  loading: Ref<boolean>;
  finished: Ref<boolean>;
  response: ShallowRef<unknown>;
  error: ShallowRef<unknown>;
  expired: Ref<boolean>; // the run is dead (410) — see Expired runs
  token: Readonly<Ref<string | undefined>>; // what @token emits
  start: (input?: Record<string, unknown>) => Promise<void>;
  restart: (input?: Record<string, unknown>) => Promise<void>;
  submit: (data: unknown) => Promise<void>;
  action: (name: string) => Promise<void>;
  actionWithData: (name: string, data: unknown) => Promise<void>;
  supportsAction: (name: string) => boolean;
  dispatchAction: (name: string, data?: unknown) => Promise<void>;
  retry: () => Promise<void>;
}
```

| Method                        | Sends                                       | Purpose                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `start(input?)`               | `{ wfid, wfs }` or `{ wfid, input? }`       | start, or resume: `wfs` = start token until a request carrying it is answered (or `initialToken` changed), else the current token — mid-run resumes the pause, run over → new run; `input` only without a token ([Start data](#start-data)) (cookie transport: the run's cookie, until the server clears it) |
| `restart(input?)`             | `{ wfid, wfs: link }` or `{ wfid, input? }` | start over without a reload — see [Expired runs](#expired-runs)                                                                                                                                                                                                                                              |
| `submit(data)`                | `{ wfs, input: { formData } }`              | submit the current form                                                                                                                                                                                                                                                                                      |
| `action(name)`                | `{ wfs, input: { action } }`                | dispatch a plain action (no data)                                                                                                                                                                                                                                                                            |
| `actionWithData(name, data)`  | `{ wfs, input: { action, formData } }`      | dispatch a `@wf.action.withData` action                                                                                                                                                                                                                                                                      |
| `supportsAction(name)`        | —                                           | the current step's form declares the action (`@ui.form.action` id / `@wf.action.withData` value); `false` with no form                                                                                                                                                                                       |
| `dispatchAction(name, data?)` | `actionWithData` or `action`                | routed as declared (`getDeclaredFormAction(def, name)`) — a `@wf.action.withData` action sends `data`, without it the step's `formData` normalized; any other its name. Bind `<AsForm @action>` / `@unsupported-action` to it in a custom shell (binding `wf.action` drops a `withData` action's data)       |
| `retry()`                     | last request body                           | replay the last failed request; once `expired`: `restart()`                                                                                                                                                                                                                                                  |

### Start data

- `input` (option, `start(input)`, `restart(input)`) = start data of a NEW run. A request with `wfid` and a token (`initialToken`, `?wfs=`, a saved run, mid-run `start(input)`, `retry()` of such a start) goes out without it. One exception: `retry()` right after a new run's first step failed (an error + token, no form) sends it again.
- A step that fails without a form (`StepRetriableError(error, errorList?)`) answers `{ error, errorList, resendInput, wfs }`. `resendInput: false` = a later step failed, an earlier one used the data → `retry()` of a start, submit or action sends the token alone, and the form of the step that is done goes (`formDef` `null` + `error` → message + Retry; a custom shell must show `error` without a form too); `true` / absent → it sends the data again.
- `persistToken`: a saved run goes on even if `input` has changed → a run per value (e.g. per plan) needs the value in `persistTokenKey`.
- Why: the server takes `input.formData` of a request with a token as the answer to the step that waits. A value from the address bar (`/login?plan=x` → `:input="{ plan }"`) must never answer a step, e.g. approve a consent form.
- Cookie transport: the form can't see whether the cookie holds a run → a start without a link always sends `input`; the server drops it when it resumes the run.
- The FIRST step of a new run gets `input` as if the user had submitted it (every transport) → that step validates it, and a value from the address bar must not decide anything there. To prefill a form with it: a first step that only copies it into the context, passed on with `@wf.context.pass`.
- Answer the waiting step of a resumed run from code, with values the app knows to be right:

```ts
await wf.start();
if (wf.formDef.value) await wf.submit({ code }); // React: wf.getState().formDef
```

### State refs

| Ref           | Type                                          | Replaced when                                                                                                                                                            |
| ------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `formDef`     | `ShallowRef<FormDef \| null>`                 | new payload arrives (different schema) — `null` on finished/outlet                                                                                                       |
| `formData`    | `ShallowRef<Record<string, unknown> \| null>` | new payload arrives — `null` on finished/outlet                                                                                                                          |
| `formContext` | `ShallowRef<Record<string, unknown>>`         | every response (with `errors` stripped)                                                                                                                                  |
| `errors`      | `ShallowRef<Record<string, string>>`          | every response (server-side validation errors, keyed by field path)                                                                                                      |
| `loading`     | `Ref<boolean>`                                | request lifecycle                                                                                                                                                        |
| `finished`    | `Ref<boolean>`                                | flow finished OR outlet pause                                                                                                                                            |
| `response`    | `ShallowRef<unknown>`                         | finished body                                                                                                                                                            |
| `error`       | `ShallowRef<unknown>`                         | error body or network failure                                                                                                                                            |
| `token`       | `Readonly<Ref<string \| undefined>>`          | the token the next request sends: start token, then each answer's `wfs`; `undefined` at run end / cookie transport ([rules](outlets.md#follow-the-token-across-reloads)) |
| `formKey`     | `Ref<number>`                                 | bumps when payload changes — bind to `:key` on rendered form to force remount                                                                                            |

`AsWfForm` already binds `formKey` to its inner `AsForm`. When building a custom shell, do the same.

## UseWfFormOptions

```typescript
interface UseWfFormOptions {
  path: string;
  name: string;
  input?: Record<string, unknown>;
  tokenTransport?: "body" | "cookie" | "query";
  tokenName?: string; // default "wfs"
  wfidName?: string; // default "wfid"
  fetchOptions?: RequestInit;
  fetch?: typeof fetch;
  autoStart?: boolean; // default true
  initialToken?: string;
  persistToken?: "session"; // off by default
  persistTokenKey?: string; // default `wf:<page>:<name>`
  onLinkUsed?: () => void; // `@link-used` on <AsWfForm>
}
```

Options mirror `<AsWfForm>` props (minus rendering-related `types`, `firstValidation`, `components`, `clientFactory`).

## Error message resolution

On a non-2xx response the composable sets `error.value` to `{ message, status, code?, body? }` (`code` = the body's string `code`, `body` = the parsed JSON). A 200 answer with `{ error }` is normalized the same way (string → `message`; object → `message`/`status`/`code` + `body`). The message is resolved from the JSON body in this order:

1. `body.message` — application intent. Wooksjs `HttpError(status, message)` puts the user-facing copy here.
2. `body.error` — fallback for a body that carries its text in a string `error` field (`{ error: "…" }`). Workflow trigger refusals are `HttpError` bodies — text in `message`, plus `code` (`WF_EXPIRED` 410, `WF_FORBIDDEN` 403, …) — so clause 1 reads them.
3. Friendly status-keyed default (e.g. `410` → "This session has expired. Please start over.", `403` → "You don't have permission to do that."). Unmapped 4xx fall through to a generic 4xx string; any 5xx collapses to a generic "try again" string.

`message` wins over `error` because in a wooksjs `HttpError` envelope `error` carries the HTTP reason phrase (`"Forbidden"`, `"Conflict"`) while `message` carries the backend's user-facing copy.

`error.value.status` is the HTTP status code regardless of which clause supplied the message. Network failures (no response, non-`AbortError` exceptions) surface as `{ message }` with no `status` field.

## Expired runs

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | A `410` answer with no token under `tokenName` = the run is dead: `expired` true, `formDef` / `formData` `null`, token + `persistToken` entry dropped, `error` keeps message / status / code, `submit` / actions send nothing. A `410` that carries a token keeps the run alive.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2   | Also dead: `400 WF_MISSING` on a submit / action (no token reached the server — cookie transport, run finished in another tab). `403` / `404` / `409` never end a run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 3   | `<AsWfForm>` shows the message (`role="alert"`) + a Start over button (`UI_WF_START_OVER`) via slot `#wf.error` (`{ error, retry, expired, restart }`). `@error` fires once, `@token` with `undefined`. Exposed on the `ref` too: `expired`, `restart`.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4   | `restart(input = options.input)` sends the link (current `initialToken` / URL's, else the one the run started from, even after it left the URL) unless that link was itself answered `410`; else no token → new run, the only one that gets `input`. Once expired, `retry()` and `start()` = `restart()`. An event passed as `input` (`@click="restart"`) is ignored; a call while a restart is under way joins it (different `input` / changed link ignored). Automatic restart: react to `expired`, not to status 410; called right in an `expired` watcher / `@error` it ends after the link + one new run; from a deferred handler (after `await`, timer) it sends one request per 410 → count attempts. |
| 5   | A saved run (`persistToken`) found dead by `start()` → the link is sent once automatically, no error in between; a dead link ends in `expired`, no loop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 6   | Cookie transport: the server ignores a dead cookie on a start → `restart()` gets a new run; a cookie holding a live run (another tab) → joins it. A `410` thrown by your own step / `beforeResume` must clear the cookie, else the restart hits the same refusal.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 7   | Page useless without its link (invite): hide the button — `<button v-if="!expired" @click="retry">`. Custom shell: render `wf.expired` before the form branch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 8   | First `410` after a request with the same token that got **no answer** (aborted by a newer request, reload, network error) = plain error: form, token, entry, link stay; user sends again; the next `410` = expired. Why: the trigger takes the handle out of the store on arrival and puts it back after the step, also when the client stopped waiting. Across a reload only with `persistToken` in body / query transport (entry has `pending: true`); cookie transport stores nothing.                                                                                                                                                                                                                   |
| 9   | Custom default slot "form if `form.def`, else spinner" needs a `state.expired` / `state.error` branch — else it spins forever. Default UI: an error without a form shows the message + Retry (`UI_RETRY`) or Start over.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Auth — custom fetch override

For Bearer tokens and other auth schemes, supply a custom `fetch`:

```typescript
import type { UseWfFormOptions } from "@atscript/vue-wf";

function authedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const token = getAuthToken();
  const headers = new Headers(init?.headers ?? {});
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}
```

```vue
<AsWfForm :fetch="authedFetch" path="/api/wf/trigger" name="auth/login" :types />
```

The override receives the **fully-built** `RequestInit` (method, body, signal, etc. all set). Don't strip those — merge.

Use cases for `fetch` override beyond auth:

- Status-code bus — emit on `on401` / `on410` for app-wide expiry banners.
- Distributed tracing — inject trace headers.
- Mocking in tests — feed canned responses without spinning up a server.

For static header sets (no per-request logic), `fetchOptions: { headers: {...}, credentials: 'include' }` is simpler.

**Language.** Every request carries `Accept-Language` = the `provideAsLocale` locale (none without a provider; an `Accept-Language` in `fetchOptions.headers`, any case, wins). A form schema's `$i18n` (`inputRequired.payload.$i18n`) merges into the app's texts for the locale the request was sent in; refused-request status texts read them, else English. A locale switch applies on the next round-trip — no re-request. No `locale` option on `useWfForm`. See the atscript-ui skill's `i18n.md`.

## Same-form re-validation behavior

Client compares `JSON.stringify(ir.payload)` between successive responses. Four outcomes:

| Comparison                                     | Effect                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| Same payload (re-validation)                   | preserve `formData`, render new `errors`, `formKey` unchanged             |
| Different payload (new step)                   | rebuild `formDef`, fresh `formData`, **bump `formKey`** → AsForm remounts |
| Same form with errors, in another language     | rebuild `formDef`, preserve `formData`, `formKey` unchanged               |
| No `inputRequired` (finished / outlet / error) | `formDef = null`, `formData = null`                                       |

Why: when the server rejects a submit and re-sends the same form, the user's typed values must stay on screen. The deep-equality check on the serialized payload is the trigger.

Caveat: re-validating with a payload that differs only in `@wf.context.pass` keys still counts as "different" — because `serializeFormSchema` strips those before sending. Wire identity holds for the same form-type identity.

## AbortController behavior

`useWfForm` keeps one `AbortController` per round-trip:

- Each `post()` aborts the previous in-flight controller before starting a new one — except with cookie transport, where `start()` (and a `retry()` of a start) **waits** for the in-flight request to settle: a start sends `{ wfid }` + the cookie, a cookie consumed by the in-flight request reads as no token → the server would fork a second run (aborting the fetch doesn't stop the server).
- Unmount aborts, unless another form with the same start mounts in the same tick (another `key`, `v-if`/`v-else`, a route swap): one request goes out for both, the new form shows the answer. "The same start": a start / resume with a token (or cookie transport and the same `fetch` function) with equal `path`, headers, token, `name` (cookie transport: `input`, too). A start without a token, after the answer, or later than the unmount sends its own. Submits and actions are never shared.
- `AbortError` from `fetch` is silently swallowed (not surfaced as `error`).

Implication: user typing fast and triple-submitting → only the last request actually runs to completion; earlier ones abort silently.

## Custom shell pattern

When the default `AsWfForm` layout is too rigid (custom progress bar, multi-flow stepper, embedded sub-flows), drive a custom shell with `useWfForm`:

```vue
<script setup lang="ts">
import { ref } from "vue";
import { useWfForm } from "@atscript/vue-wf";
import { AsForm, createDefaultTypes, useAsBusyFocus } from "@atscript/vue-form";

const props = defineProps<{ path: string; name: string }>();
const types = createDefaultTypes();
const wf = useWfForm({ path: props.path, name: props.name });
const stepEl = ref<HTMLElement>();
useAsBusyFocus(
  () => stepEl.value,
  () => wf.loading.value,
);
</script>

<template>
  <div class="my-wf-shell">
    <ProgressBar :step="..." />

    <Spinner v-if="wf.loading.value && !wf.formDef.value" />

    <FinishedPanel v-else-if="wf.finished.value" :response="wf.response.value" />

    <ExpiredPanel v-else-if="wf.expired.value" :error="wf.error.value" @restart="wf.restart()" />

    <div v-else-if="wf.formDef.value && wf.formData.value" ref="stepEl">
      <AsForm
        :key="wf.formKey.value"
        :def="wf.formDef.value"
        :form-data="wf.formData.value"
        :types
        :errors="wf.errors.value"
        :form-context="wf.formContext.value"
        :loading="wf.loading.value"
        @submit="wf.submit"
        @action="wf.dispatchAction"
        @unsupported-action="wf.dispatchAction"
      />
    </div>

    <ErrorBanner
      v-if="wf.error.value && !wf.expired.value"
      :error="wf.error.value"
      @retry="wf.retry"
    />
  </div>
</template>
```

Things `AsWfForm` does for you that you must replicate in a custom shell:

- Bind `:key="wf.formKey.value"` on `AsForm` — without this, same-form re-validation will **not** preserve user input (the diff still bumps the key on schema change; you must wire that to remount).
- Route actions: bind `<AsForm @action>` / `@unsupported-action` to `wf.dispatchAction` — it sends a `@wf.action.withData` action with its data and a plain one without. Its gate: `getDeclaredFormAction(def, id)` from `@atscript/ui` (`{ id, withData } | undefined`; the list: `getDeclaredFormActions(def)`) — never hand-read field meta.
- Forward `clientFactory` if your forms have FK pickers.
- Keyboard focus — what `AsWfForm` does when the answer lands and focus is free (on body, or on a focus trap around the shell): same step → back to the element that had it; new step → its first field control (invalid first); manual finish → `AsWfFinish`'s first button. Wire it: pass `:loading` (`<AsForm>` restores the same step) and call `useAsBusyFocus(() => stepEl.value, () => wf.loading.value)` on the element wrapping the keyed `<AsForm>` — it survives the step swap, a new step's `<AsForm>` mounts idle.

## Recipe — minimal mount with custom slots

```vue
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";
const types = createDefaultTypes();
</script>

<template>
  <AsWfForm path="/wf/trigger" name="hello" :types>
    <template #wf.loading>
      <div class="my-loader">Starting…</div>
    </template>
    <template #wf.error="{ error, retry }">
      <div class="my-error">
        Something went wrong.
        <button @click="retry">Retry</button>
      </div>
    </template>
    <template #wf.finished="{ response }">
      <div class="my-success">Done: {{ JSON.stringify(response) }}</div>
    </template>
  </AsWfForm>
</template>
```

## Recipe — resume from URL parameter

Pattern 1 — Vue Router query param (`/resume?wfs=<token>`):

```vue
<script setup lang="ts">
import { useRoute } from "vue-router";
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const route = useRoute();
const types = createDefaultTypes();
const token = (route.query.wfs as string) || undefined;
</script>

<template>
  <AsWfForm path="/api/wf/trigger" name="auth/magic-link" :initialToken="token" :types />
</template>
```

Pattern 2 — Vue Router path param (`/invite/:token?` — optional, so the link can leave the path):

```vue
<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
const route = useRoute();
const router = useRouter();
const link =
  typeof route.params.token === "string" && route.params.token ? route.params.token : undefined;

function dropLink() {
  if (route.params.token) void router.replace({ name: "invite" }); // a named replace leaves the optional param out
}
</script>

<template>
  <AsWfForm
    path="/api/wf/trigger"
    name="admin/invite"
    :initialToken="link"
    persist-token="session"
    :types
    @link-used="dropLink"
  />
</template>
```

Never write a renewed token back into the param — it carries the raised privilege.

`initialToken` always wins. Use it whenever the token comes from somewhere other than `window.location.search` — router params, app state, postMessage, etc.

Pattern 3 — auto-detect from URL (`tokenTransport: 'query'` only):

```vue
<AsWfForm path="/api/wf/trigger" name="auth/magic-link" tokenTransport="query" :types />
```

The composable reads `?wfs=<token>` from `window.location.search` at setup (to seed `token`) and on each `start()`. Skip `initialToken` for this auto-detection path.

All three patterns resend the URL's token on reload. Add `persist-token="session"` + `@link-used` (Pattern 3 without a router: the option drops `?wfs=` itself) — see [outlets.md → Follow the token across reloads](outlets.md#follow-the-token-across-reloads).

## SSR considerations

`<AsWfForm>` calls `start(input)` from `onMounted` by default, which `fetch`es `path` to retrieve the first form schema. Under SSR that runs at hydration time on the client — but if a parent component mounts a child `<AsWfForm>` during server rendering (e.g. inside an `<Suspense>` boundary that awaits child effects), the `fetch` will fire in Node and either crash (no `globalThis.fetch` polyfill) or hit your own server from itself.

Two equivalent guards — pick whichever fits the surrounding code:

```vue
<!-- 1. Set autoStart="false" and trigger explicitly after hydration. -->
<AsWfForm v-slot="{ actions }" path="/wf" name="…" :types :auto-start="false">
  <button @click="actions.start()">Begin</button>
</AsWfForm>

<!-- 2. v-if gate on a client-only ref (Vite SSR, Nuxt, etc.). -->
<AsWfForm v-if="hydrated" path="/wf" name="…" :types />
```

```ts
// hydrated.ts
import { onMounted, ref } from "vue";
export function useHydrated() {
  const hydrated = ref(false);
  onMounted(() => (hydrated.value = true));
  return hydrated;
}
```

The same applies to `useWfForm()` directly — pass `autoStart: false` and call `start()` from a client-only callback (`onMounted`, route navigation guard, etc.). The component's `<AsForm>` shell is SSR-safe — it just has nothing to render until `formDef` is populated.
