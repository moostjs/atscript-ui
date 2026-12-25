---
description: Load a row into a form, save it, and tell a user when somebody else has changed the same row in the meantime, in place of overwriting it.
---

# Edit Forms and Concurrent Changes

Two people open the same order. One sets it to paid, the other corrects the note. Without a check, whoever saves last
writes the whole old order back, and the payment is gone. With a version in the model, the second save is refused, and your
form can say so.

## A version in the model

```atscript
// src/order.as
@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    id: number.int

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Due'
    due: string.date

    @meta.label 'Note'
    note?: string

    @db.column.version // [!code highlight]
    version: number.int
}
```

The database counts it up at every change. The number comes with each row, and the form sends it back with the changes.
The user sees it nowhere: forms and tables leave the field out. How the check works on the server, and what the version
starts with for old rows, is in [Save Without Overwriting Others](https://db.atscript.dev/http/concurrency).

::: warning The server checks only what is sent
A change without the version is always saved. Send it from your own code too, or let the server
[refuse a change without it](https://db.atscript.dev/http/concurrency#occ-over-http).
:::

## The form

The page `/orders/:id` loads one order, and saves it with the [HTTP client](https://db.atscript.dev/http/client):

::: vue

```vue
<!-- src/EditOrder.vue -->
<script setup lang="ts">
import { ref, watch } from "vue";
import { Client, VersionMismatchError } from "@atscript/db-client";
import { createFormDef } from "@atscript/ui";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const props = defineProps<{ id: number }>();
const emit = defineEmits<{ saved: [] }>();

const client = new Client<typeof Order>("/api/orders");
const def = createFormDef(Order, { mode: "edit" });
const types = createDefaultTypes();

const formData = ref<{ value: Order }>();
const error = ref("");
const isOutdated = ref(false);
const isSaving = ref(false);

async function load() {
  formData.value = undefined;
  error.value = "";
  isOutdated.value = false;
  const { id } = props;
  try {
    const order = await client.one(id);
    if (id !== props.id) return; // another order was asked for meanwhile
    if (order) formData.value = { value: order as Order };
    else error.value = "There is no such order.";
  } catch {
    if (id === props.id) error.value = "The order did not load.";
  }
}
watch(() => props.id, load, { immediate: true });

async function save(order: Order) {
  error.value = "";
  isSaving.value = true;
  try {
    await client.update(order);
    emit("saved");
  } catch (reason) {
    isOutdated.value = reason instanceof VersionMismatchError;
    error.value = isOutdated.value
      ? "Somebody else has changed this order. Load it again and repeat your changes."
      : (reason as Error).message;
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <p v-if="error" role="alert">
    {{ error }}
    <button v-if="isOutdated || !formData" type="button" @click="load">Load again</button>
  </p>
  <AsForm
    v-if="formData"
    :def="def"
    :form-data="formData"
    :types="types"
    :loading="isSaving"
    @submit="save"
  />
</template>
```

:::

::: react

```tsx
// src/EditOrder.tsx
import { useEffect, useState } from "react";
import { Client, VersionMismatchError } from "@atscript/db-client";
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { createFormDef } from "@atscript/ui";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const def = createFormDef(Order, { mode: "edit" });
const types = createDefaultTypes();

interface EditOrderProps {
  id: number;
  onSaved: () => void;
}

/** Render it with `key={id}`: another order is another form. */
export function EditOrder({ id, onSaved }: EditOrderProps) {
  const [attempt, setAttempt] = useState(0);
  const [formData, setFormData] = useState<{ value: Order }>();
  const [error, setError] = useState("");
  const [isOutdated, setOutdated] = useState(false);
  const [isSaving, setSaving] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    client.one(id).then(
      (order) => {
        if (!isCurrent) return;
        if (order) setFormData({ value: order as Order });
        else setError("There is no such order.");
      },
      () => isCurrent && setError("The order did not load."),
    );
    return () => {
      isCurrent = false;
    };
  }, [id, attempt]);

  function loadAgain() {
    setFormData(undefined);
    setError("");
    setOutdated(false);
    setAttempt(attempt + 1);
  }

  async function save(order: Order) {
    setError("");
    setSaving(true);
    try {
      await client.update(order);
      onSaved();
    } catch (reason) {
      const isMismatch = reason instanceof VersionMismatchError;
      setOutdated(isMismatch);
      setError(
        isMismatch
          ? "Somebody else has changed this order. Load it again and repeat your changes."
          : (reason as Error).message,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {error && (
        <p role="alert">
          {error} {(isOutdated || !formData) && <button onClick={loadAgain}>Load again</button>}
        </p>
      )}
      {formData && (
        <AsForm def={def} formData={formData} types={types} loading={isSaving} onSubmit={save} />
      )}
    </>
  );
}
```

:::

- **`mode: "edit"`** says that the row exists already. Fields that the server sets at every change, such as
  `number.timestamp.updated`, are then read-only and not sent. A field that the user empties is sent as empty, so that the
  old value goes away.
- **`loading`** holds the form while the change is on its way. Without it a double click on the button sends it twice, and
  the second one is refused as if somebody else had changed the order.
- **"Load again" drops what the user has typed.** So the message asks for it, and nothing happens by itself. To keep the
  changes and bring in the new row, use [change tracking](/forms/saving-edits#folding-in-fresh-server-data-rebaseonto).
- `currentVersion` of the error is the version the row has now.

## After the save {#after-the-save}

The form still has the version that it loaded. A second save from the same form is refused, although nobody else changed
anything. So do one of these:

- Leave the page after the save, as with `saved` above.
- Load the row again.
- Keep the form open with [change tracking](/forms/saving-edits#after-a-successful-save-rebase). It sends only the
  fields that have changed, takes over the new version, and keeps what the user types during the save.

A save without any change counts up the version too, and refuses everybody else who has the row open. Change tracking
knows when there is nothing to save.

## A form for any table {#from-meta}

When the page does not know the model, or the server [hides fields](/tables/hidden-fields) from some users, take the type
from `/meta`:

::: danger Load a type only from a server you trust
A type can bring functions as text, which the form runs in the browser of your user.
:::

```ts
import type { Client } from "@atscript/db-client";
import { createFormDef, deserializeServedType } from "@atscript/ui";

export async function formOf(client: Client) {
  const meta = await client.meta();
  return createFormDef(deserializeServedType(meta.type), {
    mode: "edit",
    metaFields: meta.fields,
  });
}
```

With `metaFields`, a field that this user may not write is read-only and not sent.

## Next steps

- [Change Tracking](/forms/change-tracking): send only what has changed
- [Errors of the Server](/forms/errors): show them at the fields
- [`createFormDef`](/api/ui-forms#createformdef)
