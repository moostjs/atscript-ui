---
outline: deep
---

# Finish Screens

When a workflow terminates, the server returns a `WfFinished` envelope.
`<AsWfForm>` reads it, tells the page that the run is finished, and — by default — renders an
`AsWfFinish` screen that drives the next user action: a redirect, a
countdown, a button choice, or just a final message.

This page documents the envelope shape, the workflow-author helpers
that produce it, how to customize the rendering, and how to hook the
actions into your router.

## Why a unified terminal shape

Different workflows want different post-finish UX — sign-in wants a
silent redirect, a long-running task wants a countdown the user can
skip, a multi-outcome flow wants a choice screen. Without a shared
shape the client either renders nothing (forcing every consumer to
own the screen) or hardcodes one outcome (forcing the server to
write JavaScript). The envelope keeps the server in charge of intent
and lets the client render the corresponding UX without a custom
component per workflow.

## The envelope

```ts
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
  | { trigger: "immediate"; action: WfAction }
  | {
      trigger: "auto";
      timeoutMs: number;
      action: WfAction;
      skipButton?: { label: string; behavior?: "now" | "cancel" };
    }
  | {
      trigger: "manual";
      primary?: WfButton;
      options?: WfButton[];
    };

interface WfButton {
  label: string;
  action: WfAction;
}

type WfAction =
  | { type: "redirect"; target: string; reason?: string }
  | { type: "reload" }
  | { type: "dismiss" };
```

- **`finished: true`** — required marker. The HTTP adapter wraps bare
  step results to add it; the helpers below already include it, so
  wrapping is a no-op for them.
- **`data`** — your domain payload. Whatever the page reads when the run
  is finished. Type-parameterize via `WfFinished<MyShape>`.
- **`message`** — optional banner rendered at the top of the finish
  screen. Use for "you're signed in" / "submission saved" toasts that
  the screen itself shows for a beat before navigating.
- **`next`** — what to do next. Drives the rendering trigger.
- **`aborted` / `reason`** — soft-failure signal. Used together when
  the flow ends in a recoverable terminal state (`"reason: rate-limited"`).

When `next` is omitted, `AsWfFinish` just renders the `message` (if any)
and waits for the consumer to act. With `next` set, the rendering and
action wiring follow the rules below.

## Helpers

`@atscript/moost-wf` ships two helpers — `finishWf(opts?)` and
`abortWf(reason, opts?)` — that wrap `useWfFinished` from
`@moostjs/event-wf`. Both accept the same shared options bag:

```ts
interface FinishWfOpts<T = unknown> {
  data?: T;
  message?: WfMessage;
  next?: WfNext;
}

function finishWf<T = unknown>(opts?: FinishWfOpts<T>): void;
function abortWf(reason: string, opts?: FinishWfOpts): void;
```

Use them in place of raw `useWfFinished().set({ value: {...} })` whenever
possible — they build the envelope correctly and keep the wire shape
stable across upgrades.

