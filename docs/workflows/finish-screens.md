---
description: End a workflow with a message, a redirect, a countdown or buttons - what the server sends, how the page shows it, and how to replace parts of it.
---

# Finish Screens

The last step says how the workflow ends: with a message, a redirect, a countdown or buttons. `<AsWfForm>` shows that by
itself.

```ts
import { finishWf } from "@atscript/moost-wf";

finishWf({
  message: { level: "success", text: "Thank you! Your order has the number 100." },
  next: {
    trigger: "manual",
    primary: { label: "Show the order", action: { type: "redirect", target: "/orders/100" } },
    options: [{ label: "Back to the shop", action: { type: "redirect", target: "/" } }],
  },
});
```

| Option    | What it does                                                           |
| --------- | ---------------------------------------------------------------------- |
| `message` | A text above the rest. `level` is `info`, `success`, `warn` or `error` |
| `next`    | What comes then, see below. Without it, the message stays on the page  |
| `data`    | Anything your page wants to know. It is not shown                      |

::: warning The next steps still run
`finishWf()` and `abortWf()` set the answer. They do not stop the run. Call them in the last step, or
[end the run early](/workflows/server-authoring#end-a-run-early) with a `break`.
:::

Without `finishWf()`, the run ends and the page shows nothing. The context is never sent.

## What comes next

::: picture
![Two endings. The first has the message "Thank you! Your order has the number 1133.", the filled button "Show the order" and below it "Back to the shop". The second has "Thank you!", the button "Go now" that is filled up to a part, and "Continuing in 4…".](/pictures/workflow-ends.webp)

1. **Buttons:** `primary` is the filled one, `options` stand below it.
2. **A countdown** goes on by itself. The button fills up meanwhile.

:::

**Buttons** (`manual`), as above. `primary` is the filled one. Give at least one button. Enter presses the primary one,
else the first option.

**A redirect at once** (`immediate`). No screen is shown:

```ts fragment
finishWf({
  next: { trigger: "immediate", action: { type: "redirect", target: "/orders/100" } },
});
```

**A countdown** (`auto`), with a button that fills up as the time goes by:

```ts fragment
finishWf({
  message: { level: "success", text: "Thank you!" },
  next: {
    trigger: "auto",
    timeoutMs: 4000,
    action: { type: "redirect", target: "/orders/100" },
    skipButton: { label: "Go now" },
  },
});
```

`skipButton: { label: "Stay here", behavior: "cancel" }` stops the countdown instead. Without a `skipButton`, only the
text counts down.

An action is one of three:

| Action                                             | What it does                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------- |
| `{ type: "redirect", target: "/orders", reason? }` | Goes to the [target](#routing). `reason` is for your analytics      |
| `{ type: "reload" }`                               | Loads the page again                                                |
| `{ type: "dismiss" }`                              | Tells the page, which closes a dialog for example. The screen stays |

## End without success

`abortWf(reason, options?)` is `finishWf()` with `aborted: true` and a `reason` for your code. For the page it is a
finish, not an error:

```ts fragment
abortWf("cart-gone", {
  message: { level: "warn", text: "This cart has been ordered already." },
});
```

## Data for the page

The page gets the whole answer in its finish callback:

::: vue

```vue
<script setup lang="ts">
import { AsWfForm, type WfFinished } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";

const types = createDefaultTypes();
const emit = defineEmits<{ ordered: [orderId: number] }>();

function onFinished(response: unknown) {
  const { aborted, data } = response as WfFinished<{ orderId: number }>;
  if (!aborted && data) emit("ordered", data.orderId);
}
</script>

<template>
  <AsWfForm path="/api/wf" name="orders/checkout" :types="types" @finished="onFinished" />
</template>
```

`@dismiss` comes when the user presses a `dismiss` button. `@action` comes before every action, with its `reason`.

:::

::: react

```tsx
import { AsWfForm, type WfFinished } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";

const types = createDefaultTypes();

export function Checkout({ onOrdered }: { onOrdered: (orderId: number) => void }) {
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/checkout"
      types={types}
      onFinished={(response) => {
        const { aborted, data } = response as WfFinished<{ orderId: number }>;
        if (!aborted && data) onOrdered(data.orderId);
      }}
    />
  );
}
```

`onDismiss` comes when the user presses a `dismiss` button. `onFinishAction` comes before every action, with its `reason`.

:::

The callback also comes when the run [goes on elsewhere](#goes-on-elsewhere). The answer is `{ sent: true }` then, for
example, without `data`.

## Routing {#routing}

`navigate` hands a redirect to your router, such as [Vue Router](https://router.vuejs.org) or [React Router](https://reactrouter.com):

::: vue

```vue
<AsWfForm
  path="/api/wf"
  name="orders/checkout"
  :types="types"
  :navigate="(url) => void router.push(url)"
/>
```

:::

::: react

```tsx fragment
<AsWfForm path="/api/wf" name="orders/checkout" types={types} navigate={(url) => navigate(url)} />
```

`navigate` comes from [`useNavigate()`](https://reactrouter.com/api/hooks/useNavigate) of React Router. With Next.js it is `(url) => router.push(url)`.

:::

| Target                                                         | What happens                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------- |
| A path: `/orders/100`, `?tab=2`                                | `navigate` gets it as it is. Without `navigate`, the browser loads it |
| A full address, also of your own site: `https://pay.example/…` | The browser loads it. `navigate` is not called                        |
| `mailto:`, `myapp://`                                          | The same                                                              |
| `javascript:`                                                  | Refused, with an error in the console                                 |

- Send a path for a page of the app. A page that your router does not know, such as one of the server on the same site,
  needs the full address.
- A router with a base path adds it. Send the path without the base.
- If `navigate` fails, the browser loads the target, because the form is gone by then. The console says why.

::: danger Do not redirect to an address from the user
A target that comes from the input or from the address bar sends people to any site, with your page as the bait. Choose it
from a list, or accept a path only after a check on the server.
:::

## Set a cookie at the end

`finishWf()` cannot set cookies. For that, hand the same answer to Moost yourself, with [`useWfFinished()`](https://moost.org/wf/outlets-api#usewffinished):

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

## Customizing the screen {#customizing-the-screen}

::: vue

Each part has a slot, and gets a `trigger` that does what the built-in button does:

```vue
<AsWfForm path="/api/wf" name="orders/checkout" :types="types">
  <template #wf.finish.primary="{ button, trigger }">
    <BrandButton @click="trigger">{{ button.label }}</BrandButton>
  </template>
</AsWfForm>
```

The slots are `wf.finish.message`, `wf.finish.countdown`, `wf.finish.skip`, `wf.finish.primary` and `wf.finish.option`;
see [`AsWfForm`](/api/vue-wf#component-aswfform). `#wf.finished="{ payload, response }"` replaces the screen **and its
actions**: redirects are yours then. `<AsWfFinish :payload="payload" :response="response">` puts the built-in one back at
another place.

:::

::: react

Render `<AsWfFinish>` with a part of your own. `trigger` does what the built-in button does:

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
  );
}
```

The parts are `renderMessage`, `renderCountdown`, `renderSkip`, `renderPrimary` and `renderOption`. An `<AsWfFinish>` of
yours needs its own `navigate`, `onAction` and `onDismiss`. Without it, `renderWfFinished` replaces the screen **and its
actions**: redirects are yours then. [`useWfFinish`](/api/react-wf#usewffinish-options) has the actions without markup.

:::

## A run that goes on elsewhere {#goes-on-elsewhere}

After a [link was sent](/workflows/outlets-resume), or while the run waits for a webhook, there is nothing more to do on
this page. The screen says so:

| Answer                                 | Text                                                              |
| -------------------------------------- | ----------------------------------------------------------------- |
| `{ sent: true }`                       | "A message has been sent. The link in it leads to the next step." |
| `{ outlet: "…" }`, `{ waiting: true }` | "There is nothing more to do here for now. This continues later." |

To say what comes next in your own words:

- **On the server**, with a `message` in the answer, a text or `{ level, text }`:

  ```ts fragment
  return outletHttp({ outlet: "awaiting-payment", message: "We wait for your bank." });
  ```

- **On the page**, with the part for the message or a screen of your own, as [above](#customizing-the-screen). `payload` is
  `null` then, and `response` has the answer.
- **In every workflow of the app**, with your own words for `UI_WF_SENT` and `UI_WF_WAITING`: see
  [Languages](/guide/i18n).

## Rendering on the client {#rendering-on-the-client}

- The first button gets the focus, unless something outside of the workflow has it.
- A screen reader hears the message, the countdown, and "Redirecting…" for a redirect at once.
- To use the button that fills up elsewhere, see
  [the progress button](/styling/own-markup#c8-progress).

## Next steps

- [Links and Reloads](/workflows/reloads): what is left in the address and in the tab.
- [The types of the answer](/api/moost-wf#finish-screen-envelope) in the reference.
