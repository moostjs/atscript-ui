---
description: Know what the user has changed in a form - switch the Save button on and off, send only the changed fields to the server, count the changes, and take them back.
---

# Change Tracking

When a user edits a stored order, you want to know what has changed: to keep the Save button off until there is something to save, to send only the changed fields, or to offer "Discard changes". With `trackChanges` the form remembers the data that was loaded and compares with it.

::: warning Do not send the whole order back
Somebody else may have changed another field in the meantime. The whole order would put the old value back. A patch with only the changed fields does not, and with [a version](./saving-edits#optimistic-concurrency-cas) the server also notices when both changed the same row.
:::

## Turn it on {#opt-in}

```atscript
// src/order.as
@db.table 'orders'
export interface Order {
    @meta.id
    @ui.form.hidden
    id: number

    @meta.label 'Due'
    due: string.date

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Note'
    note?: string

    @db.column.version
    version: number
}
```

::: vue

```vue
<!-- src/EditOrder.vue -->
<script setup lang="ts">
import { Client, type PatchOf } from "@atscript/db-client";
import {
  AsForm,
  type AsFormExposed,
  createAsFormDef,
  createDefaultTypes,
} from "@atscript/vue-form";
import { ref } from "vue";
import { Order } from "./order.as";

const props = defineProps<{ id: number }>();
const emit = defineEmits<{ saved: [] }>();

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });
const form = ref<AsFormExposed<typeof formData>>();
const loading = ref(true);

async function load() {
  const order = await client.one(props.id);
  if (!order) return;
  formData.value = order;
  loading.value = false;
}
void load();

async function save() {
  const patch = form.value!.getPatch<PatchOf<typeof Order>>(); // [!code highlight]
  await client.update({ id: props.id, ...patch });
  emit("saved");
}
</script>

<template>
  <AsForm
    ref="form"
    :def="def"
    :form-data="formData"
    :types="types"
    :loading="loading"
    track-changes
    hide-submit
    @submit="save"
  >
    <template #form.footer="{ isDirty, changes, revert }">
      <button :disabled="!isDirty">Save</button>
      <button type="button" :disabled="!isDirty" @click="revert()">Discard changes</button>
      <span v-if="isDirty">{{ changes.length }} changed</span>
    </template>
  </AsForm>
</template>
```

The footer is inside the form, so a button without a `type` submits it, and Enter in a field does the same.

:::

::: react

```tsx
// src/edit-order.tsx
import { Client, type PatchOf } from "@atscript/db-client";
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormContext,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { useEffect, useState } from "react";
import { Order } from "./order.as";

const client = new Client<typeof Order>("/api/orders");
const types = createDefaultTypes();

export function EditOrder({ id, onSaved }: { id: number; onSaved: () => void }) {
  const [order, setOrder] = useState<Order>();
  const { def, formData } = useAsFormDef(Order, { data: order, mode: "edit" });
  const form = useAsForm({ def, formData, loading: !order, trackChanges: true, onSubmit: save });

  useEffect(() => {
    let isCurrent = true;
    void client.one(id).then((found) => {
      if (isCurrent && found) setOrder(found);
    });
    return () => {
      isCurrent = false;
    };
  }, [id]);

  async function save() {
    const patch = form.getPatch<PatchOf<typeof Order>>(); // [!code highlight]
    await client.update({ id, ...patch });
    onSaved();
  }

  return <AsForm form={form} types={types} renderSubmit={() => <Buttons />} />;
}

function Buttons() {
  const { revert } = useAsFormContext();
  const changed = useAsFormState((state) => state.changes.length);
  return (
    <>
      <button disabled={!changed}>Save</button>
      <button type="button" disabled={!changed} onClick={() => revert()}>
        Discard changes
      </button>
      {changed > 0 && <span>{changed} changed</span>}
    </>
  );
}
```

`Buttons` is inside the form, so a button without a `type` submits it, and Enter in a field does the same.

:::

The example leaves the page after a save, and tells the user nothing when one fails. To stay on the page, and to handle a save that fails, see [Save and Conflicts](./saving-edits). [An Edit Page from Start to End](./canonical-example) has it all in one component.

- **A value that is typed back is no change.** The Save button goes off again.
- A `decimal` is compared as a number: `36` and `36.00` are the same.
- **`mode: "edit"`** says that the record is stored already. Without it, an optional field that the user empties counts as [left out](./optional-fields#emptied-inputs).

## What you get {#the-two-outputs}

| Name                | Is                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `isDirty`           | whether anything has changed                                                               |
| `changes`           | a list with `path`, `before` and `after` of each changed field                             |
| `getPatch()`        | the changes as [a patch for the server](./patch-rules), `{}` without a change              |
| `isDirtyPath(path)` | whether one field has changed, such as `"shipTo.city"`, or anything in the object `shipTo` |
| `revert()`          | takes the changes back                                                                     |

::: vue

You get them in the slots of the form and through its `ref`. A component inside the form asks for them with `useAsFormPatch()`:

```vue
<!-- src/ChangeCount.vue -->
<script setup lang="ts">
import { useAsFormPatch } from "@atscript/vue-form";

const { isDirty, changes } = useAsFormPatch();
</script>

<template>
  <span v-if="isDirty">{{ changes.length }} changed</span>
</template>
```

`useAsFormPatch()` throws when the form does not track changes. In the slots and through the `ref`, `isDirty` is `false` then, and `getPatch()` gives `{}`: a Save button that never comes on is a form without `track-changes`.

### All functions of the `ref` {#parent-template-ref-the-defineexpose-surface}

`AsFormExposed<typeof formData>` is the type of the `ref`. It also has `submit()`, `reset()`, `clearErrors()` and `setErrors()`: see [Submit, Reset and Load from Code](./form-control), and [the full list](/api/vue-form).

:::

::: react

In event handlers, take them from the handle that `useAsForm` returns. While rendering, read them with `useAsFormState`, so that the component follows the form. Inside the form it needs no argument, as in `Buttons` above. Outside of it, pass the handle: `useAsFormState((state) => state.isDirty, form)`.

Without `trackChanges`, `isDirty` is `false` and `getPatch()` gives `{}`: a Save button that never comes on is a form without it.

:::

Before the user leaves the page with unsaved changes, `isDirty` tells your router whether to ask: with a [navigation guard](https://router.vuejs.org/guide/advanced/navigation-guards.html) of Vue Router, or [`useBlocker`](https://reactrouter.com/api/hooks/useBlocker) of React Router.

## Load the order later {#filling-the-container-after-mount}

In the example the form is on the page before the order has arrived. As long as the user has changed nothing, data that you put into the form counts as loaded, not as changed.

Always put in the whole record, and do not copy it into the old one with `Object.assign()`. The form would take a new currency for a choice of the user, and [change the amounts in cents](./locale#the-currency-from-another-field).

::: warning New data on a form with changes
When the user has typed something, data that you put in replaces it, and the form goes on comparing with the order from before. The next patch then also has everything in which the two rows differ. To bring in a newer version of the same order, use [`rebaseOnto()`](./saving-edits#folding-in-fresh-server-data-rebaseonto). For another order, make another form, with a `key` of its id.
:::

A field that the form [computes itself](./dynamic-fields) shows as changed when the stored value is another one, because a save has to send it.

## Discard changes {#discard-changes-revert}

`revert()` puts the loaded data back into the fields, removes added rows, and clears the messages. [`reset()`](./form-control#what-reset-does) is something else: it empties the form as for a new record.

- Errors from the server stay at the fields that the user had not changed.
- What the form does not show, such as the version, is not touched.
- A Discard button inside the form goes off when nothing is changed any more. The focus then moves to the first field, so that the keyboard stays in the form.
- Without change tracking, `revert()` does nothing.

## Next steps

- [Save and Conflicts](./saving-edits): stay on the page after a save, and handle a second user.
- [What the Patch Holds](./patch-rules): lists, objects and secrets.
- [Mark Changed Fields](./changed-marks): show at each field that it has changed.
