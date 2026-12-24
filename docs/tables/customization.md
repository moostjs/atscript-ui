---
outline: deep
---

# Customization

Four ways to change what a table renders, from one column to the frame:

1. **One column of one table** — a `#cell-…` / `#header-…` slot in Vue, a
   function of `cells` / `headers` in React.
2. **`types`** — every cell of one cell type.
3. **`components`** + `@ui.table.component` — one named cell, for every
   table that has it.
4. **`controls`** — dialogs, header cells, the row actions, the column menu.

The first is quick and local. The maps are reusable. Pick the smallest one
that does the job. For an interface that shares nothing with ours, see
[Your own UI](/tables/own-ui).

::: vue

## Slots

`<AsTable>` exposes per-column slots plus a handful of globals:

| Slot                | Payload                  | Renders                            |
| ------------------- | ------------------------ | ---------------------------------- |
| `#header-<colPath>` | `{ column }`             | The `<th>` for that column         |
| `#cell-<colPath>`   | `{ value, row, column }` | The `<td>` for that column         |
| `#empty`            | —                        | Body when results are empty        |
| `#query-loading`    | —                        | Overlay while the table loads      |
| `#error`            | `{ error }`              | Body when the last query failed    |
| `#last-row`         | —                        | Pseudo-row after the last data row |

```vue
<AsTable>
  <template #header-name="{ column }">
    <th class="min-w-[15em]">
      <span class="scope-primary font-700 text-current-hl">{{ column.label }}</span>
    </th>
  </template>

  <template #cell-price="{ value }">
    <td class="text-right tabular-nums">${{ Number(value).toFixed(2) }}</td>
  </template>

  <template #empty>
    <div class="p-$xxl text-center text-current/60">
      <p class="text-body-l mb-$s">No rows</p>
      <p class="text-body">Try adjusting your filters</p>
    </div>
  </template>

  <template #error="{ error }">
    <div class="scope-error p-$xxl text-center text-current-hl">
      <p class="font-600">Something went wrong</p>
      <p class="mt-$xs">{{ error.message }}</p>
    </div>
  </template>
</AsTable>
```

A `#header-<colPath>` slot also renders for the synthesised
`__actions` column, whose default header is deliberately blank — pass
the slot when that gutter needs a label. The column stays locked
(no drag-reorder, no resize) either way.

:::

::: react

## Cells and headers of single columns

`cells` has what goes into the `<td>` of a column, by its path, and `headers`
what goes into its `<th>`. The table renders the element around it, with its
width, its attributes and what `@ui.table.classes`, `styles` and `attr` say:

```atscript
@db.table 'items'
export interface Item {
    @meta.id
    id: number

    name: string

    price: number

    sku: string
}
```

```tsx
import { AsTable, defineCells, type AsHeaders } from "@atscript/react-table";
import type { Item } from "./schemas/Item.as";

const cells = defineCells<typeof Item>({
  price: ({ value }) => <span className="price">${value.toFixed(2)}</span>,
  name: ({ value, row }) => <a href={`/items/${row.id}`}>{value}</a>,
});

const headers: AsHeaders = {
  sku: ({ column }) => <abbr title="Stock keeping unit">{column.label}</abbr>,
};

export function Items() {
  return <AsTable cells={cells} headers={headers} />;
}
```

`defineCells` types `value` and `row` from the model of the table. Define both
objects outside your component, or in `useMemo`: with new functions at every
render the cells render each time your component does.

A key that names no column of the table is reported in the console in
development. `headers` can also have the `__actions` column (the constant
`ROW_ACTIONS_PATH`), whose header is blank.

## Around the rows

These props of `<AsTable>` and `<AsWindowTable>` replace what the table says
without rows, and the controls of the selection:

