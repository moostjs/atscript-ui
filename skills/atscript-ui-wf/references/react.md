# Workflows in React

`@atscript/react-wf`, React 19. Read [react.md of `atscript-ui`](../../atscript-ui/references/react.md) for the rules of rendering first. The server files hold as they are; options, events and requests are in [client.md](client.md), the smallest page in [SKILL.md](../SKILL.md#smallest-workflow).

| There (Vue)                                        | Here                                                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| slots `wf.loading`, `wf.error`, `wf.finished`      | `renderWfLoading()`, `renderWfError({ error, retry, restart, expired })`, `renderWfFinished({ response, payload })`                                       |
| slots `form.*`                                     | `renderHeader`, `renderBefore`, `renderAfter`, `renderError`, `renderSubmit`, `renderFooter`, `renderLoading`                                             |
| slots `wf.finish.*`                                | an `<AsWfFinish>` in `renderWfFinished`: [finish-screens.md](finish-screens.md#change-the-screen)                                                         |
| `@action` of `<AsWfForm>`                          | `onFinishAction` (`onAction` on an `<AsWfFinish>` of yours)                                                                                               |
| `ref.action("back")`, `ref.supportsAction("back")` | `const wf = useWfForm(options)`, `<AsWfForm wf={wf} types={types} />`, `wf.dispatchAction("back")`, `useWfFormState((s) => s.supportsAction("back"), wf)` |
| `wf.loading.value`                                 | `useWfFormState((s) => s.loading, wf)`; in an event handler `wf.getState().loading`. `wf` has functions only                                              |

| #   | Rule                                                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Options may be new objects at each render: the next request reads them, none starts another run. Read once: `tokenTransport`, `tokenName`, `wfidName`, `persistToken`, `persistTokenKey`. |
| 2   | **It starts by itself**, once in Strict Mode too. No `start()` in an effect. For a button: `autoStart: false` and `onClick={wf.start}`.                                                   |
| 3   | **`onFinished` also comes when the run goes on elsewhere** (an email was sent). Tell it apart before you leave the page.                                                                  |
| 4   | **Redirects of the server go through `navigate`.** Do not navigate in `onFinished` as well.                                                                                               |
| 5   | `renderWfFinished` replaces redirects and countdown too; the `<AsWfFinish>` in it needs its own `navigate`, `onAction`, `onDismiss`.                                                      |
| 6   | `persistTokenKey` when the token is in the path, and with hash routing.                                                                                                                   |
| 7   | Next.js: `"use client"`; `navigate={(url) => router.push(url)}`, and `router.replace("/approve")` in `onLinkUsed`.                                                                        |

## Open a run from a link

```tsx
import { createDefaultTypes } from "@atscript/react-form";
import { AsWfForm } from "@atscript/react-wf";
import { useNavigate, useSearchParams } from "react-router";

const types = createDefaultTypes();

/** The page of the link /approve?wfs=… */
export function Approve() {
  const [query] = useSearchParams();
  const navigate = useNavigate();
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/approve"
      types={types}
      initialToken={query.get("wfs") ?? undefined}
      persistToken="session"
      onLinkUsed={() => navigate("/approve", { replace: true })}
      renderWfError={({ expired }) => (
        <p role="alert">
          {expired ? "This link has expired or was used." : "That did not work. Try again."}
        </p>
      )}
    />
  );
}
```

With the token in the path (`/approve/:token?`, one route with an optional parameter) also `persistTokenKey="approve"`. The rules, and what happens without a link: [outlets.md](outlets.md#wait-for-a-link-in-an-email).

## Own markup

`<AsWfRoot>` runs a workflow without markup. Inside, `useWfFormState(select?)` reads it and `useWfFormContext()` is the handle. The state has `formDef`, `formData`, `formContext`, `errors`, `formKey`, `loading`, `finished`, `finishedPayload`, `response`, `error`, `expired`, `token`, `supportsAction`.

```tsx
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import {
  AsWfFinish,
  AsWfRoot,
  useWfFocus,
  useWfFormContext,
  useWfFormState,
} from "@atscript/react-wf";

const types = createDefaultTypes();

export function Checkout() {
  return (
    <AsWfRoot path="/api/wf" name="orders/checkout" persistToken="session">
      <Screen />
    </AsWfRoot>
  );
}

function Screen() {
  const wf = useWfFormContext();
  const state = useWfFormState();
  const screen = useWfFocus(); // a locked form loses the focus: this brings it back
  if (state.finished) {
    if (!state.finishedPayload) return <p>We have sent an email.</p>;
    return <AsWfFinish payload={state.finishedPayload} />;
  }
  if (!state.formDef && !state.error) return <p>One moment…</p>;
  return (
    <div ref={screen}>
      {state.error && <p role="alert">{state.error.message}</p>}
      {state.formDef ? (
        <AsForm
          key={state.formKey} // a new step is a new form, the same step keeps what was typed
          def={state.formDef}
          formData={state.formData!}
          formContext={state.formContext}
          errors={state.errors}
          loading={state.loading}
          types={types}
          onSubmit={(data) => void wf.submit(data)}
          onAction={(name, data) => void wf.dispatchAction(name, data)}
          onUnsupportedAction={(name, data) => void wf.dispatchAction(name, data)}
        />
      ) : (
        <button type="button" onClick={() => wf.retry()}>
          {state.expired ? "Start over" : "Try again"}
        </button>
      )}
    </div>
  );
}
```

`<AsFormRoot>` in place of `<AsForm>` for fields of your own. A finish without our markup: `useWfFinish({ payload, navigate })`.
