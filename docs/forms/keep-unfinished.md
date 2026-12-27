---
description: Keep what a user has typed but not saved, in Vue and React - store it in the browser or on your server, put it back into the form later, merge it with a record that somebody else has changed, and ask before the page is left.
---

# Keep Unfinished Work

Somebody has filled in half of an order, and the phone rings. Tomorrow, or after a reload, they want to go on. Meanwhile a colleague may have changed the same order.

This page shows how your app does it, with a few lines around the form. We leave the storing to you on purpose: you know best where unfinished work belongs, how long it stays, and who may see it.

## What to keep {#what}

Two things, both plain JSON:

| Keep       | It is                                  | What for                                             |
| ---------- | -------------------------------------- | ---------------------------------------------------- |
| **`base`** | the order as it was loaded             | says what the user has changed, and what others have |
| **`data`** | the data of the form, as it stands now | goes back into the form                              |

The data alone is not enough for a stored order. Nobody could tell then whether "Ring twice" was typed by the user or was there before.

## The three calls {#calls}

To go on, load the order as it is today, and then in this order:

::: vue

```ts fragment
formData.value = kept.data; // 1. put the data back
form.value!.rebase({ value: kept.base }); // 2. say what it was made from
const { conflicts } = form.value!.rebaseOnto({ value: row }); // 3. merge it with the order of today
```

:::

::: react

```tsx fragment
const { def, formData } = useAsFormDef(Order, { data: kept?.data ?? row, mode: "edit" }); // 1. put the data back
const form = useAsForm({ def, formData, trackChanges: true });

useLayoutEffect(() => {
  if (!kept) return;
  form.rebase(kept.base); // 2. say what it was made from
  const { conflicts } = form.rebaseOnto(row); // 3. merge it with the order of today
}, [form, kept, row]);
```

:::

::: picture

```sequence
Kept work | Form | Server
Kept work -> Form: 1. the data
Kept work -> Form: 2. the base
Form: knows what the user has changed
Server -> Form: 3. the order of today
Form: has both, merged
```

1. **The data** goes back into the form.
2. **`rebase(base)`** compares it with the order as it was loaded then. What differs is the work of the user.
3. **`rebaseOnto(row)`** puts this work on top of the order as it is today.

:::

