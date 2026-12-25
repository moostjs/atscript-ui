---
description: Run the actions of a table from your own button, toolbar, cell or code - with the question and the form, or without them - and show that one is running.
---

# Your Own Action Button

`<AsTableActions>` and the column of the actions show ours. A button of yours can run the same [actions](./actions), with the same questions, forms and refusals.

## A toolbar of your own {#toolbar}

Take the actions that ours would show for the present selection, and render them as you like:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableActions, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot v-slot="{ actions }" url="/api/orders">
    <AsTableActions v-slot="{ defaultAction, otherActions, trailingRowActions, invoke }">
      <button
        v-for="action in [defaultAction, ...otherActions, ...trailingRowActions].filter((a) => !!a)"
        :key="action.name"
        type="button"
        :aria-disabled="!!action.disabledReason"
        :aria-busy="actions.invoking.value.has(action.name)"
        :title="action.disabledReason"
        @click="invoke(action, $event)"
      >
        {{ action.label }}
      </button>
    </AsTableActions>
    <AsTable select="multi" row-actions-column="last" />
  </AsTableRoot>
</template>
```

`invoke` of this slot asks and shows the form, like our buttons.

:::

::: react

```tsx
// src/action-toolbar.tsx
import { useAsActionsToolbar } from "@atscript/react-table";

export function ActionToolbar() {
  const { resolved, trigger, isRunning } = useAsActionsToolbar();
  const { defaultAction, otherActions, trailingRowActions } = resolved;
  const all = [...(defaultAction ? [defaultAction] : []), ...otherActions, ...trailingRowActions];
  return all.map((action) => (
    <button
      key={action.name}
      type="button"
      aria-disabled={!!action.disabledReason}
      aria-busy={isRunning(action)}
      title={action.disabledReason}
      onClick={(event) => void trigger(action, event)}
    >
      {action.label}
    </button>
  ));
}
```

Put it inside `<AsTableRoot>`, in place of `<AsTableActions>`.

:::

- An action with a `disabledReason` does nothing on a click. With `aria-disabled` in place of `disabled` the keyboard still reaches it, and the reason can be read. Give it a pale look in your CSS.
- Do not look at `action.disabled`. This is the text of the rule on the server, and every action with a rule has it, for every row.
- To change only what stands in our buttons, `<AsTableActions>` has the slots `button` and `menu-item` in Vue, `renderButton` and `renderMenuItem` in React.
- Buttons for one row, in a cell, are in [Row actions with your design system](./own-dialogs#row-actions).

## One certain action {#custom-action-triggers}

"Import" should stand in the head of your page. Find the action by its name, and give it to `trigger`:

::: vue

```vue
<!-- src/ImportButton.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const action = computed(() => state.actions.table.find(({ name }) => name === "import"));

async function run() {
  const result = action.value && (await state.actions.trigger(action.value));
  if (result?.ok) console.log("imported");
}
</script>

<template>
  <button v-if="action" type="button" @click="run">{{ action.label }}</button>
</template>
```

:::

::: react

```tsx
// src/import-button.tsx
import { useTableActions } from "@atscript/react-table";

export function ImportButton() {
  const { table, trigger } = useTableActions();
  const action = table.find(({ name }) => name === "import");
  if (!action) return null;

  async function run() {
    const result = action && (await trigger(action));
    if (result?.ok) console.log("imported");
  }
  return (
    <button type="button" onClick={() => void run()}>
      {action.label}
    </button>
  );
}
```

:::

It works inside `<AsTableRoot>`; from the rest of the page, take the state [from outside](./state#from-outside). An action that this user may not run is not in the list. The lists are `table`, `row` and `rows`. They are not limited by the state of a row or by [`rowActions`](./row-actions).

`trigger` does what our button does:

1. It does nothing for an action with a `disabledReason`, or while the same action runs for the same rows.
2. It asks the question, or shows the form.
3. It runs the action, tells [your listener](./actions#the-action-emit), and the table loads its rows again.
4. It gives you the same `result`. You get `undefined` if nothing ran, for example after "Cancel".

An action for rows takes those that are selected, also [all matching rows](./select-all-matching). To say another one, name the row: `trigger(action, { row })`.

## Without a question {#programmatic-invocation}

`invoke` runs an action at once, for code that has asked already or needs no question:

::: vue

```vue
<!-- src/ShipButton.vue -->
<script setup lang="ts">
import { useTableActions } from "@atscript/vue-table";

const props = defineProps<{ id: number }>();
const actions = useTableActions();

async function ship() {
  const action = actions.row.find(({ name }) => name === "ship");
  if (!action) return;
  const input = { trackingCode: "T-4711" }; // the answers to its form
  const result = await actions.invoke(action, { id: props.id }, { input });
  if (!result.ok) alert(result.error.message);
}
</script>

<template>
  <button type="button" @click="ship">Ship with T-4711</button>
</template>
```

:::

::: react

```tsx
// src/ship-button.tsx
import { useTableActions } from "@atscript/react-table";

export function ShipButton({ id }: { id: number }) {
  const { row, invoke } = useTableActions();

  async function ship() {
    const action = row.find(({ name }) => name === "ship");
    if (!action) return;
    const input = { trackingCode: "T-4711" }; // the answers to its form
    const result = await invoke(action, { id }, { input });
    if (!result.ok) alert(result.error.message);
  }
  return (
    <button type="button" onClick={() => void ship()}>
      Ship with T-4711
    </button>
  );
}
```

:::

::: warning `invoke` checks nothing in the browser
It asks no question, shows no form, and runs an action that is disabled for this row, also twice at once. The server still refuses what is not allowed. For a button that a user clicks, take `trigger`.
:::

- The key is an object, also with one field: `{ id: 7 }`. An action for several rows takes a list of them, an action of the table `undefined`.
- It never throws. What went wrong is in `result.error`.
- `{ suppressRefresh: true }` keeps the table from loading its rows afterwards, for example between two actions.

## Say that it is running {#running}

`invoking` has the names of the actions that run now. A screen reader hears of the start and the end only from `<AsTableActions>`, also with your buttons inside. For other buttons, set `aria-busy`, and tell the result in an element with `role="status"`.

## A link in place of a button {#links}

For an action that [opens a page](./action-links), `href` gives the address, or `undefined` if it is to be a button: `state.actions.href(action, { row })` in Vue, `table.actions.href(action, { row })` with the handle of `useTableContext()` in React. An action with a question has an address, too, but must not be an `<a>`: test `promptText`.

## Next steps

- [Actions of One Screen](./row-actions): buttons that the server does not know
- [Dialogs of Your Own](./own-dialogs): the question and the form in your design
- [Your Own Table UI](./own-ui)
