# Actions

An action is a method of the controller with `@DbAction` (skill `atscript-db`). `/meta` lists those this user may run, with label, question and form; the table shows the buttons. There are no annotations for actions.

```ts fragment
// in the controller of the table; Post comes from "@moostjs/event-http", the rest from "@atscript/moost-db"
@Post("actions/ship")
@DbAction("ship", {
  label: "Ship",
  promptText: "Ship order $1?", // $1: the row by its @ui.dict.label or key; ["…$1…", "…$N…"] for one and many
  requiredFields: ["status"], // what `disabled` reads; without it the action is left out of /meta
  disabled: perRow((order) => order.status === "shipped" && "Already shipped"),
})
async ship(@DbActionID() id: { id: number }) {
  return { message: "On its way" }; // the listener below gets it
}
```

| It takes                                                 | For          | Its button                                                             |
| -------------------------------------------------------- | ------------ | ---------------------------------------------------------------------- |
| `@DbActionID()`, `@DbActionRow()`                        | one row      | in the row, and in `<AsTableActions>` while this row alone is selected |
| `@DbActionIDs()`, `@DbActionRows()`, `@DbActionTarget()` | several rows | in `<AsTableActions>` for a selection, and in each row                 |
| none of these                                            | the table    | in `<AsTableActions>` while nothing is selected                        |

Show them: `<AsTableActions />` and `rowActionsColumn="last"` on `<AsTable>` (Vue `row-actions-column="last"`). A row with one action has a button, with more a "…" menu. `@InputForm()` on a parameter of the method: the table loads this form and shows it in place of the question. It stays open until the server accepts; field errors stand at the fields.

**Delete** needs no action: `rowDelete={{ confirm: "Delete order $1 for good?" }}` on `<AsTable>` (Vue `:row-delete`), or `true` for our words; `confirm: ""` does not ask. The button is there only if the server lets this user delete.

## Tell the user what happened

The table shows nothing by itself, also after a refusal.

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref, useTemplateRef } from "vue";
import {
  AsTable,
  AsTableRoot,
  type ActionResult,
  type TVueTableActionInfo,
} from "@atscript/vue-table";

const root = useTemplateRef<InstanceType<typeof AsTableRoot>>("root");
const message = ref("");

function onAction(action: TVueTableActionInfo, ids: unknown[], result: ActionResult) {
  if (!result.ok) {
    message.value = `${action.label}: ${result.error.message}`;
    root.value?.state.query(); // the row has changed, perhaps
  } else if (result.kind === "backend") {
    message.value = result.message ?? `${action.label}: done`;
  } else if (result.kind === "remove") {
    message.value = "Deleted";
  }
}
</script>

<template>
  <p role="status">{{ message }}</p>
  <AsTableRoot ref="root" url="/api/orders" @action="onAction">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

React: `onAction(action, ids, result)` of `<AsTableRoot>` or `useTable`, the same body; the type of the action is `TTableActionInfo`. With a handle that the callback itself uses, write its type: `const table: AsTableHandle = useTable({ …, onAction })`.

