---
description: Save the token of a workflow run in a place of your own - an example, and when the callback for a changed token comes.
---

# Keep the Token Yourself

`persistToken` keeps the token of a run [in the tab](/workflows/reloads). To keep it somewhere else, for example in the
state of your app or in the storage of a mobile shell, listen to the changes of the token.

## An example

The rules in short: save the start token before the first request, save every change, delete the entry when there is no
token left, and remove the link only after it is saved. The page uses [Vue Router](https://router.vuejs.org) or
[React Router](https://reactrouter.com).

::: vue

```vue
<script setup lang="ts">
import { AsWfForm } from "@atscript/vue-wf";
import { createDefaultTypes } from "@atscript/vue-form";
import { useRoute, useRouter } from "vue-router";
import { clearRun, loadRun, saveRun } from "./run-storage"; // yours: { link?, token }

const types = createDefaultTypes();
const route = useRoute();
const router = useRouter();

const link = typeof route.query.wfs === "string" ? route.query.wfs : undefined;
const saved = loadRun();
const run = saved && (!link || saved.link === link) ? saved : { link, token: link };
keep(run.token);

function keep(token: string | undefined) {
  if (token) saveRun({ link: run.link, token });
  else clearRun();
}
</script>

<template>
  <AsWfForm
    path="/api/wf"
    name="orders/approve"
    :types="types"
    :initial-token="run.token"
    @token="keep"
    @link-used="router.replace({ query: {} })"
  />
</template>
```

With `useWfForm()`: `watch(wf.token, keep)`.

:::

::: react

```tsx
import { AsWfForm } from "@atscript/react-wf";
import { createDefaultTypes } from "@atscript/react-form";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { clearRun, loadRun, saveRun } from "./run-storage"; // yours: { link?, token }

const types = createDefaultTypes();

export function Approve() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [run] = useState(() => {
    const link = query.get("wfs") ?? undefined;
    const saved = loadRun();
    const found = saved && (!link || saved.link === link) ? saved : { link, token: link };
    if (found.token) saveRun(found);
    return found;
  });
  return (
    <AsWfForm
      path="/api/wf"
      name="orders/approve"
      types={types}
      initialToken={run.token}
      onToken={(token) => (token ? saveRun({ link: run.link, token }) : clearRun())}
      onLinkUsed={() => navigate("/approve", { replace: true })}
    />
  );
}
```

`useWfFormState((state) => state.token, wf)` reads it, too.

:::

`initialToken` goes out until the server has answered a request with it. After that the form uses the token of the latest
answer. A new value of `initialToken` counts as another link.

## When the callback comes

| What happened                                                   | It gets      |
| --------------------------------------------------------------- | ------------ |
| An answer has another token, also an answer with an error       | the token    |
| An answer has the same token, or an error answer has none       | no call      |
| The form starts with `initialToken`, or the one of the address  | no call      |
| A restart sends the link again                                  | the link     |
| The run is finished, or goes on by email                        | `undefined`  |
| The run waits for something else, and the answer has a token    | the token    |
| The run [has expired](/workflows/start-and-expire#expired-runs) | `undefined`  |
| The token is in a cookie                                        | never a call |

::: danger A token is a key
Whoever reads it can go on with the run. Do not send it to a log or an analytics service, and do not put it into the
address.
:::

## Next steps

- [Links and Reloads](/workflows/reloads): the ready option, and links.
- [Token rules](https://wooks.moost.org/wf/tokens): what the server does with a token.
