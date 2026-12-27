---
description: On one page, show fewer actions for a row, give them other words, add links and buttons of your own, and decide what a double click or Enter on a row does.
---

# Actions of One Screen

The server lists the [actions](./actions) of a table once, for all pages. The page of the warehouse needs only "Ship", in its own words, and a link to print. That is what `rowActions` is for:

::: vue

```vue
<!-- src/WarehousePage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, type RowActionsConfig } from "@atscript/vue-table";

const rowActions: RowActionsConfig = {
  include: ["ship"],
  overrides: { ship: { label: "Hand over" } },
  extra: [
    { name: "slip", label: "Packing slip", href: (row) => `/slips/${row.id}` },
    {
      name: "copy",
      label: "Copy the number",
      onInvoke: (row) => navigator.clipboard.writeText(String(row.id)),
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

:::

::: react

```tsx
// src/warehouse-page.tsx
import { AsTable, AsTableRoot, type RowActionsConfig } from "@atscript/react-table";

const rowActions: RowActionsConfig = {
  include: ["ship"],
  overrides: { ship: { label: "Hand over" } },
  extra: [
    { name: "slip", label: "Packing slip", href: (row) => `/slips/${row.id}` },
    {
      name: "copy",
      label: "Copy the number",
      onInvoke: (row) => navigator.clipboard.writeText(String(row.id)),
    },
  ],
};

export const WarehousePage = () => (
  <AsTableRoot url="/api/orders" rowActions={rowActions}>
    <AsTable rowActionsColumn="last" />
  </AsTableRoot>
);
```

:::

It may change while the table is shown.

## Fewer actions, other words {#selecting-and-extending-row-actions}

| Key         | What it does                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `include`   | shows only these actions of the server. `[]` hides them all. Without it, all are shown              |
| `exclude`   | hides these                                                                                         |
| `overrides` | other `label`, `icon`, `intent` or [`promptText`](./actions#input-forms), by the name of the action |
| `extra`     | [actions of your own](#extra). `include` does not hide them, `exclude` does                         |

It holds for the row and for `<AsTableActions>`, with one row, with several and with [all matching rows](./select-all-matching) selected. Actions for the whole table are not touched, and "Delete" has the name `__remove`.

::: warning It changes what is shown, not what is allowed
An action that the server refuses for a row stays hidden or disabled, also if `include` names it. And an action that you hide can still be sent by hand. See [Who May Do What](./action-availability#page).
:::

## Actions of your own {#extra}

The server knows nothing of an `extra` action. It needs a `name` that no action of the server has, a `label`, and at least one of these:

- **`href(row)`**: a link, like those of [the server](./action-links). Write the path without the base path of your app.
- **`onInvoke(row, id)`**: your function. It may be `async`. Your [listener](./actions#the-action-emit) hears of it with the kind `"custom"`, or of the error that it threw.

With both, a click runs the function, and a new tab opens the link.

| Also         | What it does                                                                        |
| ------------ | ----------------------------------------------------------------------------------- |
| `enabled`    | is asked for each row. `false`: not shown. A text: shown disabled, with this reason |
| `promptText` | asks first, `"Copy $1?"`                                                            |
| `icon`       | the class of [an icon](/styling/icons)                                              |
| `intent`     | `"positive"`, `"negative"`, `"warning"`, `"primary"` or `"secondary"`: the color    |

- `row` has the fields of the visible columns and the key. For others, write [`alwaysSelected`](./extra-fields#alwaysselected).
- An action whose `href` returns `""` for a row is not shown there. What happens if one of the functions throws is in [A function that throws](./customization#a-row-function-that-throws).
- They are actions for one row. With several rows selected, `<AsTableActions>` does not show them.
- After it has run, the table does not load the rows again.

::: warning Changes belong on the server
Use `extra` for something that happens in the browser: a drawer, a print view, a copy. For a change to an order, write an [action on the server](https://db.atscript.dev/http/actions), which can refuse it.
:::

With a type for the rows the functions need no casts. It is taken as you say it, not checked:

::: vue

```ts
// src/order-actions.ts
import type { RowActionsConfig } from "@atscript/vue-table";
import type { Order } from "./order.as";

export const rowActions: RowActionsConfig<Order> = {
  extra: [
    {
      name: "remind",
      label: "Remind",
      enabled: (order) => (order.status === "open" ? true : "Paid already"),
      href: (order) =>
        `mailto:?subject=${encodeURIComponent(`Order ${order.id}, due ${order.due}`)}`,
    },
  ],
};
```

:::

::: react

```ts
// src/order-actions.ts
import type { RowActionsConfig } from "@atscript/react-table";
import type { Order } from "./order.as";

export const rowActions: RowActionsConfig<Order> = {
  extra: [
    {
      name: "remind",
      label: "Remind",
      enabled: (order) => (order.status === "open" ? true : "Paid already"),
      href: (order) =>
        `mailto:?subject=${encodeURIComponent(`Order ${order.id}, due ${order.due}`)}`,
    },
  ],
};
```

:::

## What a double click does {#row-level-default-action}

A row can have one main action. A double click runs it, and Enter does so on the active row. The server names it with [`default: true`](https://db.atscript.dev/http/action-reference#options). To open a page instead, listen yourself:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { useRouter } from "vue-router";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const router = useRouter();
</script>

<template>
  <AsTableRoot url="/api/orders" @main-action="(row) => router.push(`/orders/${row.id}`)">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { useNavigate } from "react-router";
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  const navigate = useNavigate();
  return (
    <AsTableRoot url="/api/orders" onMainAction={(row) => void navigate(`/orders/${row.id}`)}>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

- With a listener, the default action of the server does not run.
- **A double click** works in every mode of [selection](./selection). **Enter** does so only if a click does not select: with `select="none"`, or with `selectOn` set to `"control"`. Otherwise Enter selects the row, like a click.
- Without a listener, the question and the form of the action come first, as with a click on its button. A row that does not allow it, or a page that hides it, does nothing.
- A finger cannot double-click well. Offer the same with a link or a button in the row.
- The [rows of a group](./totals#rows) follow these rules too, with the actions and listeners of the table around them. There one tap is enough.

What Enter does can be changed with `enterAction` of `<AsTable>`: `"toggle-select"` always selects, `"passthrough"` leaves the key to your page.

## Next steps

- [Who May Do What](./action-availability)
- [Row actions with your design system](./own-dialogs#row-actions): another look for the buttons
- [Your Own Action Button](./run-actions)
