---
description: Saved views for an app without an endpoint of its own, for example over OData - kept in the browser of the user, or in a place of yours, and how they move to a server later.
---

# Saved Views without a Server

An app over a service of somebody else, such as OData, often has no place for [saved views](/tables/presets). With
`browserPresets()` they stay in the browser of the user. If you have a server, use [its endpoint](/tables/server-presets).

## Keep them in the browser

Give `preset` a `store` in place of the `url`:

::: vue

```vue
<script setup lang="ts">
import { AsPresetPicker, AsTable, AsTableRoot, browserPresets } from "@atscript/vue-table";

const preset = { store: browserPresets(), tableKey: "orders" }; // [!code highlight]
</script>

<template>
  <AsTableRoot url="/odata/shop/Orders" :preset="preset">
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsPresetPicker, AsTable, AsTableRoot, browserPresets } from "@atscript/react-table";

const PRESET = { store: browserPresets(), tableKey: "orders" }; // [!code highlight]

export const Orders = () => (
  <AsTableRoot url="/odata/shop/Orders" preset={PRESET}>
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
);
```

:::

The [name of your app](/tables/presets#turn-them-on), the menu, the dialog and all other options of `preset` are as with an
endpoint. Other tabs follow a change at once. Nobody can share a view, so nothing about sharing is shown.

::: picture
![The button "Large orders" and its open menu: under System the views "All orders" and "Open", under My presets "Due first" and "Large orders", which is chosen, then "Save as…" and "Manage presets…".](/pictures/tables-views-browser.webp)

1. **[Views of your app](/tables/presets#what-a-system-preset-owns)**, if you give any.
2. **Views of the user**, from this browser. There is no group with the views of others.
3. **A new view.** It asks for a name and what the view should hold, and not whether others may see it.

:::

::: warning The views are on this device only
The user does not find them on another device or in another browser, and whoever deletes the data of the browser deletes
them too. **Safari deletes them after 7 days of use without a visit to your app**
([WebKit](https://webkit.org/tracking-prevention/)); an app on the home screen is exempt. Our menu does not say any of this:
tell your users where it matters.
:::

- In a private window the views are gone when it is closed.
- Where the browser forbids storage, `<AsPresetPicker>` shows nothing, as when a server refuses.
- When the storage is full, "Save as…" stays open and says so. The other views stay.
- A table can have 50 views. `browserPresets({ limit: 20 })` changes that.

## Several people on one device {#user}

By default all users of a browser share the views. With `user`, the id of who is signed in, each has their own:

::: vue

```vue
<script setup lang="ts">
import { AsPresetPicker, AsTable, AsTableRoot, browserPresets } from "@atscript/vue-table";

const props = defineProps<{ userId?: string }>();
const preset = { store: browserPresets({ user: () => props.userId }), tableKey: "orders" };
</script>

<template>
  <AsTableRoot url="/odata/shop/Orders" :preset="preset">
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

The menu follows another user. While there is none, it is not there.

:::

::: react

```tsx
import { AsPresetPicker, AsTable, AsTableRoot, browserPresets } from "@atscript/react-table";

/** Render it with the id of the user as `key` too: `preset` is read once. */
export function Orders({ userId }: { userId?: string }) {
  return (
    <AsTableRoot
      url="/odata/shop/Orders"
      preset={{ store: browserPresets({ user: userId }), tableKey: "orders" }}
    >
      <AsPresetPicker />
      <AsTable />
    </AsTableRoot>
  );
}
```

While there is no user, the menu is not there.

:::

This keeps the views apart. It does not protect them: whoever can use the browser can read its storage.

## Move them to a server {#move}

Your app gets a [server for views](/tables/server-presets) later? Give `preset` the `url`, and call this once after the
sign-in, before the first table:

::: vue

```ts
import { moveBrowserPresets } from "@atscript/vue-table";

export async function takeViewsAlong() {
  const { moved, left } = await moveBrowserPresets({ to: "/api/presets", app: "shop" });
  console.info(`${moved} views moved`);
  for (const { label, error } of left) console.warn(`"${label}" stays in the browser`, error);
}
```

:::

::: react

```tsx
import { moveBrowserPresets } from "@atscript/react-table";

export async function takeViewsAlong() {
  const { moved, left } = await moveBrowserPresets({ to: "/api/presets", app: "shop" });
  console.info(`${moved} views moved`);
  for (const { label, error } of left) console.warn(`"${label}" stays in the browser`, error);
}
```

:::

It copies the views of all tables with the default view of each, and takes them out of the browser. What the server refuses
stays, and is in `left`. You can call it at every start: it asks the server only when there is something to move. It rejects when
the server gives no answer or knows no user; then everything is still in the browser.

Did `browserPresets` have a `user`? Then pass the same id as `user`.

## A place of your own {#own-store}

Does the foreign service have a place for such records? A `store` is an object with three functions, and `watch` if you can
tell of changes made elsewhere:

::: vue

```ts
import type { PresetStore } from "@atscript/vue-table";

const at = "https://intranet.example.com/views";

async function send(path: string, init?: RequestInit) {
  const response = await fetch(`${at}/${path}`, init);
  if (!response.ok) throw new Error(`The views answer with ${response.status}`);
  return response;
}

export const intranetPresets: PresetStore = {
  list: async ({ app, tableKey }) => (await send(`?app=${app}&table=${tableKey}`)).json(),
  async put(entry) {
    await send(entry.id, { method: "PUT", body: JSON.stringify(entry) });
  },
  async remove(id) {
    await send(id, { method: "DELETE" });
  },
};
```

:::

::: react

```tsx
import type { PresetStore } from "@atscript/react-table";

const at = "https://intranet.example.com/views";

async function send(path: string, init?: RequestInit) {
  const response = await fetch(`${at}/${path}`, init);
  if (!response.ok) throw new Error(`The views answer with ${response.status}`);
  return response;
}

export const intranetPresets: PresetStore = {
  list: async ({ app, tableKey }) => (await send(`?app=${app}&table=${tableKey}`)).json(),
  async put(entry) {
    await send(entry.id, { method: "PUT", body: JSON.stringify(entry) });
  },
  async remove(id) {
    await send(id, { method: "DELETE" });
  },
};
```

:::

`put` gets the whole entry, new or changed; you need not know what is in it. The message of an error is shown to the user.
Limits and sharing are in `capabilities`: see [`PresetStore`](/api/ui-table-presets#presetstore).

## Next steps

- [Saved Views](/tables/presets): views of your app, and what a view holds
- [Saved Views on the Server](/tables/server-presets)
- [How Saved Views Behave](/tables/preset-rules)
