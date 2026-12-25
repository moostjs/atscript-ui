# The end of a workflow

The last step says what the page shows:

```ts fragment
finishWf({
  data: { orderId: 100 }, // for your page, not shown
  message: { level: "success", text: "Thank you!" }, // info, success, warn, error
  next: {
    trigger: "manual",
    primary: { label: "Show the order", action: { type: "redirect", target: "/orders/100" } },
    options: [{ label: "Close", action: { type: "dismiss" } }],
  },
});
```

| `next`                                                | Shows                                                                                           |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| none                                                  | the message stays                                                                               |
| `{ trigger: "manual", primary?, options? }`           | buttons, at least one                                                                           |
| `{ trigger: "immediate", action }`                    | nothing: the action runs at once                                                                |
| `{ trigger: "auto", timeoutMs, action, skipButton? }` | a countdown. `skipButton: { label, behavior }`: `"now"` (default) or `"cancel"`, which stops it |

| `action` (type `WfActionRequest`)       | Does                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `{ type: "redirect", target, reason? }` | goes to the target; `reason` is for your analytics                                             |
| `{ type: "reload" }`                    | loads the page again                                                                           |
| `{ type: "dismiss" }`                   | tells the page (`@dismiss` / `onDismiss`), which closes the dialog. The screen stays by itself |

- **The steps after `finishWf()` still run**, and the last call wins: [end early](server.md#steps).
- `abortWf("cart-gone", { message, next })` is a finish with `aborted: true` and a `reason` for code. The page gets `@finished`, not `@error`.
- Without `finishWf()` the page shows nothing at the end. The context is never sent.
- Pass source texts; a translator on the server translates message and buttons, not `reason`.
- On the page: `const { aborted, data } = response as WfFinished<{ orderId: number }>` in the finish callback. `{ sent: true }` comes there too: [below](#a-run-that-goes-on-elsewhere).

## Redirects

`navigate` of `<AsWfForm>` gives them to your router: Vue `:navigate="(url) => void router.push(url)"`, React `navigate={(url) => navigate(url)}`.

| Target                                                       | What happens                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| a path: `/orders/100`, `?tab=2`                              | `navigate` gets it as it is; without it, or when it fails, the browser loads it |
| a full address, also of your own site, `mailto:`, `myapp://` | the browser loads it; `navigate` is not called                                  |
| `javascript:`                                                | refused                                                                         |

- Send a path for pages of the app, without the base path of the router. A page that the router does not know needs the full address.
- **Never redirect to an address that came from the user**: choose it from a list, or accept a path only after a check.

## Set a cookie at the end

`finishWf()` cannot. Give the same answer to Moost, with the attributes in `options`:

```ts fragment
import { useWfFinished } from "@moostjs/event-wf";

useWfFinished().set({
  type: "data",
  value: { finished: true, message: { level: "success", text: "Welcome!" } },
  cookies: {
    session: {
      value: sessionId,
      options: { httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: 86_400 }, // seconds
    },
  },
});
```

## Change the screen

A part gets a `trigger()` that does what the built-in button does. Call it, do not run the action yourself.

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types" :navigate="navigate">
  <template #wf.finish.primary="{ button, trigger }">
    <BrandButton @click="trigger">{{ button.label }}</BrandButton>
  </template>
</AsWfForm>
```

```tsx fragment
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  types={types}
  renderWfFinished={({ payload, response }) => (
    <AsWfFinish
      payload={payload}
      response={response}
      navigate={(url) => navigate(url)}
      renderPrimary={({ button, trigger }) => (
        <BrandButton onClick={trigger}>{button.label}</BrandButton>
      )}
    />
  )}
/>
```

| Vue slot              | React prop of `<AsWfFinish>` | Gets                                               |
| --------------------- | ---------------------------- | -------------------------------------------------- |
| `wf.finish.message`   | `renderMessage`              | `{ message }`                                      |
| `wf.finish.countdown` | `renderCountdown`            | `{ secondsRemaining, totalSeconds, skip, cancel }` |
| `wf.finish.skip`      | `renderSkip`                 | `{ button, trigger }`                              |
| `wf.finish.primary`   | `renderPrimary`              | `{ button, trigger }`                              |
| `wf.finish.option`    | `renderOption`               | `{ button, index, trigger }`                       |

`#wf.finished` / `renderWfFinished` replaces everything: redirects and countdown are yours then, unless you render `<AsWfFinish :payload="payload" :response="response" :navigate="navigate" />` in it. Styles: `as-wf-finish-…`.

## A run that goes on elsewhere

After `{ sent: true }` the screen says "A message has been sent. The link in it leads to the next step." (`UI_WF_SENT`), after `{ outlet: "…" }` or `{ waiting: true }` "There is nothing more to do here for now. This continues later." (`UI_WF_WAITING`). `payload` is `null`, `response` is the answer. Another text: `message` next to `sent` or `outlet` in the answer (a text or `{ level, text }`), `wf.finish.message` / `renderMessage`, or a translation of the two codes.
