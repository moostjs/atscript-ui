Workflow forms with `@atscript/react-wf` (React 19). The server side is the same: [server.md](server.md), [context.md](context.md), [state.md](state.md), [outlets.md](outlets.md). Install, Next.js and the rules of rendering (R1–R8): [react.md of `atscript-ui`](../../atscript-ui/references/react.md). The step is a form: [react.md of the forms skill](../../atscript-ui-forms/references/react.md).

## Quick start

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate } from "react-router";

const types = createDefaultTypes(); // outside, once

export function Login() {
  const navigate = useNavigate();
  return (
    <AsWfForm
      path="/api/wf"
      name="auth/login"
      types={types}
      navigate={(url) => navigate(url)}
      onFinished={(response) => console.log(response)}
    />
  );
}
```

## What the other references are to you

[client.md](client.md) (requests, errors, tokens, actions) and [finish-screens.md](finish-screens.md) apply; translate:

| There                                                                                     | Here                                                                                                                             |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@finished`, `@error`, `@form`, `@loading`, `@token`, `@link-used`, `@dismiss`, `@submit` | `onFinished`, `onError`, `onForm`, `onLoading`, `onToken`, `onLinkUsed`, `onDismiss`, `onSubmit`                                 |
| **`@action` of `<AsWfForm>`** (the finish screen runs an action)                          | **`onFinishAction`**. On an `<AsWfFinish>` of your own it is `onAction`                                                          |
| slots `wf.loading`, `wf.error`, `wf.finished`                                             | `renderWfLoading()`, `renderWfError({ error, retry, restart, expired })`, `renderWfFinished({ response, payload })`              |
| slots `form.*`                                                                            | `renderHeader`, `renderSubmit`, … as on `<AsForm>`                                                                               |
| slots `wf.finish.*`                                                                       | `<AsWfFinish>` inside `renderWfFinished`, with `renderMessage`, `renderPrimary`, `renderOption`, `renderSkip`, `renderCountdown` |
| `wf.loading.value`, `wf.formDef.value`                                                    | plain values of `useWfFormState((s) => s.loading, wf)`; `wf` itself has the functions only                                       |
| template ref: `form.value.action("cancel")`                                               | `const wf = useWfForm(options)`, `<AsWfForm wf={wf} types={types} />`, `wf.dispatchAction("cancel")`                             |
| `router.replace` in `@link-used`                                                          | `navigate(path, { replace: true })`; Next.js `router.replace(path)`                                                              |

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **One component runs one workflow.** Options may be new objects at every render: the next request reads them, none starts another run. Another workflow → another `key`. Read once: `tokenTransport`, `tokenName`, `wfidName`, `persistToken`, `persistTokenKey`.                |
| 2   | **It starts by itself, in the browser only**, once in Strict Mode too. Don't call `start()` in an effect; for a button `autoStart: false` + `onClick={wf.start}`. A server render shows nothing of it; Next.js: `"use client"`.                                                  |
| 3   | **`onFinished` also comes for a pause that goes on elsewhere** (an email was sent): `payload` is `null` then. Tell them apart before you navigate away.                                                                                                                          |
| 4   | **A redirect of the server to a PATH (`/home`) goes through `navigate`**; without it, for a full address (SSO, also on the app's own host) and when it throws, the browser loads the target. No address check of your own, and don't navigate in `onFinished` as well.           |
| 5   | **`renderWfFinished` replaces the whole end, redirects and countdown included.** To change a part render `<AsWfFinish payload={payload} navigate={…} renderPrimary={…} />` in it: it needs its own `navigate`, `onAction`, `onDismiss`.                                          |
| 6   | **`input` = start data of a new run**; a start with a token (link, saved run, mid-run) goes out without it. Answer the waiting step from code: `await wf.start()`, then `if (wf.getState().formDef) await wf.submit(data)` ([client.md](client.md#start-data)).                  |
| 7   | **A resumable page: `initialToken`, `persistToken="session"` and `onLinkUsed` together.** `onLinkUsed` takes the link out of the address with a REPLACE of your router. With the token in the path (`/invite/:token?`) also `persistTokenKey`, and one route for both addresses. |
| 8   | **An own shell needs a branch for `error` and `expired`**, else it spins forever once a run is dead. `retry()` starts over when `expired`.                                                                                                                                       |
| 9   | **`dispatchAction(name)`** sends the action as it is declared (with data for `@wf.action.withData`). Show a button of yours only when `useWfFormState((s) => s.supportsAction(name), wf)`: by the action's id, not the field's name.                                             |

## Resume from an email link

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
      persistTokenKey="invite" // the token is a part of the path
      onLinkUsed={() => navigate("/invite", { replace: true })}
      navigate={(url) => navigate(url)}
    />
  );
}
```

`?wfs=…` in the query: `initialToken={query.get("wfs") ?? undefined}`, drop the parameter in `onLinkUsed`, no `persistTokenKey`.

## Own markup

`<AsWfRoot>` runs the workflow without markup; inside, `useWfFormState(select?)` reads it (re-renders on the selected value only) and `useWfFormContext()` is its handle (functions, same object for good). Around it: `useWfFormState(select, wf)`. The handle has no values.

```tsx
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import {
  AsWfFinish,
  AsWfRoot,
  useWfFocus,
  useWfForm,
  useWfFormContext,
  useWfFormState,
} from "@atscript/react-wf";

const types = createDefaultTypes();

export function Checkout() {
  const wf = useWfForm({ path: "/api/wf", name: "checkout" });
  return (
    <AsWfRoot wf={wf}>
      <Screen />
    </AsWfRoot>
  );
}

function Screen() {
  const wf = useWfFormContext();
  const state = useWfFormState();
  const screen = useWfFocus(); // keeps the focus across steps
  if (state.finished) {
    return state.finishedPayload ? (
      <AsWfFinish payload={state.finishedPayload} />
    ) : (
      <p>Check your email.</p>
    );
  }
  if (!state.formDef && !state.error) return <p>One moment…</p>;
  return (
    <div ref={screen}>
      {state.error && <p role="alert">{state.error.message}</p>}
      {state.formDef ? (
        <AsForm
          key={state.formKey} // a new step is a new form; the same step with errors keeps its input
          def={state.formDef}
          formData={state.formData!}
          formContext={state.formContext}
          errors={state.errors}
          loading={state.loading}
          types={types}
          onSubmit={(data) => void wf.submit(data)}
          onAction={(name, data) => void wf.dispatchAction(name, data)}
        />
      ) : (
        <button onClick={wf.retry}>{state.expired ? "Start over" : "Try again"}</button>
      )}
    </div>
  );
}
```

`<AsFormRoot>` in place of `<AsForm>` for own fields. A finish without our markup: `useWfFinish({ payload, navigate })`.

## Requests

`fetch={authedFetch}` (defined outside) for an Authorization header or a reaction to `401`; `fetchOptions={{ credentials: "include" }}`. `onError={({ status, code }) => …}`: `code` of the server tells refusals apart.

## See also

https://ui.atscript.dev/api/react-wf, https://ui.atscript.dev/workflows/client.
