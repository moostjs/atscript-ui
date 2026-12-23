---
outline: deep
---

# Config Dialog

`AsConfigDialog` is the settings of the table, in three tabs: **Columns**,
**Filters** and **Sorters**. **Apply** writes the state of the table, and the
table asks for new rows if it has to.

## Opening it

`<AsTableRoot>` brings the dialog. Open it from a button of yours, with the
tab to show; without one it opens on the tab used last:

::: vue

```vue
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

/** Inside `<AsTableRoot>`. */
const { state } = useTableContext();
</script>

<template>
  <button type="button" @click="state.showConfigDialog('columns')">Columns</button>
</template>
```

:::

::: react

```tsx
import { useTableContext } from "@atscript/react-table";

/** Inside `<AsTableRoot>`. */
export function ColumnsButton() {
  const table = useTableContext();
  return (
    <button type="button" onClick={() => table.showConfigDialog("columns")}>
      Columns
    </button>
  );
}
```

:::

The tab is a `ConfigTab`: `'columns' | 'filters' | 'sorters'`.

## The three tabs

The dialog edits a copy. Nothing changes in the table before **Apply**, and
**Cancel** throws the copy away.

### Columns

Which columns are shown, and in which order (`columnNames`). The width of a
column is changed in the header: by dragging its edge, or with _Reset width_
in its menu.

### Filters

Which fields have an input in the filter bar (`filterFields`), not what they
filter. **Hiding an input does not clear its value**: its filter stays until
the user clears it. A small number next to a field says how many conditions
it has.

### Sorters

The fields to sort by, their order and direction (`sorters`). It offers the
columns in `sortableColumns` of the state: the `sortable` ones, without the
client-owned display columns where a local sort does nothing
(`<AsWindowTable>` behind a server). A sort control of your own should offer
the same. **Clear all** drops every sorter. The ones of `forceSorters` are
shown locked.

## A dialog of your own

Give it as `configDialog` of the `controls` map. It writes `columnNames`,
`filterFields` and `sorters`; the rest — new rows, the URL, the mark of a
changed preset — follows by itself.

::: vue

```vue
<!-- MyConfigDialog.vue -->
<script setup lang="ts">
import { ref, watch } from "vue";
import { useTableContext } from "@atscript/vue-table";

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
  <dialog :open="state.configDialogOpen.value" aria-label="Columns">
    <label v-for="column in state.allColumns.value" :key="column.path">
      <input v-model="columns" type="checkbox" :value="column.path" /> {{ column.label }}
    </label>
    <button type="button" @click="apply">Apply</button>
    <button type="button" @click="state.configDialogOpen.value = false">Cancel</button>
  </dialog>
</template>
```

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import MyConfigDialog from "./MyConfigDialog.vue";

const controls = { configDialog: MyConfigDialog };
</script>

<template>
  <AsTableRoot url="/db/products" :controls="controls">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

`useAsConfigDialog()` is the copy our dialog edits. It is taken when the
component comes onto the page, so render it only while the dialog is open:

```tsx
import {
  AsTable,
  AsTableRoot,
  useAsConfigDialog,
  useTableState,
  type AsTableControls,
} from "@atscript/react-table";
import { Modal } from "./Modal";

function MyConfigDialog() {
  const open = useTableState((state) => state.configDialogOpen);
  return open ? <Columns /> : null;
}

function Columns() {
  const all = useTableState((state) => state.allColumns);
  const { columns, set, apply, cancel } = useAsConfigDialog();
  const toggle = (path: string, shown: boolean) =>
    set({ columns: shown ? [...columns, path] : columns.filter((one) => one !== path) });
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
      <button onClick={apply}>Apply</button>
      <button onClick={cancel}>Cancel</button>
    </Modal>
  );
}

const controls: AsTableControls = { configDialog: MyConfigDialog };

export const Products = () => (
  <AsTableRoot url="/db/products" controls={controls}>
    <AsTable />
  </AsTableRoot>
);
```

`Modal` is a component of yours around `<dialog>`: [Dialogs of your own](/tables/own-ui-react#dialogs-of-your-own) has one.

The hook has `filters` and `sorters` too, `filterableColumns`, and `tab` with
`setTab`. `useAsOrderableList` is the list to choose from and to put in order,
`useAsSorterList` the one of the sorters.

:::

To replace only the lists inside of our dialog, there are the controls
`fieldsSelector` and `sortersConfig`.

## Next steps

- [URL State](/tables/url-state) — share table state via the address
  bar.
- [Presets](/tables/presets) — save and restore named configurations.
- [Customization](/tables/customization) — all parts you can replace.