| `result`                                                 | When                                                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `{ ok: true, kind: "backend", data, message?, target? }` | the method has run. `data`: what it returned; `target`: for [all matching rows](selection.md#all-matching-rows)   |
| `kind: "remove"`                                         | a row was deleted                                                                                                 |
| `kind: "navigate"`                                       | a link was followed by a plain click                                                                              |
| `kind: "custom"`                                         | **your listener does the work**, by `action.name` (`processor: "custom"` on the server), or an `onInvoke` has run |
| `{ ok: false, kind: "error", error }`                    | refused, or no connection                                                                                         |

`ids` are objects, `[{ id: 7 }]`. A "Cancel" is not reported. After an action that worked the table loads its rows again as a [silent refresh](state.md#load-again): if that fails, the rows stay and the error listener gets `"refresh"`. `refreshOnAction={false}` leaves the loading to you.

## Disabled with a reason

| The rule on the server                     | In the row                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| allows                                     | the button works                                                                                                                 |
| returns a text                             | disabled; the text is the tooltip, is read out, and shows in a menu on a click or tap. **It reaches everybody who sees the row** |
| returns `true`, or the user may not run it | no button                                                                                                                        |

- The table asks for these only while `rowActionsColumn` is set. **Without the column `<AsTableActions>` shows every action enabled**; the server still refuses.
- Several rows: enabled as soon as one loaded row allows it. The server then refuses the whole request, or skips the others with `onDisabledRows: "skip"`: say so in your listener.
- The rows of a view: its controller offers the actions of the table with `@DbActionsFrom`. With `selectionPersistence="persist"` let `rowValueFn` return the column with the owner's key.

## Actions of one page

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, type RowActionsConfig } from "@atscript/vue-table";
import type { Order } from "./order.as";

const rowActions: RowActionsConfig<Order> = {
  include: ["ship"], // only these of the server; [] hides all. Or `exclude`
  overrides: { ship: { label: "Hand over" } }, // also icon, intent, promptText
  extra: [
    { name: "slip", label: "Packing slip", href: (order) => `/slips/${order.id}` },
    {
      name: "remind",
      label: "Remind",
      enabled: (order) => (order.status === "open" ? true : "Paid already"),
      onInvoke: (order) => console.log("remind", order.id), // may be async
    },
  ],
};
</script>

<template>
  <AsTableRoot url="/api/orders" :row-actions="rowActions">
    <AsTable row-actions-column="last" />
  </AsTableRoot>
</template>
```

React: the same object as `rowActions`, the type from `@atscript/react-table`.

- It changes what is shown, never what is allowed. It holds in the toolbar too, not for actions of the table. "Delete" is `__remove`.
- `extra` needs a `name` no action of the server has. `include` does not hide it, `exclude` does. `enabled` → `false` hides, a text disables. It is for one row, and the rows are **not** loaded again after it.
- `row` has the fields of the visible columns and the key: `alwaysSelected` for others.
- A change of data belongs into an action of the server, not into `onInvoke`.

## The main action

A double click runs the action with `default: true`; Enter too, when a click does not select (`select="none"` or `selectOn="control"`). To open a page, listen; the default action then does not run:

- Vue `<AsTableRoot @main-action="(row) => router.push(`/orders/${row.id}`)">`
- React `onMainAction={(row) => void navigate(`/orders/${row.id}`)}`

A finger cannot double-click well: offer a link in the row as well.

## Links

`processor: "navigate"` with `value: "/orders/$1"` on the server, or an `extra` with `href`, is a real link. **Without the next step a click loads the page anew.** Once, where the app starts:

```ts
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/ui";
import { router } from "./router";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, navigate: (to) => void router.push(to) }),
);
```

React Router: `navigate: (to) => void router.navigate(to)`. In an app that has a factory already, add `navigate` there.

- App below a base path: `resolveHref` of the root puts it into the shown address: Vue `(url) => router.resolve(url).href`, React `(url) => base + url`. It is asked only for paths of the app, which begin with `/`; `navigate` gets the path without the base.
- A click with Ctrl, Cmd or the middle button opens a tab, and your listener hears nothing.
- With a question, without a key or when disabled it is a button.
- `javascript:` is never a link. Other sites are allowed: check an address that comes from user data, and use `encodeURIComponent` for a text in `href`. `$1` on the server is encoded.

## A button of your own

`trigger` does what our button does: refuses a disabled one and a second click, asks, shows the form, runs, tells your listener, loads the rows again.

```vue
<!-- src/ImportButton.vue, inside <AsTableRoot> -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const action = computed(() => state.actions.table.find(({ name }) => name === "import"));
</script>

<template>
  <button v-if="action" type="button" @click="state.actions.trigger(action)">
    {{ action.label }}
  </button>
</template>
```

```tsx
// src/import-button.tsx, inside <AsTableRoot>
import { useTableActions } from "@atscript/react-table";

export function ImportButton() {
  const { table, trigger } = useTableActions();
  const action = table.find(({ name }) => name === "import");
  if (!action) return null;
  return (
    <button type="button" onClick={(event) => void trigger(action, { event })}>
      {action.label}
    </button>
  );
}
```

- Lists: `table`, `row`, `rows`, without the rules of a row. An action for rows takes the selection; name another row with `trigger(action, { row })`.
- It resolves to the `result`, or to `undefined` when nothing ran.
- `invoke(action, { id: 7 }, { input, suppressRefresh })` runs **at once, without question and check**, for code that has asked already. The key is an object, for several rows a list. It never throws: look at `ok`.
- All buttons of the toolbar in your design: Vue `<AsTableActions v-slot="{ defaultAction, otherActions, trailingRowActions, invoke }">` (this `invoke(action, $event)` asks as ours does); React `useAsActionsToolbar()` with `resolved`, `trigger(action, event)`, `isRunning(action)`. Use `aria-disabled={!!action.disabledReason}` and `title`, not `disabled`, so that the reason can be read.
- The cell with the actions of a row: [customization.md](customization.md#dialogs-menus-and-controls).
