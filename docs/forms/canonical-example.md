---
description: One complete edit page for a stored order, with Vue and React - load it, save only what changed, handle a second person who edits it too, and show the errors of the server at their fields.
---

# An Edit Page from Start to End

A page that edits a stored order has more to do than to show a form: it loads the row, sends what changed, and tells the user when the server says no or somebody else was faster. This page has one component that does all of it. Copy it and change the names.

It needs the server of [A Server for Tables and Forms](/guide/server).

## 1. The type

```atscript
// src/order.as
@meta.label 'Order'
@db.table 'orders'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Tracking code'
    trackingCode?: string

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string

    // The server counts it up at each save. No form shows it.
    @db.column.version
    version: number
}
```

[`version`](https://db.atscript.dev/http/concurrency) is what makes two people safe from each other: the form sends back the version that it has loaded, and the server refuses the save when the row has another one by now.

## 2. A rule on the server

Some rules only the server can check. Here a shipped order needs a tracking code. [`checkWrite()`](https://db.atscript.dev/http/write-hooks#checkwrite) looks at the rows after the write, and undoes it when it throws:

```ts
// src/server/orders.controller.ts
import { AsDbController, TableController, type TDbWriteCheckContext } from "@atscript/moost-db";
import { ValidatorError } from "@atscript/typescript/utils";
import type { Order } from "../order.as";
import { orders } from "./db";

@TableController(orders, "orders")
export class OrdersController extends AsDbController<typeof Order> {
  protected override async checkWrite(ctx: TDbWriteCheckContext) {
    const wrong = await ctx.count({
      $and: [
        { $or: [...ctx.filters] },
        { status: "shipped" },
        { $or: [{ trackingCode: { $exists: false } }, { trackingCode: "" }] },
      ],
    });
    if (wrong > 0) {
      throw new ValidatorError([{ path: "trackingCode", message: "A shipped order needs one" }]);
    }
  }
}
```

The entry names the field, so the form can show the message there. More such rules: [Recipes for Write Rules](https://db.atscript.dev/http/write-rules).

## 3. The component

::: vue

```vue
<!-- src/OrderEditor.vue -->
<script setup lang="ts">
import { deepClone, serverErrors } from "@atscript/ui";
import {
  type Client,
  ClientError,
  type PatchOf,
  TransportError,
  VersionMismatchError,
} from "@atscript/db-client";
import {
  AsForm,
  type AsFormExposed,
  createAsFormDef,
  createDefaultTypes,
} from "@atscript/vue-form";
import { ref } from "vue";
import { Order } from "./order.as";

// Use it with `:key="id"`, so that each order gets a form of its own.
const props = defineProps<{ id: number; client: Client<typeof Order> }>();

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });

const form = ref<AsFormExposed<typeof formData>>();
const loading = ref(true);
const errors = ref<Record<string, string>>({});
const notice = ref("");
let saving = false;

async function load() {
  try {
    const row = await props.client.one(props.id);
    if (!row) {
      notice.value = "There is no such order.";
      return;
    }
    formData.value = row;
    loading.value = false;
  } catch {
    notice.value = "The order could not be loaded.";
  }
}
void load();

async function save() {
  if (saving) return; // one save at a time
  const patch = form.value!.getPatch<PatchOf<typeof Order>>();
  if (Object.keys(patch).length === 0) {
    notice.value = "Nothing has changed.";
    return;
  }
  saving = true;
  errors.value = {};
  notice.value = "";
  const sent = deepClone(formData); // the user can type on during the save
  try {
    await props.client.update({ id: props.id, ...patch });
    form.value!.rebase(sent);
    // The new version. When this fails, the next save is refused and takes over the row.
    const fresh = await props.client.one(props.id).catch(() => null);
    if (fresh) form.value!.rebaseOnto({ value: fresh });
    notice.value = form.value!.isDirty ? "Saved, but not what you typed since." : "Saved.";
  } catch (error) {
    if (isStale(error)) await takeOver().catch(show);
    else show(error);
  } finally {
    saving = false;
  }
}

// Somebody else has saved or deleted this order since it was loaded.
function isStale(error: unknown) {
  return (
    error instanceof VersionMismatchError || (error instanceof ClientError && error.status === 404)
  );
}
async function takeOver() {
  const fresh = await props.client.one(props.id);
  if (!fresh) {
    notice.value = "Somebody has deleted this order.";
    return;
  }
  const { conflicts } = form.value!.rebaseOnto({ value: fresh });
  notice.value = conflicts.length
    ? `Somebody else has changed this too: ${conflicts.join(", ")}. Save again to replace it.`
    : "Somebody else has changed this order. Check it and save again.";
}

function show(error: unknown) {
  const found: Record<string, string> = {};
  if (error instanceof ClientError) {
    const { value: data } = formData;
    const refused = serverErrors(error.errors, { type: def.type, data });
    for (const { path, message } of refused) found[path || "__form"] = message;
  }
  if (Object.keys(found).length === 0) {
    found.__form =
      error instanceof TransportError
        ? "The server did not answer. Try again."
        : "The order could not be saved.";
  }
  errors.value = found;
}
</script>

<template>
  <p v-if="notice" role="status">{{ notice }}</p>
  <AsForm
    ref="form"
    :def="def"
    :form-data="formData"
    :types="types"
    :errors="errors"
    :loading="loading"
    track-changes
    @submit="save"
    @error="notice = ''"
  />
</template>
```

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { Client } from "@atscript/db-client";
import type { Order } from "./order.as";
import OrderEditor from "./OrderEditor.vue";

const client = new Client<typeof Order>("/api/orders");
const id = Number(location.pathname.split("/").pop()); // /orders/1
</script>

<template>
  <OrderEditor :id="id" :key="id" :client="client" />
</template>
```

:::

::: react

```tsx
// src/order-editor.tsx
import {
  type Client,
  ClientError,
  type PatchOf,
  TransportError,
  VersionMismatchError,
} from "@atscript/db-client";
import { serverErrors } from "@atscript/ui";
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { useEffect, useRef, useState } from "react";
import { Order } from "./order.as";

const types = createDefaultTypes();

// Use it with `key={id}`, so that each order gets a form of its own.
export function OrderEditor({ id, client }: { id: number; client: Client<typeof Order> }) {
  const [row, setRow] = useState<Order>(); // as it was loaded first
  const [errors, setErrors] = useState<Record<string, string>>();
  const [notice, setNotice] = useState("");
  const saving = useRef(false);

  const { def, formData } = useAsFormDef(Order, { data: row, mode: "edit" });
  const form = useAsForm({
    def,
    formData,
    errors,
    loading: !row,
    trackChanges: true,
    onSubmit: save,
    onError: () => setNotice(""),
  });

  useEffect(() => {
    let gone = false;
    client.one(id).then(
      (found) => {
        if (gone) return;
        if (found) setRow(found);
        else setNotice("There is no such order.");
      },
      () => gone || setNotice("The order could not be loaded."),
    );
    return () => {
      gone = true;
    };
  }, [client, id]);

  async function save() {
    if (saving.current) return; // one save at a time
    const patch = form.getPatch<PatchOf<typeof Order>>();
    if (Object.keys(patch).length === 0) {
      setNotice("Nothing has changed.");
      return;
    }
    saving.current = true;
    setErrors(undefined);
    setNotice("");
    const sent = form.getState().data; // the user can type on during the save
    try {
      await client.update({ id, ...patch });
      form.rebase(sent);
      // The new version. When this fails, the next save is refused and takes over the row.
      const fresh = await client.one(id).catch(() => null);
      if (fresh) form.rebaseOnto(fresh);
      setNotice(form.getState().isDirty ? "Saved, but not what you typed since." : "Saved.");
    } catch (error) {
      if (isStale(error)) await takeOver().catch(show);
      else show(error);
    } finally {
      saving.current = false;
    }
  }

  // Somebody else has saved or deleted this order since it was loaded.
  function isStale(error: unknown) {
    return (
      error instanceof VersionMismatchError ||
      (error instanceof ClientError && error.status === 404)
    );
  }
  async function takeOver() {
    const fresh = await client.one(id);
    if (!fresh) {
      setNotice("Somebody has deleted this order.");
      return;
    }
    const { conflicts } = form.rebaseOnto(fresh);
    setNotice(
      conflicts.length
        ? `Somebody else has changed this too: ${conflicts.join(", ")}. Save again to replace it.`
        : "Somebody else has changed this order. Check it and save again.",
    );
  }

  function show(error: unknown) {
    const found: Record<string, string> = {};
    if (error instanceof ClientError) {
      const { data } = form.getState();
      const refused = serverErrors(error.errors, { type: def.type, data });
      for (const { path, message } of refused) found[path || "__form"] = message;
    }
    if (Object.keys(found).length === 0) {
      found.__form =
        error instanceof TransportError
          ? "The server did not answer. Try again."
          : "The order could not be saved.";
    }
    setErrors(found);
  }

  return (
    <>
      {notice && <p role="status">{notice}</p>}
      <AsForm form={form} types={types} />
    </>
  );
}
```

```tsx
// src/App.tsx
import { Client } from "@atscript/db-client";
import type { Order } from "./order.as";
import { OrderEditor } from "./order-editor";

const client = new Client<typeof Order>("/api/orders");

export default function App() {
  const id = Number(location.pathname.split("/").pop()); // /orders/1
  return <OrderEditor key={id} id={id} client={client} />;
}
```

:::

## What it does, step by step

### Load

The form is on the page at once, locked by `loading` until the row is there. When the row does not come, it stays locked, and the page says why. `mode: "edit"` says that the form changes a stored row: a text that the user empties is [stored as empty](/forms/optional-fields), and fields that belong to the server are not sent.

### Save only what changed

The submit gives you the whole order, but the page does not use it. `getPatch()` has the changed fields only, with the version that was loaded:

```js
{ status: "paid", $cas: { version: 3 } }
```

When nothing changed, it is `{}`, and no request goes out. Do not send an unchanged order: it would count as a change for everybody else who has it open.

### Type on during the save

The form stays open while the request runs. `sent` is a copy of the data from the moment of the save. After it, `rebase(sent)` says "this is stored now", so what was typed since counts as a new change. Then the row is read once more, as the answer to a save does not have the new version. Without this the next save would be refused.

Until all of this is done, a second click on Save does nothing. So the page says when something is still unsaved: a plain "Saved." would let the user leave and lose it.

### A second person

When the row has changed since it was loaded, the server answers `409`, and the client throws a `VersionMismatchError`. The page then reads the row and calls `rebaseOnto()`: fields that the user has not touched take the new values, and the user's own changes stay. `conflicts` names the fields that both have changed.

::: picture
![The form of an order. Above it stands "Somebody else has changed this too: note. Save again to replace it." Status and Tracking code have new values, and the note has a blue bar at its left side.](/pictures/forms-conflict.webp)

The user has written a note. Meanwhile somebody else has sent the order off, and changed the note too.

1. **The page names the conflict**, from `conflicts`.
2. **The new values** of fields that the user has not touched.
3. **The note of the user** is still there, [marked as changed](./changed-marks).
4. **The next save** goes through and replaces the other note, so tell the user before.

:::

When somebody has deleted the order, the answer to the save is a `404`. The page then finds no row, and says so.

### Errors of the server {#server-field-errors-land-on-the-fields}

`error.errors` lists what the server refused, each with the path of its field. In `errors` of the form each message shows at its field, and goes away when the user changes it. A message under `__form` shows above the button.

A `TransportError` means that no answer came, so nobody knows whether the order was saved. The changes stay in the form. Saving again is safe: if the first save did get through, the second one is refused as a conflict, and the page takes over the stored row.

## Next steps

- [Save and Conflicts](/forms/saving-edits): the choices behind `rebase()` and `rebaseOnto()`.
- [Keep Unfinished Work](/forms/keep-unfinished): this page, when the user goes on tomorrow.
- [Change Tracking](/forms/change-tracking): a button to discard, and a list of what changed.
- [Errors from the Server](/forms/errors): where a message shows when its field is hidden.
- [Refresh and Failures](/tables/refresh): show the change in the table next to the form.
