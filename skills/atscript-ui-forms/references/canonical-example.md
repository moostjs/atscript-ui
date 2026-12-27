# An edit page from start to end

One component that loads a stored order, saves only what changed, keeps what is typed during the save, handles a second user and shows the errors of the server at their fields. Copy it and change the names. It needs a server for the table: [server.md](../../atscript-ui/references/server.md).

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

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string

    // counted up by the server at each save, never shown
    @db.column.version
    version: number
}
```

## Vue

```vue
<!-- src/OrderEditor.vue: <OrderEditor :key="id" :id="id" :client="client" /> -->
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

// client: made once, new Client<typeof Order>("/api/orders")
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
  const sent = deepClone(formData); // the container, not the data of @submit
  try {
    await props.client.update({ id: props.id, ...patch });
    form.value!.rebase(sent); // this is stored; what was typed since stays a change
    const fresh = await props.client.one(props.id).catch(() => null); // has the new version
    if (fresh) form.value!.rebaseOnto({ value: fresh });
    notice.value = form.value!.isDirty ? "Saved, but not what you typed since." : "Saved.";
  } catch (error) {
    if (isStale(error)) await takeOver().catch(show);
    else show(error);
  } finally {
    saving = false;
  }
}

// somebody else has saved or deleted the order since it was loaded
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

## React

```tsx
// src/order-editor.tsx: <OrderEditor key={id} id={id} client={client} />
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

// client: made once, outside, new Client<typeof Order>("/api/orders")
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
    const sent = form.getState().data; // not the data of onSubmit
    try {
      await client.update({ id, ...patch });
      form.rebase(sent); // this is stored; what was typed since stays a change
      const fresh = await client.one(id).catch(() => null); // has the new version
      if (fresh) form.rebaseOnto(fresh);
      setNotice(form.getState().isDirty ? "Saved, but not what you typed since." : "Saved.");
    } catch (error) {
      if (isStale(error)) await takeOver().catch(show);
      else show(error);
    } finally {
      saving.current = false;
    }
  }

  // somebody else has saved or deleted the order since it was loaded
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

## What must stay when you change it

1. **One save at a time**, and no request for an empty patch.
2. The copy is made **before** the request; `rebase(sent)` comes before `rebaseOnto(fresh)`. Without the copy, text typed during the save counts as saved and is lost.
3. The answer to a save has no new version. When reading the row again fails, the next save is refused and takes the row over.
4. After a conflict the next save **replaces** the fields in `conflicts`: say so, and let the user press Save. Never send it by itself.
5. No answer (`TransportError`): the changes stay in the form, and saving again is safe because of the version.
6. The form is on the page before the row, locked by `loading`. With no row it stays locked.

Without `@db.column.version` the last save wins, and a save of a deleted order counts as saved: look at `matchedCount` of the answer.

**A rule of the server at a field:** in the controller `checkWrite` throws `new ValidatorError([{ path: "note", message: "…" }])` (`@atscript/typescript/utils`); see the skill `atscript-db`.

Undo button, number of changes, what the patch holds: [form-change-tracking.md](form-change-tracking.md).
