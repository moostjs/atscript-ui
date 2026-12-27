# Replace parts of a table

| To change                                                                                  | Take                                                    |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| one column of one table, a column everywhere, all dates                                    | [cells.md](cells.md)                                    |
| colors, spacing, icons, one detail of a class                                              | [atscript-ui-styles](../../atscript-ui-styles/SKILL.md) |
| what is good or bad; texts for no rows, failures, loading; classes of rows; dialogs, menus | this file                                               |
| everything: cards, a `<table>` of yours                                                    | [own-ui.md](own-ui.md)                                  |

## Around the rows

On `<AsTable>` and `<AsWindowTable>`:

| Vue slot                                                  | React prop                                                        | Gets                                                                              |
| --------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `#empty`                                                  | `renderEmpty`                                                     | `searchTerm`, `hasActiveFilters`, `onClearFilters` (Vue) / `clearFilters` (React) |
| `#error`                                                  | `renderError`                                                     | `error`, `retry`: missing when `/meta` failed; then only a new table helps        |
| `#query-loading`                                          | `loadingIndicator`, an element                                    | over the rows while new ones load                                                 |
| `#last-row`                                               | `lastRow`, an element                                             | below the table, in the box that scrolls; `<AsTable>` only                        |
| `#selection-banner`, `#cell-__select`, `#header-__select` | `renderSelectionBanner`, `renderSelectCell`, `renderSelectHeader` | [selection.md](selection.md)                                                      |

`<AsTableActions>`: what stands in the button and in an entry of the menu: Vue `#button`, `#menu-item` with `action`, React `renderButton(action)`, `renderMenuItem(action)`.

## The status of cells and rows

What is good or bad on this page, by functions of the view: `good`, `warning`, `error`, `info`, `neutral`, or `{ status, text }` (`text`: the tooltip, and what a screen reader says), or nothing.

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, type CellStatusMap, type UiStatus } from "@atscript/vue-table";

const STATUSES: Record<string, UiStatus> = { paid: "good", overdue: "error" };
const cellStatus: CellStatusMap<{ status: string; stock: number }> = {
  status: (row) => STATUSES[row.status],
  stock: (row) => (row.stock < 10 ? { status: "warning", text: "Running low" } : undefined),
};
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsTable
      :cell-status="cellStatus"
      :row-status="(row) => (row.status === 'overdue' ? 'error' : undefined)"
    />
  </AsTableRoot>
</template>
```

React: `cellStatus={cellStatus}`, `rowStatus={(row) => …}`.

- On `<AsTable>` and `<AsWindowTable>`. By column path; a column without a function costs nothing, `null` switches one off.
- `CellStatusMap<Order>` checks the paths (`"address.city"` too) and the row. Keys of `displayColumns` come after it: `CellStatusMap<Order, "margin">`.
- Cells of ours: a choice or a boolean becomes a badge, a number or a text gets color and icon, a list keeps its chips. A cell of yours is not touched: it asks `state.cellStatus(row, column)` (React `useCellStatus(row, column)`), and shows `<AsStatusBadge :status :text>word</AsStatusBadge>`, which works anywhere on a page.
- The mark of a row is not said by a screen reader: show the column it comes from.
- Do not write a cell, or `rowClass` with colors, only for this.

## Quick view of a record

A press on the name of a customer in a table of orders opens a small window with the key facts, on a phone from below:

```tsx
import { AsTable, AsTableRoot, type QuickViewMap } from "@atscript/react-table";

const quickView: QuickViewMap = {
  customerId: { href: "/customers/$1" }, // the marked facts, and a link "Open customer"
  productId: ["price", "stock"], // these fields
  officeId: true, // the marked facts
};