::: warning The next steps still run
`finishWf()` and `abortWf()` set the answer of the run. They don't stop it: the
steps that follow still run, and a later `finishWf()` replaces the answer. So a
refused sign-in would go on to the step that issues the session. Call them in the
last step, or set a flag in the context and end the run in the schema right after
the step: `{ break: (ctx) => ctx.stopped }`. See
[schemas](https://moost.org/wf/schemas).
:::

### Terminal data

Domain payload, no transition UI. The page gets `data` with the finish
and is responsible for what happens next.

```ts
import { finishWf, WfInput } from "@atscript/moost-wf";

@Step("invoice-submit-save")
async save(@WfInput() input: InvoiceForm) {
  const id = await invoices.insertOne(input);
  finishWf({ data: { ok: true, id } });
}
```

### Message-only

Pure message — no data, no transition. Use when the only outcome is
"tell the user something."

```ts
finishWf({
  message: { level: "success", text: "We've sent a verification email." },
});
```

### Redirect (immediate or auto)

Set `next.trigger` to `"immediate"` for a redirect on mount, or
`"auto"` for a countdown + optional skip button.

```ts
// Immediate — `AsWfFinish` triggers the `navigate` prop on mount, no UI flashes by.
finishWf({
  next: {
    trigger: "immediate",
    action: { type: "redirect", target: "/dashboard", reason: "post-login" },
  },
});

// Auto — countdown ticks down, skip button fires the action immediately.
finishWf({
  message: { level: "success", text: "All set!" },
  next: {
    trigger: "auto",
    timeoutMs: 4000,
    action: { type: "redirect", target: "/dashboard" },
    skipButton: { label: "Go now" },
  },
});
```

`WfAction`'s `reason` field reaches the page with the action, for analytics or
branching. `skipButton.behavior` defaults to `"now"` (fire the action
immediately); set it to `"cancel"` to only clear the timer.

### Manual choice

`trigger: "manual"`. The user picks one of the buttons. Provide either a
`primary` (Enter-key target) or one or more `options`. An empty `manual`
shape with neither `primary` nor `options` produces an unactionable
screen — the renderer expects at least one button.

```ts
finishWf({
  message: { level: "info", text: "Submission queued. What's next?" },
  next: {
    trigger: "manual",
    primary: {
      label: "View submission",
      action: { type: "redirect", target: "/submissions/123" },
    },
    options: [
      { label: "Submit another", action: { type: "redirect", target: "/submit" } },
      { label: "Done", action: { type: "dismiss" } },
    ],
  },
});
```

When `primary` is omitted, all `options` render with equal visual
weight and the first option becomes the Enter-key target.

### Aborted soft-failure

`abortWf(reason, opts?)` sets `aborted: true` plus the reason; the same
`FinishWfOpts` bag lets you attach `data`, a `message`, or a `next`
action that takes the user away from the form.

```ts
import { abortWf } from "@atscript/moost-wf";

abortWf("rate-limited", {
  message: { level: "warn", text: "Too many attempts. Try again in 5 minutes." },
});
```

### Combining shapes

`FinishWfOpts` is one bag — combine `data`, `message`, and `next` as
needed (e.g. `manual` choice with terminal `data` AND a primary button):

```ts
finishWf({
  data: { receiptId: 42 },
  next: {
    trigger: "manual",
    primary: { label: "Print", action: { type: "reload" } },
    options: [{ label: "Done", action: { type: "dismiss" } }],
  },
});
```

## Rendering on the client

`<AsWfForm>` renders the finish screen automatically. The default
behaviour ships in `AsWfFinish`, wired to
`<AsWfForm>`, so there is nothing to do on the page.

The three triggers:

- **`immediate`** — no DOM is rendered. The action fires on mount.
  A redirect goes to your router or loads the page, see
  [Routing](#routing). The user sees a screen-reader-only
  "Redirecting…" announcement and that's it.
- **`auto`** — a filled primary CTA (the skip button) whose
  background fills left-to-right with a `bg-black/20` darken overlay
  over `timeoutMs`, with a smaller muted countdown line ("Continuing
  in N…") centered underneath. The button **is** the progress
  indicator — there's no separate progress bar. Clicking it fires the
  action immediately (`behavior: 'now'`, the default) or only clears
  the timer (`behavior: 'cancel'`). The fill is CSS-driven via
  `@keyframes as-progress-fill` plus a `--progress-duration` custom
  property, so the bar animates smoothly regardless of the JS
  countdown's tick rate. If `skipButton` is omitted from the
  envelope, only the countdown text renders.
- **`manual`** — `message` banner + buttons. The primary button (if
  provided), else the first option, is the Enter-key target; options
  render alongside. The first button of the row — also one of
  your own — gets initial focus, unless something else on
  the page holds focus when the screen appears.

::: vue

## Customizing via slots

`<AsWfForm>` forwards five named scoped slots into `AsWfFinish`. Each
has a working default — override only the pieces you want to
restyle. Every slot scope includes a callback so your custom UI
keeps the action wiring without re-implementing the logic.

| Slot                  | Renders when                              | Scope                                                                                                                            |
| --------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `wf.finished`         | Any finished envelope                     | `{ response, payload }` — full override; ignores the rest of the table                                                           |
| `wf.finish.message`   | `payload.message` is set                  | `{ message: WfMessage }`                                                                                                         |
| `wf.finish.countdown` | `next.trigger === 'auto'`                 | `{ secondsRemaining, totalSeconds, skip, cancel }` — `secondsRemaining` ticks 1/sec (250ms internally; integer transitions only) |
| `wf.finish.skip`      | `next.trigger === 'auto'` + `skipButton`  | `{ button: { label, behavior }, trigger }`                                                                                       |
| `wf.finish.primary`   | `next.trigger === 'manual'` with primary  | `{ button: WfButton, trigger }`                                                                                                  |
| `wf.finish.option`    | `next.trigger === 'manual'` (each option) | `{ button: WfButton, index: number, trigger }`                                                                                   |

Example — override the primary button with a design-system one,
keeping the trigger contract:

```vue
<AsWfForm path="/api/wf" name="checkout" :types="types" :navigate="navigate">
  <template #wf.finish.primary="{ button, trigger }">
    <MyBrandButton :variant="'filled'" @click="trigger">
      {{ button.label }}
    </MyBrandButton>
  </template>
</AsWfForm>
```

The `trigger` callback runs the action (redirect / reload / dismiss)
exactly as the default button would. Custom UI never needs to
re-implement the redirect-or-emit decision.

:::

::: react

## Customizing the screen

`renderWfFinished` of `<AsWfForm>` replaces the whole screen. To change a part of
it, render `<AsWfFinish>` there with the part of your own:

```tsx
import { AsWfFinish, AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate } from "react-router";
import { BrandButton } from "./brand-button";

const types = createDefaultTypes();

export function Checkout() {
  const navigate = useNavigate();
  return (
    <AsWfForm
      path="/api/wf"
      name="checkout"
      types={types}
      renderWfFinished={({ payload }) => (
        <AsWfFinish
          payload={payload}
          navigate={(url) => navigate(url)}
          renderPrimary={({ button, trigger }) => (
            <BrandButton onClick={trigger}>{button.label}</BrandButton>
          )}
        />
      )}
    />
  );
}
```

| Prop of `<AsWfFinish>` | Replaces                           | Gets                                                 |
| ---------------------- | ---------------------------------- | ---------------------------------------------------- |
| `renderMessage`        | The message                        | `message`                                            |
| `renderCountdown`      | The text that counts down (`auto`) | `secondsRemaining`, `totalSeconds`, `skip`, `cancel` |
| `renderSkip`           | The button that skips it (`auto`)  | `button`, `trigger`                                  |
| `renderPrimary`        | The primary button (`manual`)      | `button`, `trigger`                                  |
| `renderOption`         | Each other button (`manual`)       | `button`, `index`, `trigger`                         |

`trigger` runs the action as the built-in button does. An `<AsWfFinish>` of yours
takes `navigate`, `onAction` and `onDismiss` itself: those of `<AsWfForm>` are for
the built-in one. For a screen without any of our markup there is
[`useWfFinish`](/api/react-wf#usewffinish-options).

:::

## Routing

A `redirect` to a path (`/home`) goes through the `navigate` prop on
`<AsWfForm>`: a function that receives the target and hands it to your
router.

::: vue

```ts
import { useRouter } from "vue-router";
const router = useRouter();
const navigate = (url: string) => router.push(url);
```

```vue
<AsWfForm path="/api/wf" name="checkout" :types="types" :navigate="navigate" />
```

:::

::: react

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useNavigate } from "react-router";

const types = createDefaultTypes();

export function Checkout() {
  const navigate = useNavigate();
  return (
    <AsWfForm path="/api/wf" name="checkout" types={types} navigate={(url) => navigate(url)} />
  );
}
```

With Next.js it is `navigate={(url) => router.push(url)}`, with `useRouter` of
`next/navigation`.

:::

| Target                                                                            | What happens                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A path: `/home`, `?tab=2`                                                         | `navigate` gets it, exactly as the server sent it                  |
| A full address, also of your own host: `https://idp.example/authorize`, `//cdn.…` | The browser loads it (`location.assign`). `navigate` is not called |
| Another scheme: `mailto:`, `myapp://`                                             | The same                                                           |
| `javascript:`                                                                     | Refused, with an error in the console                              |

So let the server send a path for a page of the app; a full address costs a page
load, and is always right. A route of the server on your own host, such as an
identity provider behind the same proxy, needs the full address: as a path it
would go to your router, which has no such page. A sign-in with another site
needs nothing in `navigate`. A router with a base (`base`,
`basename`, `basePath`) adds it to every path it gets: send such an app the path
without the base.

Without `navigate`, or when it throws or rejects, the browser loads the target:
the workflow is over by then, and the page has no form to go back to. The
console says what went wrong. On a server nothing navigates.

The same `navigate` handler can be passed to `@atscript/db-client`'s
`Client({ navigate })` option, so one navigation function covers both
workflow redirects and `processor: 'navigate'` DB actions.

::: vue

## Events

`<AsWfForm>` (and the default `AsWfFinish`) emit two events when an
action runs:

```ts
defineEmits<{
  (e: "dismiss"): void;
  (e: "action", action: WfAction): void;
}>();
```

- **`@dismiss`** — fired for `action.type === 'dismiss'`. The flow
  stays on screen — the consumer decides what to do (close a modal,
  reset state, etc.).

- **`@action`** — fires before every action, including reloads and
  redirects. The `WfAction` payload includes the optional
  `reason` for analytics or telemetry, without intercepting
  navigation.

:::

::: react

## Callbacks

- **`onDismiss`**: the action was `dismiss`. The screen stays: your page decides
  what to do (close a dialog, start over).
- **`onFinishAction`**: called before every action, a redirect and a reload
  included, with the action and its `reason`, for analytics. On an `<AsWfFinish>`
  of your own it is `onAction`.

:::

## Aborted flows

A workflow that calls `abortWf(reason)` is finished on the
client too — `aborted` and `reason` are exposed on the envelope alongside
`data`. Treat them like a soft-error: render a banner via the `message`
field (if you set one) or branch on `payload.aborted` in a finish
screen of your own.

## Reusing the progress-button primitive

The auto-mode skip button is built on a public `c8-progress` shortcut
family in `@atscript/ui-styles`. The same primitive composes any
"fills then fires" UI — hold-to-confirm CTAs, timed confirmations, any
button you want to double as its own progress indicator. The three
classes:

::: vue

```html
<button
  class="c8-filled scope-primary c8-progress h-fingertip-m px-$m"
  :style="{ '--progress-duration': '4000ms' }"
>
  <span class="c8-progress-fill" />
  <span class="c8-progress-label">Confirm</span>
</button>
```

:::

::: react

```tsx fragment
<button
  type="button"
  className="c8-filled scope-primary c8-progress h-fingertip-m px-$m"
  style={{ "--progress-duration": "4000ms" } as CSSProperties}
>
  <span className="c8-progress-fill" />
  <span className="c8-progress-label">Confirm</span>
</button>
```

:::

- `c8-progress` — adds `relative overflow-hidden`. Layer it on top of
  any `c8-*` base (`c8-filled`, `c8-flat`, `c8-light`).
- `c8-progress-fill` — absolutely-positioned `bg-black/20` overlay
  that animates `width 0% → 100%` over `--progress-duration` via the
  globally-registered `@keyframes as-progress-fill` (no JS).
- `c8-progress-label` — keeps the label in flow so the button doesn't
  collapse to its padding box. Required.

The keyframes are registered as a UnoCSS preflight by `asPresetVunor`,
so consumers don't have to register anything beyond installing the
preset. The [pre-built CSS](/styling/prebuilt-css#what-the-files-hold)
does not have these three classes; the auto-mode skip button itself
is styled there. See [Styling — the as-\* shortcut system](/styling/shortcuts)
for the broader shortcut tree.

## Reference

- Types and helpers: [finish-screen envelope](/api/moost-wf#finish-screen-envelope) (`@atscript/moost-wf`)

::: vue

- Default component and client wiring: [`AsWfForm`](/api/vue-wf#component-aswfform) (`@atscript/vue-wf`)

:::

::: react

- Default component and client wiring: [`AsWfForm`](/api/react-wf#aswfform) (`@atscript/react-wf`)

:::

## Where to go next

- [Client: AsWfForm](/workflows/client) — its options, parts of
  your own, custom fetch.
- [Server-Side Authoring](/workflows/server-authoring) — the
  surrounding decorator stack the helpers plug into.
- [Outlets & Resume](/workflows/outlets-resume) — `{ sent: true }`
  vs. `{ finished: true }` and how the two pause types interact.