Then the form has the changes of the user on top of the new order, `conflicts` names the fields that [both have changed](./saving-edits#folding-in-fresh-server-data-rebaseonto), and the next patch has the new version.

::: warning Do not leave out step 2
Data that comes into an untouched form counts as loaded. Without `rebase(base)` the form says that nothing has changed, the patch is empty, and the work of the user is never saved.
:::

## A page that does it {#page}

It edits the `Order` of [An Edit Page from Start to End](./canonical-example), which also has the error messages that are left out here. Its type needs a [version](./saving-edits#optimistic-concurrency-cas).

Where the work is kept is in one file. Here it is the browser:

```ts
// src/kept-work.ts
import type { Order } from "./order.as";

export interface KeptWork {
  base: Order;
  data: Order;
}

export function readKept(key: string): KeptWork | undefined {
  const text = localStorage.getItem(key);
  return text ? JSON.parse(text) : undefined;
}

export function keep(key: string, work: KeptWork) {
  localStorage.setItem(key, JSON.stringify(work));
}

export function forget(key: string) {
  localStorage.removeItem(key);
}
```

::: vue

```vue
<!-- src/OrderEditor.vue -->
<script setup lang="ts">
import { type Client, type PatchOf, VersionMismatchError } from "@atscript/db-client";
import { deepClone } from "@atscript/ui";
import {
  AsForm,
  type AsFormExposed,
  createAsFormDef,
  createDefaultTypes,
} from "@atscript/vue-form";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { forget, keep, readKept } from "./kept-work";
import { Order } from "./order.as";
import { userId } from "./session"; // your own

// Use it with `:key="id"`, so that each order gets a form of its own.
const props = defineProps<{ id: number; client: Client<typeof Order> }>();

const KEY = `${userId}:order:${props.id}`;
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });
const form = ref<AsFormExposed<typeof formData>>();
const loading = ref(true);
const notice = ref("");
let base: Order | undefined; // the order that the form was made from

onMounted(async () => {
  const row = await props.client.one(props.id);
  if (!row) return;
  const kept = readKept(KEY);
  if (kept) {
    notice.value = "You go on where you stopped.";
    formData.value = kept.data;
    form.value!.rebase({ value: kept.base });
    merge(row);
  } else {
    formData.value = deepClone(row); // the form changes its data in place
    base = row;
  }
  loading.value = false;
});

function merge(row: Order) {
  const { conflicts } = form.value!.rebaseOnto({ value: row });
  base = row;
  if (conflicts.length)
    notice.value = `Somebody else has changed this too: ${conflicts.join(", ")}`;
}

// A second after the last key, and when the page is left.
let timer: ReturnType<typeof setTimeout> | undefined;
watch(formData, () => {
  clearTimeout(timer);
  timer = setTimeout(store, 1000);
});
onBeforeUnmount(store);

function store() {
  clearTimeout(timer);
  if (!base) return; // not loaded yet
  if (form.value!.isDirty) keep(KEY, { base, data: formData.value });
  else forget(KEY);
}

async function save() {
  const patch = form.value!.getPatch<PatchOf<typeof Order>>();
  const sent = deepClone(formData);
  try {
    await props.client.update({ id: props.id, ...patch });
    form.value!.rebase(sent);
    base = sent.value;
    notice.value = "Saved.";
  } catch (error) {
    if (!(error instanceof VersionMismatchError)) throw error;
    notice.value = "Somebody else has changed this order. Check it and save again.";
  }
  const fresh = await props.client.one(props.id);
  if (fresh) merge(fresh);
  store(); // forgets it, unless there is something new
}
</script>

<template>
  <p v-if="notice" role="status">{{ notice }}</p>
  <AsForm
    ref="form"
    :def="def"
    :form-data="formData"
    :types="types"
    :loading="loading"
    track-changes
    @submit="save"
  />
</template>
```

:::

::: react

```tsx
// src/order-editor.tsx
import { type Client, type PatchOf, VersionMismatchError } from "@atscript/db-client";
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { forget, keep, readKept } from "./kept-work";
import { Order } from "./order.as";
import { userId } from "./session"; // your own

const types = createDefaultTypes();

// Use it with `key={id}`, so that each order gets a form of its own.
export function OrderEditor({ id, client }: { id: number; client: Client<typeof Order> }) {
  const [row, setRow] = useState<Order>();
  useEffect(() => {
    void client.one(id).then((found) => found && setRow(found));
  }, [client, id]);
  return row ? <OrderForm row={row} client={client} /> : <p>Loading…</p>;
}

function OrderForm({ row, client }: { row: Order; client: Client<typeof Order> }) {
  const key = `${userId}:order:${row.id}`;
  const [kept] = useState(() => readKept(key));
  const [notice, setNotice] = useState(kept ? "You go on where you stopped." : "");
  const base = useRef(row); // the order that the form was made from

  const { def, formData } = useAsFormDef(Order, { data: kept?.data ?? row, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });

  const merge = useCallback(
    (fresh: Order) => {
      const { conflicts } = form.rebaseOnto(fresh);
      base.current = fresh;
      if (conflicts.length)
        setNotice(`Somebody else has changed this too: ${conflicts.join(", ")}`);
    },
    [form],
  );
  useLayoutEffect(() => {
    if (!kept) return;
    form.rebase(kept.base);
    merge(row); // what both have changed is known only now
  }, [form, kept, merge, row]);

  const store = useCallback(() => {
    const { isDirty, data } = form.getState();
    if (isDirty) keep(key, { base: base.current, data });
    else forget(key);
  }, [form, key]);
  // A second after the last key, and when the page is left.
  const data = useAsFormState((state) => state.data, form);
  useEffect(() => {
    const timer = setTimeout(store, 1000);
    return () => clearTimeout(timer);
  }, [data, store]);
  useEffect(() => store, [store]);

  async function save() {
    const patch = form.getPatch<PatchOf<typeof Order>>();
    const sent = form.getState().data;
    try {
      await client.update({ id: row.id, ...patch });
      form.rebase(sent);
      base.current = sent;
      setNotice("Saved.");
    } catch (error) {
      if (!(error instanceof VersionMismatchError)) throw error;
      setNotice("Somebody else has changed this order. Check it and save again.");
    }
    const fresh = await client.one(row.id);
    if (fresh) merge(fresh);
    store(); // forgets it, unless there is something new
  }

  return (
    <>
      {notice && <p role="status">{notice}</p>}
      <AsForm form={form} types={types} />
    </>
  );
}
```

:::

- **The app has its own copy of the base, and renews it** with each `rebase()` and each `rebaseOnto()`. An old base can name the user's own last save as the change of somebody else.
- **`isDirty` cleans up.** After a save, or when the user has taken all changes back, nothing is left to keep.
- **When the tab is closed**, the last second of typing can be missing, as the timer has not run yet.
- **The user should see it.** Say that the form shows unfinished work, and give a way out: `revert()` goes back to the order as it is stored, and then nothing is kept either.
- **Offer the unfinished work of a deleted order** if it matters to you. This page finds no order then, and leaves the kept work where it is.

## What not to keep {#secrets}

::: danger Take out what is secret
What a user types into a [`@db.writeOnly`](./patch-rules#write-only-fields) field, such as an API key, is in the data. Everybody who opens the tools of this browser can read it there. Leave it out before you store:

```ts
const { apiKey, ...safe } = work.data;
localStorage.setItem(key, JSON.stringify({ base: work.base, data: safe }));
```

The user types it again. If they do not, the stored one stays.
:::

- **On a shared computer** the next user has the same browser. So the key has the id of the user. Delete the kept work when somebody signs out, or keep it on your server.
- **After a release** the type may have other fields. Put a number into the key, such as `v2:`, when the old data does not fit any more.
- **Do not keep a patch instead.** `getPatch()` is made for the server, and no form can read it back.

## On your server {#server}

Then the work is there on every device. A small table is enough, with a row for each user and order:

```atscript
// src/kept-row.as
@db.table 'kept_work'
export interface KeptRow {
    @meta.id
    owner: string

    @meta.id
    key: string

    work: string
}
```

```ts
// src/server/kept.controller.ts
import { Body, Delete, Get, Put } from "@moostjs/event-http";
import { Controller, Param } from "moost";
import { currentUser } from "./auth"; // your own: reads the session or the token
import { db } from "./db";
import { KeptRow } from "../kept-row.as";

const table = db.getTable(KeptRow);
const ownerId = async () => (await currentUser()).id;

@Controller("kept")
export class KeptController {
  @Get(":key")
  async read(@Param("key") key: string) {
    const row = await table.findOne({ filter: { owner: await ownerId(), key }, controls: {} });
    return { work: row ? JSON.parse(row.work) : null };
  }

  @Put(":key")
  async keep(@Param("key") key: string, @Body() work: object) {
    const row = { owner: await ownerId(), key, work: JSON.stringify(work) };
    const { conflict } = await table.insertOne(row, { onConflict: "ignore" });
    if (conflict) await table.updateOne(row);
  }

  @Delete(":key")
  async forget(@Param("key") key: string) {
    await table.deleteMany({ owner: await ownerId(), key });
  }
}
```

The owner comes from the session and never from the request, so nobody reads the work of others. Register the controller, and name the table in [`syncSchema()`](/guide/server). In the browser the three functions of `kept-work.ts` then call it, and the page waits for `readKept()` together with the order:

```ts fragment
const url = (key: string) => `/api/kept/${encodeURIComponent(key)}`;

export async function readKept(key: string): Promise<KeptWork | null> {
  const answer = await fetch(url(key));
  return (await answer.json()).work;
}
export const keep = (key: string, work: KeptWork) =>
  fetch(url(key), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(work),
  });
export const forget = (key: string) => fetch(url(key), { method: "DELETE" });
```

It is your table, so the rest is easy: a page "My unfinished orders", a limit in days, or a colleague who takes over.

## A new order {#new}

A new order has nobody else who changes it, so step 3 falls away. The base is the form as it starts, with its defaults:

::: vue

```ts fragment
const { def, formData } = createAsFormDef(Order);
const base = deepClone(formData.value);

onMounted(() => {
  const kept = readKept(KEY); // `${userId}:order:new`
  if (!kept) return;
  formData.value = kept.data;
  form.value!.rebase({ value: kept.base });
});
```

After the insert, call `form.value!.rebase()` and `forget(KEY)`.

:::

::: react

```tsx fragment
const { def, formData } = useAsFormDef(Order, { data: kept?.data });
const form = useAsForm({ def, formData, trackChanges: true, onSubmit: insert });
const base = useRef<Order>(undefined);

useLayoutEffect(() => {
  base.current ??= kept?.base ?? form.getState().data;
  if (kept) form.rebase(kept.base);
}, [form, kept]);
```

After the insert, call `form.rebase()` and `forget(key)`.

:::

Without a base the data goes back into the form as well. Only `isDirty` is `false` then, until the user types again: do not delete the kept work because of it.

## Ask before the page is left {#leave}

A page that keeps the work needs no question. One that does not can ask. `isDirty` knows whether there is something to lose:

::: vue

```ts fragment
import { onBeforeRouteLeave } from "vue-router";

onBeforeRouteLeave(() => !form.value?.isDirty || confirm("Leave without saving?"));
```

:::

::: react

```tsx fragment
import { useBlocker } from "react-router";

const blocker = useBlocker(() => form.getState().isDirty);
useEffect(() => {
  if (blocker.state !== "blocked") return;
  if (confirm("Leave without saving?")) blocker.proceed();
  else blocker.reset();
}, [blocker]);
```

`useBlocker` needs a router made with [`createBrowserRouter()`](https://reactrouter.com/api/hooks/useBlocker).

:::

The router does not see that somebody closes the tab or loads the page again. For this, the browser has a question of its own, in its own words:

::: vue

```ts fragment
const ask = (event: BeforeUnloadEvent) => {
  if (form.value?.isDirty) event.preventDefault();
};
onMounted(() => addEventListener("beforeunload", ask));
onBeforeUnmount(() => removeEventListener("beforeunload", ask));
```

:::

::: react

```tsx fragment
useEffect(() => {
  const ask = (event: BeforeUnloadEvent) => {
    if (form.getState().isDirty) event.preventDefault();
  };
  addEventListener("beforeunload", ask);
  return () => removeEventListener("beforeunload", ask);
}, [form]);
```

:::

On a phone this question often does not come, so there keeping the work is the safer way.

## Next steps

- [Save and Conflicts](./saving-edits): more about `rebase()` and `rebaseOnto()`
- [Actions](./actions): a button "Save for later" in the form
- [A step of a workflow](/workflows/recipes) that keeps what was typed on the server