export const Orders = () => (
  <AsTableRoot url="/api/orders">
    <AsTable quickView={quickView} />
  </AsTableRoot>
);
```

Vue: `:quick-view="quickView"`, the same object and type from `@atscript/vue-table`.

- For columns whose values are keys: `@db.rel.FK` or `@ui.valueHelp`. On `<AsTable>` and `<AsWindowTable>`. **The other table needs its own controller**, at the `@db.http.path` of its type: the window reads the record there. `href` needs a page (route) of the app; nothing makes one.
- The model of the record says what shows: `@ui.dict.label` is the title, `@ui.dict.descr` the line below, `@ui.dict.attr` the facts. They serve the pickers too. No annotation is made for the quick view itself.
- An entry: `true`, a list of fields, `null` for none, or `{ fields, href, name, hover }`. `href`: a text with `$1` for the key, or `(key) => address`. `name: "link"`: the name is the link, a small button beside it opens the quick view. `hover: true`: also when the mouse rests on it. All but a function is plain data, which may come from the server.
- A name stays plain text when the user may not read the records, or there is nothing to show: neither `@ui.dict.descr` nor `@ui.dict.attr` (one of them is enough), no `fields`, no `href`. The console says the latter in development.
- More below the facts: Vue `#quick-view-footer="{ record }"`, React `renderQuickViewFooter`; in place of the facts `#quick-view-content`, `renderQuickViewContent`. `record` has only the fields shown.
- A cell of yours: `useAsQuickViewName(row, column)` (Vue: two functions, `() => props.row, () => props.column`) gives `isOffered` and `buttonProps` for a `<button>`.
- A window of yours: `controls.quickView`, with `useAsQuickView()`: `content` (`null` while closed), `close`, `retry`, `onLinkClick`; `useAsQuickViewWindow()` makes a `<dialog>` of yours behave like ours (place, focus, Escape, Tab). Without `<AsTable>`: `<AsQuickView />` once in the root, and `quickView` for `useTableRenderer()`.
- The list alone, anywhere: `<AsFacts :type="Customer" :row="customer" :fields="['city']" />`.

## Functions for a row

`rowClass`, `rowAttrs` and `rowSelectable` get `(row, { index, selected })`:

```vue
<AsTable
  :row-class="(row) => ({ 'is-shipped': row.status === 'shipped' })"
  :row-attrs="(row) => ({ 'data-status': row.status })"
/>
```

React: `rowClass` returns a text or `undefined`; for the type of the row write `<AsTable<Order> …>`. Fields without a visible column need `alwaysSelected`. A function that throws costs only that row its answer (a row whose `rowSelectable` throws cannot be picked); the error goes to `app.config.errorHandler` or `reportError`.

## Dialogs, menus and controls

`controls` of the root takes a component for each part. Name **only what you replace**; React: the map outside of the component. `null` leaves a dialog out; an action that asks then does nothing.

