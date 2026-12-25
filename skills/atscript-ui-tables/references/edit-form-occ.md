# Edit a row of a table in a form

Cells of a table have no inputs: the table opens a form for one row, and loads its rows again after the save. For a single field, such as the status, an [action](actions.md) is enough, with `@InputForm()` when it needs a value. The form itself, with patch, conflict and errors of the server, is `OrderEditor` of [canonical-example.md](../../atscript-ui-forms/references/canonical-example.md): copy it from there. Two additions, after the save has worked: Vue `const emit = defineEmits<{ saved: [] }>()` and `emit("saved")`, React a prop `onSaved`.

Vue:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref, useTemplateRef } from "vue";
import { Client } from "@atscript/db-client";
import { AsTable, AsTableRoot, type RowActionsConfig } from "@atscript/vue-table";
import type { Order } from "./order.as";
import OrderEditor from "./OrderEditor.vue";
import TablePages from "./TablePages.vue";

const client = new Client<typeof Order>("/api/orders");
const root = useTemplateRef<InstanceType<typeof AsTableRoot>>("root");
const editing = ref<number>();

const edit = (id: unknown) => (editing.value = id as number);
const rowActions: RowActionsConfig = {
  extra: [{ name: "edit", label: "Edit", onInvoke: (row) => void edit(row.id) }],
};
</script>

<template>
  <!-- double click or Enter on a row does the same as the button -->
  <AsTableRoot
    ref="root"
    url="/api/orders"
    :row-value-fn="(row) => row.id"
    :row-actions="rowActions"
    @main-action="(row) => edit(row.id)"
  >
    <AsTable row-actions-column="last" />
    <TablePages />
  </AsTableRoot>
  <section v-if="editing !== undefined" aria-label="Edit the order">
    <OrderEditor
      :id="editing"
      :key="editing"
      :client="client"
      @saved="root?.state.query({ silent: true })"
    />
    <button type="button" @click="editing = undefined">Close</button>
  </section>
</template>
```

React:

```tsx
// src/orders-page.tsx
import { useState } from "react";
import { Client } from "@atscript/db-client";
import { AsTable, AsTableRoot, useTable } from "@atscript/react-table";
import type { Order } from "./order.as";
import { OrderEditor } from "./order-editor";
import { TablePages } from "./table-pages";

const client = new Client<typeof Order>("/api/orders");

export function OrdersPage() {
  const [editing, setEditing] = useState<number>();
  const edit = (id: unknown) => setEditing(id as number);
  const table = useTable({
    url: "/api/orders",
    rowValueFn: (row) => row.id,
    rowActions: { extra: [{ name: "edit", label: "Edit", onInvoke: (row) => edit(row.id) }] },
    onMainAction: (row) => edit(row.id), // double click or Enter on a row
  });
  return (
    <>
      <AsTableRoot table={table}>
        <AsTable rowActionsColumn="last" />
        <TablePages />
      </AsTableRoot>
      {editing !== undefined && (
        <section aria-label="Edit the order">
          <OrderEditor
            key={editing}
            id={editing}
            client={client}
            onSaved={() => table.query({ silent: true })}
          />
          <button type="button" onClick={() => setEditing(undefined)}>
            Close
          </button>
        </section>
      )}
    </>
  );
}
```

- **Load the record in the form, never edit the row of the table**: the row has only the fields of the visible columns, and a save of it would lose the rest.
- `key` = the id: another order is another form.
- `query({ silent: true })` after the save: the user keeps page and place, and the selection thanks to `rowValueFn`.
- A page of its own, `/orders/7`, in place of the panel: a link `extra: [{ name: "edit", label: "Edit", href: (row) => `/orders/${row.id}` }]` and the router in the client: [actions.md](actions.md#links).
- A new order: the same form with `mode: "create"` and `client.insert(order)`, `loading` during the save. Or an action of the table with `@InputForm()`.

## Two users, one order

`@db.column.version` on a `number.int` of the type is all it takes: the database counts it up at each change, forms and tables do not show it, and it comes with each row.

- The form sends the version it has loaded. When somebody else has saved meanwhile, the client throws `VersionMismatchError` of `@atscript/db-client`; `currentVersion` is that of the row now. `OrderEditor` then loads the row and keeps what the user has typed.
- **A change without the version is always saved.** Send it from your own code too: `client.update({ id, note, version: row.version })`.
- A second save from a form that has not taken over the new version is refused, as if somebody else had changed the row. So is the second request of a double click: one save at a time.
- `update()` with the whole record counts up the version even when nothing has changed. A patch knows when there is nothing to save.

## A form for any table

Without the type in the page, or when the server hides fields from some users:

```ts
import type { Client } from "@atscript/db-client";
import { createFormDef, deserializeServedType } from "@atscript/ui";

export async function formOf(client: Client) {
  const meta = await client.meta();
  return createFormDef(deserializeServedType(meta.type), {
    mode: "edit",
    metaFields: meta.fields, // what this user may not write is read-only and not sent
  });
}
```

Only from a server you trust: a type can bring functions, which run in the browser.
