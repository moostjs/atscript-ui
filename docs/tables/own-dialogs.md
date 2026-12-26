---
description: Write your own dialogs for a table - the question before an action, the form of an action, the settings - and a cell for the row actions with the components of your design system.
---

# Dialogs of Your Own

You have a dialog component already, and the dialogs of the table should look like it. Write the ones you want to replace,
and give them to the table in [`controls`](/tables/customization#controls-map-controls). The table still decides when a
dialog opens, and does the work after it.

A dialog of a table is a component that stands on the page all the time and gets no props. It asks the table whether it is
open. (Only the dialog with the [rows of a group](/tables/own-totals#group-rows) is different.) The examples use this small component around the `<dialog>` of the browser. Take yours in its place:

::: vue

```vue
<!-- src/Modal.vue -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

defineProps<{ label: string }>();
const emit = defineEmits<{ cancel: [] }>();

const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <!-- `cancel`: Escape was pressed -->
  <dialog ref="dialog" :aria-label="label" @cancel.self="emit('cancel')"><slot /></dialog>
</template>
```

:::

::: react

```tsx
// src/Modal.tsx
import { useLayoutEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  label: string;
  /** Escape was pressed. */
  onCancel: () => void;
  children: ReactNode;
}

export function Modal({ label, onCancel, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onCancel={onCancel}>
      {children}
    </dialog>
  );
}
```

:::

For the look, `popup-card` of Vunor gives the `<dialog>` the background, border and shadow of the theme: see
[Popups](https://vunor.atscript.dev/guide/cards#popups).

## The question before an action {#confirm}

::: vue

```vue
<!-- src/ConfirmDialog.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";
import Modal from "./Modal.vue";

const { state } = useTableContext();

function answer(yes: boolean) {
  if (yes) state.acceptPrompt();
  else state.dismissPrompt();
  state.releaseConfirm();
}
</script>

<template>
  <Modal v-if="state.confirmRequest.value" label="Please confirm" @cancel="answer(false)">
    <p>{{ state.confirmRequest.value.message }}</p>
    <button type="button" @click="answer(false)">No</button>
    <button type="button" @click="answer(true)">Yes</button>
  </Modal>
</template>
```

`releaseConfirm()` says that the dialog has left the page. A dialog that fades out calls it at the end, and shows
`state.confirmDisplay.value` until then: `confirmRequest` is empty from the answer on.

:::

::: react

```tsx
// src/ConfirmDialog.tsx
import { useAsConfirm } from "@atscript/react-table";
import { Modal } from "./Modal";

export function ConfirmDialog() {
  const { request, isOpen, accept, dismiss, release } = useAsConfirm();
  if (!isOpen || !request) return null;

  function answer(yes: boolean) {
    if (yes) accept();
    else dismiss();
    release();
  }

  return (
    <Modal label="Please confirm" onCancel={() => answer(false)}>
      <p>{request.message}</p>
      <button onClick={() => answer(false)}>No</button>
      <button onClick={() => answer(true)}>Yes</button>
    </Modal>
  );
}
```

`release()` says that the dialog has left the page. A dialog that fades out calls it at the end, and shows `request`
until then.

:::

The request also has `confirmButton` and `cancelButton`, texts for the buttons that somebody has given, and `scope`, such
as `error` for an action that deletes something.

Your own code can ask with the same dialog: `await state.prompt("Discard the changes?")` in Vue,
`await table.prompt(…)` in React. The answer is `true` or `false`.

## The form of an action {#action-form}

An [action that needs input](/tables/actions) comes with a form. The table loads it, and your dialog shows it with
[`<AsForm>`](/forms/):

::: vue

```vue
<!-- src/ActionFormDialog.vue -->
<script setup lang="ts">
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import { useTableContext } from "@atscript/vue-table";
import Modal from "./Modal.vue";

const types = createDefaultTypes();
const { state } = useTableContext();
const form = state.actionForm;
</script>

<template>
  <Modal
    v-if="state.actionFormRequest.value && form"
    :label="form.title"
    @cancel="state.dismissActionForm()"
  >
    <h2>{{ form.title }}</h2>
    <p>{{ form.identifierTexts.join(", ") }}</p>
    <p v-if="form.error" role="alert">{{ form.error }}</p>
    <AsForm
      v-if="form.def && form.data"
      :def="form.def"
      :form-data="form.data"
      :errors="form.errors"
      :loading="form.busy"
      :types="types"
      hide-root-title
      @submit="state.acceptActionForm"
    />
    <button type="button" @click="state.dismissActionForm()">Cancel</button>
  </Modal>
</template>
```

:::

::: react

```tsx
// src/ActionFormDialog.tsx
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { useAsActionForm } from "@atscript/react-table";
import { Modal } from "./Modal";

const types = createDefaultTypes();

export function ActionFormDialog() {
  const { form, isOpen, submit, dismiss } = useAsActionForm();
  if (!isOpen || !form) return null;
  return (
    <Modal label={form.title} onCancel={dismiss}>
      <h2>{form.title}</h2>
      <p>{form.identifierTexts.join(", ")}</p>
      {form.error && <p role="alert">{form.error}</p>}
      {form.def && form.formData && (
        <AsForm
          def={form.def}
          formData={form.formData}
          errors={form.errors}
          loading={form.busy}
          types={types}
          hideRootTitle
          onSubmit={submit}
        />
      )}
      <button onClick={dismiss}>Cancel</button>
    </Modal>
  );
}
```

:::

`identifierTexts` names the rows of the action. When the server refuses the input, the dialog stays open and `errors` has
the reasons at the fields. `error` says why the form itself did not load.

## The settings {#settings}

::: vue

This dialog chooses the columns. It works on a copy, so that "Cancel" changes nothing:

```vue
<!-- src/ColumnsDialog.vue -->
<script setup lang="ts">
import { ref, watch } from "vue";
import { useTableContext } from "@atscript/vue-table";
import Modal from "./Modal.vue";

const { state } = useTableContext();
const columns = ref<string[]>([]);

watch(state.configDialogOpen, (open) => {
  if (open) columns.value = [...state.columnNames.value];
});

function apply() {
  state.columnNames.value = columns.value;
  state.configDialogOpen.value = false;
}
</script>

<template>
  <Modal
    v-if="state.configDialogOpen.value"
    label="Columns"
    @cancel="state.configDialogOpen.value = false"
  >
    <label v-for="column in state.allColumns.value" :key="column.path">
      <input v-model="columns" type="checkbox" :value="column.path" /> {{ column.label }}
    </label>
    <button type="button" :disabled="!columns.length" @click="apply">Apply</button>
    <button type="button" @click="state.configDialogOpen.value = false">Cancel</button>
  </Modal>
</template>
```

`state.filterFields`, `state.sorters` and, on a [table with totals](/tables/totals), `state.grouping` are the other parts of the settings. For the groups and totals, [`useAsGroupingConfig()`](/tables/own-totals#settings-tab) gives finished lists over a copy.

`state.configTabs` says [which tabs](/tables/config-dialog#tabs) the settings should have, `state.configTab` which one is first.

:::

::: react

This dialog chooses the columns. `useAsConfigDialog()` takes a copy when its component comes onto the page, so that
"Cancel" changes nothing. Render that component only while the dialog is open:

```tsx
// src/ColumnsDialog.tsx
import { useAsConfigDialog, useTableState } from "@atscript/react-table";
import { Modal } from "./Modal";

export function ColumnsDialog() {
  const open = useTableState((state) => state.configDialogOpen);
  return open ? <Columns /> : null;
}

function Columns() {
  const all = useTableState((state) => state.allColumns);
  const { columns, set, apply, cancel } = useAsConfigDialog();

  function toggle(path: string, shown: boolean) {
    set({ columns: shown ? [...columns, path] : columns.filter((one) => one !== path) });
  }

  return (
    <Modal label="Columns" onCancel={cancel}>
      {all.map(({ path, label }) => (
        <label key={path}>
          <input
            type="checkbox"
            checked={columns.includes(path)}
            onChange={(event) => toggle(path, event.target.checked)}
          />
          {label}
        </label>
      ))}
      <button disabled={columns.length === 0} onClick={apply}>
        Apply
      </button>
      <button onClick={cancel}>Cancel</button>
    </Modal>
  );
}
```

`filters`, `sorters` and, on a [table with totals](/tables/totals), `grouping` of the hook are the other parts of the settings. For the groups and totals, [`useAsGroupingConfig()`](/tables/own-totals#settings-tab) gives finished lists over a copy. `tabs` says [which tabs](/tables/config-dialog#tabs) the settings should have.

For another list that the user can also put in order, by dragging or with buttons, there is [`useAsOrderableList()`](/api/react-table-state#dialog-hooks).

:::

Write only the state. The table then loads the rows it needs, and marks a [saved view](/tables/presets) as changed.
To replace only a list inside our dialog, there are `fieldsSelector`, `sortersConfig` and [`groupingConfig`](/tables/own-totals#settings-tab) in `controls`.

## All dialogs {#all-dialogs}

::: vue

| Key in `controls`  | Open while                                | What it works with                                                                            |
| ------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `confirmDialog`    | `state.confirmRequest.value` is set       | `acceptPrompt()`, `dismissPrompt()`, `releaseConfirm()`                                       |
| `actionFormDialog` | `state.actionFormRequest.value` is set    | `actionForm`, `acceptActionForm(input)`, `dismissActionForm()`                                |
| `filterDialog`     | `state.filterDialogColumn.value` is set   | [`useTableFilter(column, state)`](/api/vue-table-state#usetablefilter), `closeFilterDialog()` |
| `configDialog`     | `state.configDialogOpen.value` is `true`  | `columnNames`, `filterFields`, `sorters`, `grouping`                                          |
| `presetDialog`     | `state.preset.dialogOpen.value` is `true` | the functions of [`state.preset`](/api/vue-table-state#presetsurface)                         |

:::

::: react

| Key in `controls`  | Open while                                           | Its hook               |
| ------------------ | ---------------------------------------------------- | ---------------------- |
| `confirmDialog`    | `isOpen` of the hook                                 | `useAsConfirm()`       |
| `actionFormDialog` | `isOpen` of the hook                                 | `useAsActionForm()`    |
| `filterDialog`     | `useTableState((state) => state.filterDialogColumn)` | `useAsFilterDialog()`  |
| `configDialog`     | `useTableState((state) => state.configDialogOpen)`   | `useAsConfigDialog()`  |
| `presetDialog`     | `useTableState((state) => state.preset.dialogOpen)`  | `useAsPresetManager()` |

`useAsFilterDialog` takes a copy like `useAsConfigDialog`: call it in a component that you render only while the dialog is
open.

:::

A filter dialog is shown in [Filter Controls of Your Own](/tables/own-filters).

## Row actions with your design system {#row-actions}

`rowActions` in `controls` is the cell with the actions of a row. The column is as wide as one button, so show several
actions in a menu. This cell uses the `<select>` of the browser. Take the menu of your design system in its place:

::: vue

```vue
<!-- src/RowActions.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { resolveRowActions, useTableContext } from "@atscript/vue-table";

// A cell gets both. Name `column` too, or it ends up as an attribute of the <td>.
const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { state } = useTableContext();

const actions = computed(() => {
  const { default: main, others, rows, extra } = resolveRowActions(state, props.row);
  return [...(main ? [main] : []), ...others, ...rows, ...extra];
});

function run(event: Event) {
  const select = event.target as HTMLSelectElement;
  const action = actions.value.find(({ name }) => name === select.value);
  select.value = "";
  if (action) void state.actions.trigger(action, { row: props.row });
}
</script>

<template>
  <td>
    <select v-if="actions.length" aria-label="Actions" @click.stop @change="run">
      <option value="">…</option>
      <option
        v-for="action in actions"
        :key="action.name"
        :value="action.name"
        :disabled="!!action.disabledReason"
        :title="action.disabledReason"
      >
        {{ action.label }}
      </option>
    </select>
  </td>
</template>
```

`state.actions.trigger` does the same as our cell: it asks, shows the form, follows a link, and `<AsTableRoot>` reports the
result with `@action`. Do not use `state.actions.invoke`, which asks nothing. For an action that is a link,
`state.actions.href(action, { row })` has the address.

:::

::: react

```tsx
// src/RowActions.tsx
import { useAsRowActions, type AsRowActionsProps } from "@atscript/react-table";

export function RowActions({ row, pk, actions, cellProps }: AsRowActionsProps) {
  const { view, trigger } = useAsRowActions({ row, pk, actions });
  const all = view.menuGroups.flat();

  function run(name: string) {
    const action = all.find((one) => one.name === name);
    if (action) void trigger(action);
  }

  return (
    <td {...cellProps} onClick={(event) => event.stopPropagation()}>
      {all.length > 0 && (
        <select aria-label="Actions" value="" onChange={(event) => run(event.target.value)}>
          <option value="">…</option>
          {all.map((action) => (
            <option
              key={action.name}
              value={action.name}
              disabled={!!action.disabledReason}
              title={action.disabledReason}
            >
              {action.label}
            </option>
          ))}
        </select>
      )}
    </td>
  );
}
```

`trigger` does the same as our cell: it asks, shows the form, follows a link, and `<AsTableRoot>` reports the result with
`onAction`. For a menu that you open yourself, `isOpen`, `setOpen` and `menuItems(view.menuGroups)` of the hook give its
state and its entries with their links.

:::

These are the actions the server allows for this row, changed by [`rowActions`](/tables/row-actions) of your page. An action
with a `disabledReason` has to be disabled. The reason is a text for the user.

## Next steps

- [Replace Parts of a Table](/tables/customization): all keys of `controls`
- [Filter Controls of Your Own](/tables/own-filters)
- [Your Own Table UI](/tables/own-ui)