| Key                                                                                 | Gets in Vue (events)                                                                                                                                                                                                      | Gets in React                                                                                                                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmDialog`, `actionFormDialog`, `filterDialog`, `configDialog`, `presetDialog` | nothing, see below                                                                                                                                                                                                        | nothing                                                                                                                                                          |
| `rowActions`                                                                        | `row`, `column`, `pk`, `actions`; makes the `<td>`                                                                                                                                                                        | the same and `cellProps`                                                                                                                                         |
| `headerCell`                                                                        | `column`, `sortDirection`, `filters`, `columnMenu`, `widthEntry`, `onFitWidth(column)`, a function or nothing (`sort(column, direction)`, `filter(column)`, `hide(column)`, `filters-off(column)`, `reset-width(column)`) | `column`, `sort`, `filters`, `columnMenu`, `width`, `onSort(direction)`, `onFilter()`, `onHide()`, `onFiltersOff()`, `onResetWidth()`, `onFitWidth()` or nothing |
| `columnMenu`                                                                        | `column`, `order`, `filters`, `config`, `widthEntry` (as above without `column`); the slot is the button                                                                                                                  | the props of `headerCell`, `children({ isOpen, hasMenu })`                                                                                                       |
| `filterField`                                                                       | `column`                                                                                                                                                                                                                  | `column`                                                                                                                                                         |
| `filterInput`                                                                       | `column`, `condition`, `filterType` (`update:condition`)                                                                                                                                                                  | the same, `onChange(condition)`                                                                                                                                  |
| `filterValueHelp`                                                                   | `column`, `modelValue` (`update:modelValue`)                                                                                                                                                                              | `column`, `value`, `onChange`                                                                                                                                    |
| `residualFilter`                                                                    | `expr`, `index`                                                                                                                                                                                                           | the same                                                                                                                                                         |
| `fieldsSelector`                                                                    | `columns`, `modelValue` (`update:modelValue`); slot `label`                                                                                                                                                               | `columns`, `value`, `onChange`, `renderLabel`                                                                                                                    |
| `sortersConfig`                                                                     | `columns`, `forceSorters`, `modelValue` (`update:modelValue`)                                                                                                                                                             | `columns`, `forceSorters`, `value`, `onChange`                                                                                                                   |
| `groupingConfig`, `groupRowsDialog`                                                 | [totals.md](totals.md#change-ours)                                                                                                                                                                                        |
| `exportDialog`                                                                      | the settings of an export: [export.md](export.md)                                                                                                                                                                         |
| `chart`                                                                             | the drawing of every chart: [charts.md](charts.md#your-own-drawing)                                                                                                                                                       |

Types: `TAsTableControls` (Vue), `AsTableControls` and `As…Props` (React). Parts of ours can stand inside yours: `AsFilterInput`, `AsFilterField`, `AsColumnMenu`, `AsRowActions`.

**A dialog is on the page all the time, gets no props, and asks the table whether it is open:**

| Key                | Vue: open while (functions of `state`)                                                                                   | React                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `confirmDialog`    | `confirmRequest` is set (`acceptPrompt()`, `dismissPrompt()`, `releaseConfirm()`)                                        | `useAsConfirm()`                                         |
| `actionFormDialog` | `actionFormRequest` is set (`actionForm`, `acceptActionForm(input)`, `dismissActionForm()`)                              | `useAsActionForm()`                                      |
| `filterDialog`     | `filterDialogColumn` is set (`useTableFilter(column, state)`, `closeFilterDialog()`)                                     | `filterDialogColumn` of the state, `useAsFilterDialog()` |
| `configDialog`     | `configDialogOpen` (copy `columnNames`, `filterFields`, `sorters`, `grouping` when it opens, write them back at the end) | `configDialogOpen` of the state, `useAsConfigDialog()`   |
| `presetDialog`     | `preset.dialogOpen`                                                                                                      | `preset.dialogOpen` of the state, `useAsPresetManager()` |

React: `useAsFilterDialog` and `useAsConfigDialog` take a copy when their component comes onto the page: call them in a component that you render only while the dialog is open. A list to put in order: `useAsOrderableList({ items, getValue, getLabel, value, onChange })`; its `onGripDown(item.index, event)` goes to `onPointerDown` of a grip with `touch-action: none`, for mouse and finger. The list that scrolls has the role `listbox`, its rows `option`, in the order of `shown`.

The question before an action, in Vue (React: [react-own-ui.md](react-own-ui.md#a-dialog)):

```vue
<!-- src/ConfirmDialog.vue: :controls="{ confirmDialog: ConfirmDialog }" -->
<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const dialog = ref<HTMLDialogElement>();

watch(state.confirmRequest, async (request) => {
  await nextTick();
  if (request) dialog.value?.showModal();
});
function answer(yes: boolean) {
  dialog.value?.close(); // gives the focus back
  if (yes) state.acceptPrompt();
  else state.dismissPrompt();
  state.releaseConfirm(); // the dialog is off the page; after its fade-out, if it has one
}
</script>

<template>
  <!-- cancel: Escape was pressed -->
  <dialog ref="dialog" aria-label="Please confirm" @cancel.prevent="answer(false)">
    <p>{{ state.confirmRequest.value?.message }}</p>
    <button type="button" @click="answer(false)">No</button>
    <button type="button" @click="answer(true)">Yes</button>
  </dialog>
</template>
```

- The request also has `confirmButton`, `cancelButton` (texts) and `scope` (`"error"` for a deletion).
- **The form of an action**: show `actionForm` (React `form`) with `<AsForm>`: `def`, `:form-data="form.data"` (React `formData={form.formData}`), `errors`, `:loading="form.busy"`, `hide-root-title`, `@submit="state.acceptActionForm"` (React `onSubmit={submit}`). Above it `title`, `identifierTexts` (the rows) and `error` (the form did not load). It stays open until the server accepts.

**The actions of a row in your design.** The column is as wide as one button, so show several in a menu:

```vue
<!-- src/RowActions.vue: :controls="{ rowActions: RowActions }" -->
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { resolveRowActions, useTableContext } from "@atscript/vue-table";

const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>(); // name both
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
      >
        {{ action.label }}
      </option>
    </select>
  </td>
</template>
```

An action that is a link: `state.actions.href(action, { row })` is its address, `undefined` when it has to be a button; test `promptText` too, as a link cannot ask.