| Prop                    | Gets                                                                                    | Renders                                   |
| ----------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| `renderEmpty`           | `searchTerm`, `hasActiveFilters`, `clearFilters`                                        | When nothing matches                      |
| `renderError`           | `error`, `retry`                                                                        | When a request failed                     |
| `loadingIndicator`      | an element, not a function                                                              | Over the table while it asks for rows     |
| `renderSelectCell`      | `row`, `index`, `selected`, `selectable`, `reason`, `toggle`                            | The checkbox of a row                     |
| `renderSelectHeader`    | `state`, `toggle`, `selectedCount`, `mode`, `canSelectAllMatching`, `selectAllMatching` | The checkbox in the header                |
| `renderSelectionBanner` | [`UseAsSelectionBannerReturn`](/api/react-table#useasselectionbanner)                   | [The banner](/tables/select-all-matching) |
| `lastRow`               | an element; `<AsTable>` only                                                            | Below the rows, in the box that scrolls   |

```tsx fragment
<AsTable
  renderEmpty={({ hasActiveFilters, clearFilters }) => (
    <div className="empty">
      <p>No rows</p>
      {hasActiveFilters && <button onClick={clearFilters}>Show all</button>}
    </div>
  )}
  renderError={({ error, retry }) => (
    <div role="alert">
      <p>{error.message}</p>
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  )}
/>
```

:::

## Row hooks

Three optional props on `<AsTable>` and `<AsWindowTable>` decorate or
gate the row element. Each receives
`(row, { index, selected })` — in windowed mode `index` is the
absolute row index.

| Prop            | Returns             | Effect                                                                         |
| --------------- | ------------------- | ------------------------------------------------------------------------------ |
| `rowSelectable` | `boolean \| string` | `false`/string ⇒ the row is not selectable (the string is the disabled reason) |
| `rowClass`      | a class             | Extra classes on the `<tr>`                                                    |
| `rowAttrs`      | an object           | Extra attributes on the `<tr>`                                                 |

::: vue

```vue
<AsTable
  select="multi"
  :row-selectable="(row) => (row.archived ? 'Archived rows cannot be picked' : true)"
  :row-class="(row) => ({ 'opacity-60': row.archived })"
  :row-attrs="(row) => ({ 'data-status': row.status })"
/>
```

`rowClass` may return whatever `:class` takes: a string, an array, an object.

:::

::: react

```tsx fragment
<AsTable
  select="multi"
  rowSelectable={(row) => (row.archived ? "Archived rows cannot be picked" : true)}
  rowClass={(row) => (row.archived ? "archived" : undefined)}
  rowAttrs={(row) => ({ "data-status": row.status })}
/>
```

`rowClass` returns one string. They may be new functions at every render: only
the rows for which the answer is another one render again.

:::

`rowAttrs` can decorate a row but never rewrite its accessibility
contract: the table's own `id`, `role`, `aria-*`, `data-*`,
`class` and `style` always win. Use `rowClass` for classes.

### A function that throws {#a-row-function-that-throws}

A row hook that throws for one row has no answer for that row, and only for that row:

- `rowClass` and `rowAttrs`: the row has no extra class or attributes.
- `rowSelectable`: the row is not selectable.
- `rowValueFn`: the row stands for itself, as without the function.
- [`sortValue`](#display-only-columns) of a display column: the row is sorted as one without a value.
- [`enabled(row)`](./actions.md#selecting-and-extending-row-actions) of an action: the action is hidden.
- `href(row)` of an action (also when it is empty or a `javascript:` address): in a menu the action has no link, and runs its `onInvoke`. Without an `onInvoke` it is
  left out. When it is the row's only action, the row has none.
- [`@ui.table.fn.*`](./annotations.md#ui-table-fn-—-dynamic-column-annotations): the cell has no such class, style or
  attribute.

All rows show, and a click acts on the record you see in the row.

::: vue

The error goes to `app.config.errorHandler`, or to the console without one, once for each message.

:::

::: react

The error goes to `reportError`, so `window.onerror` and your error tracker hear of it, once for each message.
No error boundary does.

:::

See [Actions & Selection](./actions.md#per-row-selectability) for how
`rowSelectable` gates click, keyboard and select-all, the same in both
table components.

## Display-only columns

Columns come from `/meta`. When a screen needs a column the server has
no field for — a derived value, a count, a link, a widget — declare it
with `displayColumns` on `<AsTableRoot>`.

::: vue

```vue
<AsTableRoot
  url="/api/db/tables/orders"
  :display-columns="[
    { key: 'margin', label: 'Margin', width: '7em', order: 5 },
    { key: 'links', label: 'Links', component: 'orderLinks' },
  ]"
  :components="{ orderLinks: OrderLinks }"
>
  <AsTable>
    <template #cell-margin="{ row }">{{ marginOf(row) }}</template>
  </AsTable>
</AsTableRoot>
```

:::

::: react

```tsx fragment
const DISPLAY_COLUMNS: DisplayColumnDef[] = [
  { key: "margin", label: "Margin", width: "7em", order: 5 },
  { key: "links", label: "Links", component: "orderLinks" },
];
const cells: AsCells = { margin: ({ row }) => marginOf(row) };

<AsTableRoot
  url="/api/db/tables/orders"
  displayColumns={DISPLAY_COLUMNS}
  components={{ orderLinks: OrderLinks }}
>
  <AsTable cells={cells} />
</AsTableRoot>;
```

`displayColumns` is read once, when the table is made.

:::

A display column is a **real column** everywhere it matters: it has a
label, a width, a position, it appears in the config dialog (badged
`client`), it can be hidden and reordered, and presets store its
visibility and order like any other column. What it never does is reach
the backend — it is excluded from `$select`, from server sorting and
from filters.

| Field       | Meaning                                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`       | Stable key; becomes the column's `path`, so your cell and header for it, `columnNames` and presets refer to it. Must not collide with a field path. |
| `label`     | Header label.                                                                                                                                       |
| `width`     | Default width (any CSS length).                                                                                                                     |
| `order`     | Position among the server columns (lower = earlier). Appended when omitted.                                                                         |
| `sortable`  | `'local'` to offer sorting, applied client-side over the loaded page. Unsortable otherwise.                                                         |
| `sortValue` | The value `sortable: 'local'` orders by. Without it the sorter reads `row[key]`.                                                                    |
| `component` | Named cell component, looked up in `components`.                                                                                                    |
| `type`      | Cell type, for the `types` map. Default `"text"`.                                                                                                   |

Its cells are found like those of a server column: your cell for the key, a
`component` name, or a `type`. See
[Cells](/tables/cells#display-only-columns).

### `sortable: 'local'`

Sorting a display column is **page-local**: the framework can only order
the rows it has loaded. By default it sorts on `row[key]` — which a
display column has no reason to carry — so tell it what to order by:

::: vue

```vue
<AsTableRoot
  url="/api/db/tables/orders"
  :display-columns="[
    { key: 'margin', label: 'Margin', sortable: 'local', sortValue: (row) => marginOf(row) },
  ]"
/>
```

:::

::: react

```tsx fragment
const DISPLAY_COLUMNS: DisplayColumnDef[] = [
  {
    key: "margin",
    label: "Margin",
    sortable: "local",
    sortValue: (row) => marginOf(row),
  },
];

<AsTableRoot url="/api/db/tables/orders" displayColumns={DISPLAY_COLUMNS}>
  <AsTable />
</AsTableRoot>;
```

:::

Without `sortValue` the sorter reads `row[key]`, which only works when
the value really is in the payload but not rendered as a server column
(pull it in with `alwaysSelected`). Leave `sortable` off when neither
holds.

The page is sorted by the **whole** sorter list, not just the local
part: a server sorter the page is already ordered by stays in force, and
the local sorter takes effect at its own priority. So
`[name asc, margin asc]` orders by name and breaks ties by margin, while
`[margin asc, name asc]` re-orders the page.

An in-memory table (`<AsTableRoot>` with `rows`) does better than page-local:
it sorts the whole dataset in its query function before slicing a page
out of it, so a display column with `sortValue` orders **every** row,
not just the visible one. That holds in `<AsWindowTable>` too — every
absolute index the window asks for already arrives in place.

Behind a **server** fetcher, `<AsWindowTable>` is the one place local
sorting is unavailable: it caches rows by absolute index and drops them
as the viewport moves, so there is no page to re-order and the ordering
would shift under the user as they scrolled. The sort affordance for a
display column is withheld there, in the header and in the config dialog
alike. One rule decides it for both — `state.sortableColumns` (it
applies `state.localSortAvailable`), which a custom sort control reads
too.

An unknown key in a stored preset is ignored, so removing a display
column later doesn't break saved views.

## Host-computed columns

A value the server computes
after the read — an owner's name from another service, an unread count — is a
`@db.compute.host` field of a view that extends the table. The controller
bound to the view fills it in `computeHost(rows, ctx)`; see
[Host-Computed Fields](https://db.atscript.dev/views/host-computed) for the
model and the hook.

```atscript
@db.view 'ticket_rows'
@db.view.for Ticket
export interface TicketRow extends Ticket {
    @meta.label 'Unread'
    @ui.table.width '6em'
    @db.compute.host 'id'
    unread?: number.int

    @meta.label 'Owner'
    @db.compute.host 'ownerId'
    ownerName?: string
}
```

Point the table at the view's route — nothing else to configure. The field is
in `/meta.type` and in `/meta.fields` as `hostComputed: true`, so it is an
ordinary column: `@meta.label`, `@ui.table.*` and the display type apply, the
value is part of `$select`, and CSV export reads it. What differs: the server
serves it `sortable: false, filterable: false`, so the column has no sort or
filter entries, and the server answers a filter on it with
`FIELD_HOST_COMPUTED`. While one of its inputs is hidden from the caller, the
server leaves the field out of `/meta` and the column does not appear. A form
over the same type renders it read-only — see
[`createFormDef`](/api/ui#createformdef-type-opts).

Use a host-computed field when the **server** owns the value; use
[`displayColumns`](#display-only-columns) for a value only this screen knows.

## Cell-type map (`types`)

Replace whole categories per table. The map is keyed by column
`type` (`text`, `number`, `date`, …). Use
`createDefaultCellTypes()` for a fresh seeded map and spread to
override:

::: vue

```ts
import { createDefaultCellTypes } from "@atscript/vue-table";
import MyDateCell from "./cells/MyDateCell.vue";

const types = {
  ...createDefaultCellTypes(),
  date: MyDateCell,
  datetime: MyDateCell,
};
```

```vue
<AsTableRoot :types="types" url="/db/orders" />
```

The TS type is `TAsCellTypeComponents`.

:::

::: react

```tsx
import { AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";
import { MyDateCell } from "./cells/MyDateCell";

const types = {
  ...createDefaultCellTypes(),
  date: MyDateCell,
  datetime: MyDateCell,
};

<AsTableRoot types={types} url="/db/orders" />;
```

The TS type is `AsCellTypeComponents`. Make the map once, outside your
component.

:::

See [Custom Cells](/tables/custom-cells) for what a cell component gets.

## Named cell (`components`)

Tag a column with `@ui.table.component "name"` and pass the
component in the `components` map:

```atscript
@ui.table.component 'statusBadge'
status: 'open' | 'shipped' | 'cancelled'
```

```ts
const components = { statusBadge: StatusBadgeCell };
```

Named wins over type-map; useful when only one column wants a
different renderer.

## Controls map (`controls`)

The dialogs, the parts of the header and the row action menu. Pass **only
the entries you replace**: everything else stays ours.

::: vue

```ts
import MyConfigDialog from "./MyConfigDialog.vue";
import MyRowActions from "./MyRowActions.vue";

const controls = {
  configDialog: MyConfigDialog,
  rowActions: MyRowActions,
};
```

```vue
<AsTableRoot :controls="controls" url="/db/orders" />
```

:::

::: react

```tsx
import { AsTableRoot, type AsTableControls } from "@atscript/react-table";
import { MyConfigDialog } from "./MyConfigDialog";
import { MyRowActions } from "./MyRowActions";

const controls: AsTableControls = {
  configDialog: MyConfigDialog,
  rowActions: MyRowActions,
};

<AsTableRoot controls={controls} url="/db/orders" />;
```

Your component gets the same props as ours: `AsRowActionsProps`,
`AsTableHeaderCellProps`, `AsColumnMenuProps` and so on are exported. The
dialogs get no props; they read the table with a hook, such as
`useAsConfirm()` or `useAsConfigDialog()`. See
[Your own UI](/tables/own-ui-react#dialogs-of-your-own).

`null` for a dialog leaves it out: for a table that never opens it, or an app
that shows its own elsewhere.

:::

| Key                | Default              | Purpose                                                |
| ------------------ | -------------------- | ------------------------------------------------------ |
| `headerCell`       | `AsTableHeaderCell`  | The label of a column, its indicators and its menu     |
| `columnMenu`       | `AsColumnMenu`       | Dropdown menu on column headers                        |
| `rowActions`       | `AsRowActions`       | The cell with a row's actions                          |
| `filterField`      | `AsFilterField`      | One field of the filter bar                            |
| `filterInput`      | `AsFilterInput`      | The value of one condition in the filter dialog        |
| `filterValueHelp`  | ours                 | The values tab of the filter dialog                    |
| `residualFilter`   | `AsResidualFilter`   | "Custom filter" chip in the filter bar                 |
| `fieldsSelector`   | ours                 | The lists of columns and filter fields in the settings |
| `sortersConfig`    | ours                 | The list of sorters in the settings                    |
| `filterDialog`     | `AsFilterDialog`     | Per-column filter dialog                               |
| `configDialog`     | `AsConfigDialog`     | Three-tab settings dialog                              |
| `confirmDialog`    | `AsConfirmDialog`    | The question before an action, `prompt()`              |
| `actionFormDialog` | `AsActionFormDialog` | The form of an action with an input (`@InputForm`)     |
| `presetDialog`     | `AsPresetDialog`     | Rename / delete / publish / favorite                   |

The preset **picker** is not a control — `<AsPresetPicker>` is a component
you put into your own toolbar, or leave out.

::: vue

The larger dialogs are loaded when they are first needed. A dialog given in
`controls` is part of the bundle that imports it, so it is there at once. The
same goes for one of ours you want to have at once:

```ts
import AsActionFormDialog from "@atscript/vue-table/as-action-form-dialog";

const controls = { actionFormDialog: AsActionFormDialog };
```

`AsActionFormDialog` needs the whole `@atscript/vue-form`, so the main entry
doesn't export it: import the subpath above.

:::

::: react

The larger dialogs are loaded when they are first needed. A dialog given in
`controls` is part of the bundle that imports it, so it is there at once. The
same goes for one of ours you want to have at once:

```tsx
import { AsActionFormDialog } from "@atscript/react-table/as-action-form-dialog";

const controls = { actionFormDialog: AsActionFormDialog };
```

When the code of a dialog cannot be loaded, the dialog does not open and
`onError` of `<AsTableRoot>` gets the error with the kind `"dialog"`: see
[When a request fails](/tables/own-ui-react#when-a-request-fails).

:::

::: tip Bundle impact
After replacing a default, shed its now-unused styles with
`excludeComponents` — see [Bundle Optimization](/guide/bundle-optimization).
:::

## Worked example: design-system row actions

A common need: the project's design system has its own buttons,
icons, and dropdown menu. We swap `rowActions`, and the table still runs the
actions: with its question, its input form and its links.

::: vue

```vue fragment
<!-- DesignSystemRowActions.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { ROW_ACTIONS_TYPE, resolveRowActions, useTableContext } from "@atscript/vue-table";
import type { TVueTableActionInfo } from "@atscript/vue-table";
import { DsButton, DsMenu, DsMenuItem } from "@my-org/design-system";

const props = defineProps<{
  row: Record<string, unknown>;
  column: { type: typeof ROW_ACTIONS_TYPE };
}>();

const { state } = useTableContext();
const actions = computed(() => {
  const r = resolveRowActions(state, props.row);
  return [...(r.default ? [r.default] : []), ...r.others, ...r.rows, ...r.extra];
});

// The stock cell's sequence — confirm, input form, disabled check.
function onClick(action: TVueTableActionInfo, event?: MouseEvent) {
  void state.actions.trigger(action, { row: props.row, event });
}
</script>

<template>
  <td>
    <DsButton
      v-if="actions.length === 1"
      :icon="actions[0].icon"
      :label="actions[0].label"
      :disabled="!!actions[0].disabledReason"
      :title="actions[0].disabledReason"
      @click="onClick(actions[0], $event)"
    />
    <DsMenu v-else trigger-icon="more-vertical">
      <DsMenuItem
        v-for="action in actions"
        :key="action.name"
        :icon="action.icon"
        :label="action.label"
        :destructive="action.intent === 'negative'"
        :disabled="!!action.disabledReason"
        :hint="action.disabledReason"
        @select="onClick(action)"
      />
    </DsMenu>
  </td>
</template>
```

```ts
const controls = { rowActions: DesignSystemRowActions };
```

`resolveRowActions(state, row)` returns exactly what the built-in cell
renders for the row — gated by the row's `$actions`, narrowed and
relabelled by `rowActions`, plus its `extra` actions — and a copy
carrying `disabledReason` must render disabled (see
[Disabled with a reason](/tables/actions#disabled-with-a-reason)).
`state.actions.cellRow` is its server-declared part, ungated and without
the policy.
Run an action with
[`state.actions.trigger(action, { row })`](/tables/actions#custom-action-triggers),
never `state.actions.invoke`, which asks nothing; the `@action` emit
fires as it settles so the page chrome can toast. A navigate action's
link is `state.actions.href(action, { row })`.

:::

::: react

```tsx fragment
import { useAsRowActions, type AsRowActionsProps } from "@atscript/react-table";
import { DsButton, DsMenu, DsMenuItem } from "@my-org/design-system";

export function DesignSystemRowActions({ row, pk, actions, cellProps }: AsRowActionsProps) {
  const { view, trigger, isOpen, setOpen } = useAsRowActions({ row, pk, actions });
  const { single } = view;
  return (
    <td {...cellProps} onClick={(event) => event.stopPropagation()}>
      {single ? (
        <DsButton
          icon={single.icon}
          label={single.label}
          disabled={!!single.disabledReason}
          title={single.disabledReason}
          onClick={(event) => void trigger(single, event)}
        />
      ) : (
        <DsMenu open={isOpen} onOpenChange={setOpen} icon="more-vertical">
          {view.menuGroups.flat().map((action) => (
            <DsMenuItem
              key={action.name}
              icon={action.icon}
              label={action.label}
              destructive={action.intent === "negative"}
              disabled={!!action.disabledReason}
              hint={action.disabledReason}
              onSelect={() => void trigger(action)}
            />
          ))}
        </DsMenu>
      )}
    </td>
  );
}
```

```tsx fragment
const controls: AsTableControls = { rowActions: DesignSystemRowActions };
```

`view` has what the built-in cell renders for the row: what the server allows
for it, narrowed and relabelled by `rowActions`, plus its `extra` actions.
`view.single` is the only action, `view.menuGroups` all of them in groups. One
with a `disabledReason` must render disabled (see
[Disabled with a reason](/tables/actions#disabled-with-a-reason)); do not read
`disabled` there, which says that the action has a rule, not what it says of
this row.
`trigger` runs an action as our cell does: it asks, shows the input form,
follows the link. `onAction` of `<AsTableRoot>` is called when it has run.
`hrefFor(action)` is the link of an action that has one. In a menu that is open, take
`menuItems(view.menuGroups)`: the groups with `{ action, href }`, also when an `href` throws.

:::

The swap replaces only the look: the question, the input form and the report
of the action keep working.

## Headless — no header row

`headless` renders the table body without a header. It omits `<thead>`
entirely (it does **not** `display:none` it), which is the right shape for a
compact, label-less island — e.g. a small read-only grid embedded in a card
where the column labels add nothing.

::: vue

```vue
<AsTable headless />
```

:::

::: react

```tsx fragment
<AsTable headless />
```

:::

It works the same with `<AsWindowTable>`. Column widths survive without a header:
they are carried by a `<colgroup>` (not the header `<th>`s), so a column
annotated `@ui.table.width "32ch"` keeps its width even with no header to
size from. Hiding the header with CSS instead leaves its cells, and what a
screen reader finds there, in the page.

::: warning Header-driven interactions go away
With no header there is no sort/filter/reorder/resize UI or column menu.
Drive those from elsewhere — a toolbar that changes `sorters` and `filters`,
or the [Config Dialog](/tables/config-dialog) — or keep the header.
`headless` is for display-only grids, not interactive ones.
:::

::: tip Not the same as a _renderless_ table
`headless` still renders `<AsTable>` — just without the header row. A
**renderless** table is something else: you drop `<AsTable>` entirely and
build your own markup (cards, lists) from the state of `<AsTableRoot>` — see
[Your own UI](/tables/own-ui).
:::

## Next steps

- [Cells](/tables/cells) — the built-in cell library.
- [Config Dialog](/tables/config-dialog) — anatomy of the
  three-tab settings dialog.
- [Actions & Selection](/tables/actions) — the underlying action
  model.
