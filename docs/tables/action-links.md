---
description: Actions of a table that open a page - real links that open in a new tab and can be copied - with your router, a base path, addresses of other sites, and what happens to a script.
---

# Actions That Are Links

"Edit" opens the page of an order. Such an action needs no method on the server, only an address. List it [above the controller](https://db.atscript.dev/http/action-buttons), with `processor: "navigate"`:

```ts fragment
@DbRowActions({
  edit: { label: "Edit", processor: "navigate", value: "/orders/$1" },
})
```

`$1` is the key of the row, encoded for an address. The table makes a real link of it: the user can open it in a new tab, copy it, and see where it leads.

For a link that only one page has, use [`extra`](./row-actions#extra) with an `href`. All that follows holds for both.

## Connect your router {#wiring-vue-router-both-halves}

Without anything else, a click loads the page anew, as any link does. To let your router do it, for example [Vue Router](https://router.vuejs.org/guide/) or [React Router](https://reactrouter.com/start/data/routing), tell the client of the table how to go to a page. Do it once, where your app starts:

::: vue

```ts
// src/main.ts
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/vue-table";
import { router } from "./router";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, navigate: (to) => router.push(to) }),
);
```

:::

::: react

```tsx
// src/main.tsx
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/react-table";
import { router } from "./router"; // createBrowserRouter([…])

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, navigate: (to) => void router.navigate(to) }),
);
```

:::

If you [sign the requests](/forms/references#authenticated-fetches-clientfactory) in a factory already, add `navigate` there.

### An app below a base path {#base-path}

If your app lives at `/crm/`, the router adds this by itself, but the link in the page has to have it too. `resolveHref` of the table writes it. The table asks it for paths of your app only, not for `https://…` or `mailto:`. Begin these paths with `/`:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { useRouter } from "vue-router";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const router = useRouter();
const resolveHref = (url: string) => router.resolve(url).href;
</script>

<template>
  <AsTableRoot url="/api/orders" :resolve-href="resolveHref">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { useHref } from "react-router";
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  const base = useHref("/").replace(/\/$/, ""); // "/crm"
  return (
    <AsTableRoot url="/api/orders" resolveHref={(url) => base + url}>
      <AsTable rowActionsColumn="last" />
    </AsTableRoot>
  );
}
```

:::

`navigate` gets the address without the base path, `/orders/7`.

## What a click does {#click-semantics}

| The user                                                 | What happens                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| clicks, presses Enter in the menu, double-clicks the row | goes there: with `navigate` for a path of your app, with the browser for any other address |
| clicks with Ctrl, Cmd or the middle button               | the browser opens a new tab. **Your [listener](./actions#the-action-emit) hears nothing**  |
| copies the link                                          | gets the address with the base path                                                        |

Your listener hears of the first one, with the kind `"navigate"`.

## When it is a button {#when-it-renders-as-a-link}

An action with an address is a plain button when

- it has a question (`promptText`): a link could not ask. After a click with Ctrl, Cmd or the middle button the table asks as well, and then opens the new tab.
- the row has no key to put into the address.
- it is [disabled](./action-availability#disabled-with-a-reason).

## Which addresses are safe {#safe}

- **A script is never a link.** An address that starts with `javascript:`, however it is written, gets no link, neither from the server nor from your page. A click on it is refused, and your listener gets the error.
- **Any other site is allowed.** A path like `//example.com/x` leads to another site too. If an address comes from data that users have written, check it before you make a link of it, for example that it starts with one `/`.
- The browser opens a link to another site in the same tab. A tab that the table itself opens, after a question, can neither reach your page nor see where the user came from.

::: warning Encode what you put into an address
In `extra` you write the address yourself: use `encodeURIComponent` for a text of the row, so that a `/` or `?` in it does not lead elsewhere. In `value` on the server, `$1` is encoded already.
:::

[`navigateHrefFor()`](/api/ui-tables#navigatehreffor) makes such an address without a table.

## Next steps

- [Actions of One Screen](./row-actions): `extra` links, and what a double click does
- [Edit Forms and Concurrent Changes](./edit-form-occ): the page behind "Edit"
- [Routes and Menu from Your Models](./model-routes)
