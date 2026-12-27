---
description: When a saved view counts as changed, what happens to unsaved changes after a reload, how tables and tabs stay the same, and what to do when a write fails.
---

# How Saved Views Behave

[Saved Views](/tables/presets) shows how to turn them on. This page is for the questions that come later: why is there a
`*`, where did my changes go, what happens in a second tab.

## A view changes only what it holds {#the-snapshot-model}

A view can hold several [parts](/tables/presets#aspects), and a user chooses them in "Save as…". When it is applied,
the parts it does not hold stay as they are. So a view with only a sorting goes together with any columns.

One name can serve two pages: with the same `tableKey`, a plain table leaves the groups of a view alone, and "Save" there keeps
them in the view.

An empty part is something else than a missing one:

| Content             | Applied                            |
| ------------------- | ---------------------------------- |
| `{ filterOps: {} }` | removes all filters                |
| `{ sorters: […] }`  | sets the sorting, the filters stay |

The table then shows the first page. A view that holds the filters also removes
[conditions no field can hold](/tables/custom-conditions), because no view can store them.

## What counts as a change {#what-counts-as-a-change}

The view is marked as changed when the table differs from it in a part that the view holds. In the code this is
`preset.isDirty`. Not a change is:

- something in a part the view does not hold, such as a new sorting on a view with columns only
- a column width in the view that is the default width of this column
- a filter input without a value
- a field in the view that [this user may not see](/tables/hidden-fields#presets)

A condition no field can hold counts as a change to every view with filters. "Save" does not store it, and the form of
"Save as…" says so.

## Back and Forward {#back}

With the table [in the address](/tables/url-state), Back also brings back the name of the view that was selected there.
What is not in the address stays as it is, such as the columns: when they differ from this view, it has a `*`.

The address does not name the view. After a reload, and in a link to somebody else, the table starts with the default view
and lays the filters of the address over it.

## Keep changes that are not saved {#drafts}

After a reload the table starts with the default view of the user. Two options of `preset` keep what they had changed:

::: vue

```vue
<script setup lang="ts">
import { AsPresetPicker, AsTable, AsTableRoot } from "@atscript/vue-table";

const props = defineProps<{ userId: string }>();
const preset = {
  url: "/api/presets",
  tableKey: "orders",
  persistDrafts: true,
  draftScope: () => props.userId,
};
</script>

<template>
  <AsTableRoot url="/api/orders" :preset="preset">
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsPresetPicker, AsTable, AsTableRoot } from "@atscript/react-table";

/** Render it with the id of the user as `key` too: `preset` is read once. */
export function Orders({ userId }: { userId: string }) {
  return (
    <AsTableRoot
      url="/api/orders"
      preset={{
        url: "/api/presets",
        tableKey: "orders",
        persistDrafts: true,
        draftScope: userId,
      }}
    >
      <AsPresetPicker />
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

- Kept are the columns, the filter inputs, the sorting and the groups (and the page size, when `aspects` has it), in the
  `localStorage` of the browser.
- Not kept are the filters themselves, the search text, the page, and which view was selected. The filters are in the
  address, if you [connect the table with it](/tables/url-state).
- When the table matches the view again, or the user saves, the draft is deleted.

::: warning Always pass `draftScope`
Without it all users of a browser share one draft. On a shared computer the next user then starts with the columns and
the sorting of the last one.
:::

## Several tables and tabs {#session-cache}

By default every table loads its views when it appears on the page. Tell the package who is signed in, and it keeps them
for the time of the visit:

```ts
import { setMetaCacheIdentity } from "@atscript/ui";

setMetaCacheIdentity(user && `${user.id}:${user.role}`); // after every sign-in, sign-out and reload of the user
```

- A table that appears again shows its view at once, without a request. Views older than 30 seconds are loaded again in
  the background. This updates the menu. It does not apply the default view a second time.
- After a save, the other tables with the same `tableKey` have the change too, also in other tabs of this user.
- Another id empties this memory, so nobody sees the private views of the user before. That only works if you call the
  function at every change of the user. See [Rows from Your Own Server](/tables/query-function).
- A failed request is not kept: the next table asks again. The views of the 100 tables used last are kept.

`setPresetsCacheMaxAge(ms)` of `@atscript/ui-table` changes the 30 seconds: `0` always loads in the background, a
negative number turns the memory off. After you have changed views on the server without this endpoint, call
`invalidatePresetsCache()`. Details: [Presets & Preferences](/api/ui-table-presets#presets-session-cache).

## When a write fails {#when-a-preset-write-fails}

The name is taken, the limit is reached, the network is gone. In the built-in menu, the form of "Save as…" and the
dialog of "Manage presets…" stay open and show the reason.

With [buttons of your own](/tables/presets#a-picker-of-your-own) every function that writes rejects. The reason is also
in the state, as `preset.lastError`, until the next write begins:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { preset } = useTableContext().state;
const name = ref("");

async function save() {
  try {
    await preset.saveAs(name.value);
    name.value = "";
  } catch {
    // `preset.lastError` has the reason, shown below
  }
}
</script>

<template>
  <form @submit.prevent="save">
    <input v-model="name" aria-label="Name of the view" required />
    <button>Save</button>
    <p v-if="preset.lastError.value" role="alert">{{ preset.lastError.value.message }}</p>
  </form>
</template>
```

:::

::: react

```tsx
import { useState, type FormEvent } from "react";
import { useTableContext, useTableState } from "@atscript/react-table";

export function SaveView() {
  const table = useTableContext();
  const error = useTableState((state) => state.preset.lastError);
  const [name, setName] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await table.preset.saveAs(name);
      setName("");
    } catch {
      // `preset.lastError` has the reason, shown below
    }
  }

  return (
    <form onSubmit={save}>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Name of the view"
        required
      />
      <button>Save</button>
      {error && <p role="alert">{error.message}</p>}
    </form>
  );
}
```

:::

`preset.batch(async () => { … })` puts several writes together: the views are loaded once at the end, and a failure stays
in `lastError` until the whole batch is over. The codes of the answers are in
[Messages & Error Codes](/api/errors#presets).

## Next steps

- [Saved Views](/tables/presets)
- [Fields Hidden by Role](/tables/hidden-fields): a view of somebody who sees more fields
- [The Table in the Address](/tables/url-state)
