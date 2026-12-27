---
description: Buttons in a table that run something on your server - for one row, for selected rows or for the table - with a question, a form, messages for the user, and a button to delete a row.
---

# Actions

"Ship this order", "Cancel these three", "Import": an action is a method of your server that the table offers as a button. You write it in the controller of the table, with `@DbAction`; [Actions](https://db.atscript.dev/http/actions) of Atscript DB shows how. The table learns of it by itself, with its label, its question and its form.

## Show them

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableActions, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTableActions />
    <AsTable select="multi" row-actions-column="last" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsTable, AsTableActions, AsTableRoot } from "@atscript/react-table";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders">
    <AsTableActions />
    <AsTable select="multi" rowActionsColumn="last" />
  </AsTableRoot>
);
```

:::

::: picture
![A table of orders with two selected rows. Above it stands the button "Send a reminder". In one row the menu is open, with Ship, "Print the invoice" and "Send a reminder".](/pictures/tables-actions.webp)

1. **`<AsTableActions>`**, here with the action for the two selected rows.
2. **The column of the actions** has a menu in each row.
3. **The menu** has what can be done with this row alone.

:::

Where a button appears depends on what the method takes:

| The action is for | It takes                                 | Its button                                                                    |
| ----------------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| one row           | `@DbActionID()`, `@DbActionRow()`        | in the row, and in `<AsTableActions>` while this row alone is selected        |
| several rows      | `@DbActionIDs()`, `@DbActionTarget()`, … | in `<AsTableActions>` while rows are [selected](./selection), and in each row |
| the table         | none of these                            | in `<AsTableActions>` while nothing is selected                               |

- **The column of a row** has a button if there is one action, else a "…" menu. It stands `"first"` or `"last"`. With `"merge-select"` it stands first, and only while `select` is `"none"`: for a page that switches between "work on one" and "select many". Without this column, rows show no actions.
- **`<AsTableActions>`** follows the selection. With `level="table"`, `"rows"` or `"row"` it always shows the same kind; `"row"` is then for the row that was clicked last. If there is nothing to show, it shows nothing.
- The action that the server marks as `default` is the button of the toolbar, the others are in its menu. A double click on a row [runs it, too](./row-actions#row-level-default-action).

Label, icon, color and order come from the [options of the action](https://db.atscript.dev/http/action-reference#options). To change them for one page, see [Actions of One Screen](./row-actions).

## Tell the user what happened {#the-action-emit}

**The table shows no message.** After an action that worked, it loads the rows again. If only that fails, the old rows stay, and the [listener for errors](./refresh#when-a-request-fails) gets the kind `"refresh"`: say there that the rows are old. If the server refuses the action, the button does nothing that a user could see. So listen, and say it:

::: vue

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

:::

::: react

```tsx
// src/orders-page.tsx
import { useState } from "react";
import { AsTable, AsTableRoot, useTable, type AsTableHandle } from "@atscript/react-table";

export function OrdersPage() {
  const [message, setMessage] = useState("");
  const table: AsTableHandle = useTable({
    url: "/api/orders",
    onAction(action, ids, result) {
      if (!result.ok) {
        setMessage(`${action.label}: ${result.error.message}`);
        table.query(); // the row has changed, perhaps
      } else if (result.kind === "backend") {
        setMessage(result.message ?? `${action.label}: done`);
      } else if (result.kind === "remove") {
        setMessage("Deleted");
      }
    },
  });
  return (
    <>
      <p role="status">{message}</p>
      <AsTableRoot table={table}>
        <AsTable rowActionsColumn="last" />
      </AsTableRoot>
    </>
  );
}
```

:::

`ids` has the keys of the rows, always as objects: `[{ id: 7 }]`. For an action of the table it is empty. `result` says how it went:

| `result.ok` | `result.kind` | When                                            | It also has                                                                                                       |
| ----------- | ------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `true`      | `"backend"`   | the method has run                              | `data`: what it returned, `message`: the `message` in it, `target` for [all matching rows](./select-all-matching) |
| `true`      | `"remove"`    | a row was deleted                               | `data`                                                                                                            |
| `true`      | `"navigate"`  | a [link](./action-links) was followed           |                                                                                                                   |
| `true`      | `"custom"`    | an [action that your page does itself](#custom) |                                                                                                                   |
| `false`     | `"error"`     | it was refused, or there was no connection      | `error`, with its `message`                                                                                       |

A question that the user answers with "Cancel" is not reported.

## A question or a form first {#input-forms}

- **A question:** the action has a [`promptText`](https://db.atscript.dev/http/action-reference#options), such as `"Cancel order $1?"`. `$1` is the row: its key, with the text of its [`@ui.dict.label`](/forms/reference-texts#a-code-with-its-text-ui-dict-label), if the type has one. An action for several rows can have two texts, `["Cancel order $1?", "Cancel $N orders?"]`.
- **A form:** the method has an [`@InputForm()`](https://db.atscript.dev/http/action-forms). The table loads the form and shows it in a dialog. It takes the place of the question.

The dialog stays open until the server has accepted the input. If it refuses, the user sees the reasons at the fields, keeps what was typed, and tries again. Your listener hears of each refusal, too.

The form is one of [our forms](/forms/), so all `@ui.form.*` annotations work. For field components of your own, give `<AsTableRoot>` the maps `formTypes` and `formComponents`: they are the [`types` and `components` of a form](/forms/customization). To replace the dialogs themselves, see [Dialogs of Your Own](./own-dialogs).

## Delete a row {#delete}

`rowDelete` adds "Delete" to the actions of a row, with a question before. You need no action for it:

::: vue

```vue
<AsTable row-actions-column="last" :row-delete="{ confirm: 'Delete order $1 for good?' }" />
```

:::

::: react

```tsx fragment
<AsTable rowActionsColumn="last" rowDelete={{ confirm: "Delete order $1 for good?" }} />
```

:::

`true` takes our words. The object can have `label`, `icon`, `intent` and `confirm`; with `confirm: ""` it does not ask. The button is only there if the [server lets this user delete](https://db.atscript.dev/http/permissions).

## Something your page does itself {#custom}

"Print the label" needs no request. [Declare it](https://db.atscript.dev/http/action-buttons) on the server with `processor: "custom"`. The table then shows the button, calls only your listener, with the kind `"custom"`, and you do the work there, by `action.name`. For a button that only one page has, the server need not know of it: [`extra`](./row-actions#extra).

::: warning The server is not asked for a custom action
Everything that has to be checked or stored belongs in a method with `@DbAction`.
:::

## When others work on the same rows {#meanwhile}

The buttons show what was allowed when the rows were loaded. The server decides again when the action runs:

- **Somebody has changed the order.** If the action has [a rule](./action-availability), the server refuses it and gives the reason. The table keeps the old row until it loads again. That is why the listener above calls `query()`.
- **Somebody has deleted it.** With a rule, the answer is "Not found". Without one, the method runs for a row that is not there: [What is checked](https://db.atscript.dev/http/actions#what-is-checked).
- **The user clicks twice.** While an action runs for a row, the table does not start it again for this row. Two people, or two browser tabs, can still do so.

A screen reader is told when an action from `<AsTableActions>` starts and how it ends. The rows are loaded again after every action that has run. If you do that yourself, set `refreshOnAction` of `<AsTableRoot>` to `false`.

## Next steps

- [Who May Do What](./action-availability): hide a button, or say why it is disabled
- [Actions That Are Links](./action-links)
- [Select All Matching Rows](./select-all-matching): one action for thousands of rows
- [Your Own Action Button](./run-actions)
