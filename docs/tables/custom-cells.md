---
outline: deep
---

# Custom Cells

Three ways to render a column differently from the default:

1. **For one table** — a `#cell-{path}` slot in Vue, a function of `cells` in
   React.
2. **Type swap** — replace every cell of one `type`.
3. **Named component** — for the columns with `@ui.table.component`, by the
   `components` map.

The first is local to one table. The second and third reuse a component
across every table that wants it.

## The cell contract

:::: vue

Every cell component receives exactly two props:

```ts
import type { ColumnDef } from "@atscript/ui";

defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
```

`row` is the raw row object from the server. `column` is the
runtime column descriptor — type, label, path, precision, currency
ref, etc.

The cell uses `getCellValue(row, column.path)` to walk the dotted
path:

```vue
<script setup lang="ts">
import { computed } from "vue";
import { getCellValue } from "@atscript/vue-table";
import type { ColumnDef } from "@atscript/ui";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const value = computed(() => getCellValue(props.row, props.column.path));
</script>

<template>
  <td>{{ value }}</td>
</template>
```

Render a `<td>`: the table renders the `<tr>` around it, not the cell. Set
classes / styles directly on the `<td>`.

::: warning Annotation-driven bindings
`@ui.table.classes`, `@ui.table.styles`, `@ui.table.attr`, and their
`fn.*` variants are bound by the renderer on the cell's `<td>`
([`state.cellBindings`](/api/vue-table#cell-bindings)). Your custom cell
doesn't need to read them; a custom renderer binds them itself.
:::

### The text our cells show: `useCellText()`

To show what the built-in cells show — option labels, a code
with its [dictionary label](/forms/references#a-code-with-its-text-ui-dict-label),
money, units and dates in the cell locale — inside your own markup, take the
text from `useCellText()` instead of formatting the value yourself:

```vue
<script setup lang="ts">
import { useCellText } from "@atscript/vue-table";
import type { ColumnDef } from "@atscript/ui";

const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellText } = useCellText();
</script>

<template>
  <td>
    <span class="pill">{{ cellText(props.row, props.column) }}</span>
  </td>
</template>
```

It is the table's `state.cellText`, so a dictionary text that arrives later
re-renders the cell. A named cell (`@ui.table.component`) reads its column's
dictionary texts as it asks for them; once it has read one, the table
preloads them with each page, in one request per dictionary. A named cell that
never asks costs no request — a filter chip or an export on the column does
not count as asking.

For an array column, `cellItems(row, column)` gives one text per item — what
the stock array cell shows as chips:

```vue
<script setup lang="ts">
import { useCellText } from "@atscript/vue-table";
import type { ColumnDef } from "@atscript/ui";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellItems } = useCellText();
</script>

<template>
  <td>
    <span v-for="(text, i) in cellItems(row, column)" :key="i" class="tag">{{ text }}</span>
  </td>
</template>
```

For the text of a code alone (to lay it out yourself), read
`useTableContext().state.valueText(column, value)` (the dictionary's) and
render it with `displayValue` or `arrangeText` — see
[value texts](/api/vue-table#value-texts). Outside a table `useCellText()` writes the same texts in the cell locale and
its zone, without dictionary texts.

The type for cell-type maps is `TAsCellTypeComponents`:

```ts
import type { TAsCellTypeComponents } from "@atscript/vue-table";

const types: TAsCellTypeComponents = {
  ...createDefaultCellTypes(),
  rating: MyRatingCell,
};
```

::::

::: react

A cell component gets four props:

```tsx
import type { AsCellComponentProps } from "@atscript/react-table";

export function PlainCell({ value, cellProps }: AsCellComponentProps) {
  return <td {...cellProps}>{String(value ?? "")}</td>;
}
```

| Prop        | What it is                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `row`       | The row as the server gave it.                                                                      |
| `value`     | The row's value in this column.                                                                     |
| `column`    | The column: type, label, path, options.                                                             |
| `cellProps` | For your `<td>`: its role, and what `@ui.table.classes`, `styles` and `attr` say. Spread it always. |

The component renders the `<td>` itself. A function of `cells` gets `row`,
`value` and `column` too, and renders only what goes **into** the `<td>`.

### The text our cells show: `useCellText` {#the-text-our-cells-show-react}

To show what the built-in cells show — option labels, a code with its
[dictionary label](/forms/references#a-code-with-its-text-ui-dict-label),
money, units and dates in the cell locale — inside your own markup, take the
text from `useCellText` instead of formatting the value yourself:

```tsx
import { useCellText, type AsCellComponentProps } from "@atscript/react-table";

export function PillCell({ row, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>
      <span className="pill">{text}</span>
    </td>
  );
}
```

It is a hook: a dictionary text that arrives later renders the cell again. A
named cell (`@ui.table.component`) that calls it for its column has the texts
loaded with each page, in one request per dictionary; one that never does
costs no request.

For an array column, `useCellItems(row, column)` gives one text per item —
what our array cell shows as chips — or `undefined` when the items are no
texts or numbers:

```tsx
import { useCellItems, type AsCellComponentProps } from "@atscript/react-table";

export function TagsCell({ row, column, cellProps }: AsCellComponentProps) {
  const items = useCellItems(row, column) ?? [];
  return (
    <td {...cellProps}>
      {items.map((text, index) => (
        <span key={index} className="tag">
          {text}
        </span>
      ))}
    </td>
  );
}
```

For the text of a code alone, read `valueText` from the state:
`useTableState((state) => state.valueText(column, value))`. See
[Value texts](/api/react-table#value-texts). Outside a table the hooks write
the same texts in the cell locale, without dictionary texts.

The type for cell-type maps is `AsCellTypeComponents`:

```tsx
import { createDefaultCellTypes, type AsCellTypeComponents } from "@atscript/react-table";
import { MyRatingCell } from "./cells/MyRatingCell";

const types: AsCellTypeComponents = {
  ...createDefaultCellTypes(),
  rating: MyRatingCell,
};
```

:::

## Pattern A — type swap

Replace every cell of one type: your own way to show dates, or money.

::: vue

```ts
import { createDefaultCellTypes } from "@atscript/vue-table";
import MyDateCell from "./cells/MyDateCell.vue";

const types = { ...createDefaultCellTypes(), date: MyDateCell, datetime: MyDateCell };
```

```vue
<AsTableRoot url="/db/orders" :types="types" />
```

:::

::: react

```tsx
import { AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";
import { MyDateCell } from "./cells/MyDateCell";

const types = { ...createDefaultCellTypes(), date: MyDateCell, datetime: MyDateCell };

<AsTableRoot url="/db/orders" types={types} />;
```

:::

Every `date` and `datetime` column on this table renders through
`MyDateCell`.

## Pattern B — named per-column override

`@ui.table.component` tags a single field; the table looks it up in
the `components` map. Other columns of the same type stay on the
default.

```atscript
@db.table 'products'
export interface Product {
    @meta.id
    id: string

    @meta.label 'Price'
    price: number

    @meta.label 'In stock'
    inStock: boolean

    @meta.label 'Status'
    @ui.table.component 'statusBadge'
    status: 'active' | 'archived' | 'pending'
}
```

::: vue

```ts
import StatusBadgeCell from "./cells/StatusBadgeCell.vue";

const components = { statusBadge: StatusBadgeCell };
```

```vue
<AsTableRoot url="/db/products" :components="components" />
```

:::

::: react

```tsx
import { AsTableRoot } from "@atscript/react-table";
import { StatusBadgeCell } from "./cells/StatusBadgeCell";

const components = { statusBadge: StatusBadgeCell };

<AsTableRoot url="/db/products" components={components} />;
```

:::

The name comes first, then the type, then the cell that shows the text
(`AsTableCellValue`). Tagging more fields with
`@ui.table.component 'statusBadge'` reuses the same renderer.

## Pattern C — one column of one table

The fastest way: no change of the `.as` file, no component of its own.

::: vue

A slot on the table, by the column's path. It renders the `<td>`:

```vue
<AsTable>
  <template #cell-price="{ value }">
    <td class="text-right tabular-nums">${{ Number(value).toFixed(2) }}</td>
  </template>

  <template #cell-inStock="{ value }">
    <td>
      <span :class="['as-status-badge', value ? 'scope-good' : 'scope-error']">
        {{ value ? "In Stock" : "Out of Stock" }}
      </span>
    </td>
  </template>
</AsTable>
```

The classes in this example need the UnoCSS setup; the [pre-built CSS](/styling/prebuilt-css#what-the-files-hold)
does not have them.

The slots `<AsTable>` has: [Slots](/tables/customization#slots).

:::

::: react

A function of `cells`, by the column's path. It renders what goes into the
`<td>`:

```tsx
import { AsTable, defineCells } from "@atscript/react-table";
import type { Product } from "./schemas/Product.as";

const cells = defineCells<typeof Product>({
  price: ({ value }) => `$${value.toFixed(2)}`,
  inStock: ({ value }) => (
    <span className={value ? "as-status-badge scope-good" : "as-status-badge scope-error"}>
      {value ? "In stock" : "Out of stock"}
    </span>
  ),
});

export const Products = () => <AsTable cells={cells} />;
```

`defineCells` types `value` and `row` from the model. Define the object
outside your component, or in `useMemo`. For the right alignment of a number
or another class of the `<td>`, use `@ui.table.classes`, or a cell component.
Headers and the rest of the props:
[Cells and headers of single columns](/tables/customization#cells-and-headers-of-single-columns).

:::

Take this one when the cell is for one table, and a component (Pattern A or
B) when it repeats across tables.

## A cell with state of its own

An input that is being typed into, a detail that is open: this is state of the
cell, not of the row.

::: vue

The table keeps the elements of its rows and shows other rows in them: after a
sort, on another page, while a long table scrolls. The state of a cell stays
at its place then, and would be shown with another row. Give what holds the
state the row's key, and it starts anew with another row:

```vue
<!-- cells/NoteCell.vue -->
<script setup lang="ts">
import NoteEditor from "./NoteEditor.vue";

defineProps<{ row: Record<string, unknown> }>();
</script>

<template>
  <td>
    <NoteEditor :key="String(row.id)" :row="row" />
  </td>
</template>
```

What has to outlast that belongs in a store of the page, by the row's key.

:::

::: react

The state goes with its row: a row that a sort or an insert puts elsewhere
keeps it, and its focus. The table needs to know which row is which, by
`@meta.id` of the model or by `rowValueFn` of `<AsTableRoot>`. Without either
the state stays at its place, and is shown with another row after a sort.

A row that is gone from the page, or scrolled out of a long table, takes the
state of its cells with it. What has to outlast that belongs in a state of the
page, by the row's key.

:::

## Worked example: status badge

A reusable cell that paints a coloured pill using the `scope-good` /
`scope-error` classes of vunor. Works on any
column whose value is a discriminator string.

::: vue

```vue
<!-- cells/StatusBadgeCell.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { getCellValue } from "@atscript/vue-table";
import type { ColumnDef } from "@atscript/ui";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const value = computed(() => getCellValue(props.row, props.column.path));

const scope = computed(() => {
  switch (value.value) {
    case "active":
    case "shipped":
      return "scope-good";
    case "archived":
    case "cancelled":
      return "scope-error";
    case "pending":
      return "scope-attention";
    default:
      return "scope-neutral";
  }
});
</script>

<template>
  <td>
    <span class="as-status-badge" :class="scope">{{ value }}</span>
  </td>
</template>
```

:::

::: react

```tsx
// cells/StatusBadgeCell.tsx
import { useCellText, type AsCellComponentProps } from "@atscript/react-table";

const SCOPES: Record<string, string> = {
  active: "scope-good",
  shipped: "scope-good",
  archived: "scope-error",
  cancelled: "scope-error",
  pending: "scope-attention",
};

export function StatusBadgeCell({ row, value, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  const scope = SCOPES[String(value)] ?? "scope-neutral";
  return (
    <td {...cellProps}>
      <span className={`as-status-badge ${scope}`}>{text}</span>
    </td>
  );
}
```

:::

`as-status-badge` is one of our classes, so with the UnoCSS
setup there is nothing to add. The pre-built CSS has neither this class
nor `scope-*`: see [What the files hold](/styling/prebuilt-css#what-the-files-hold).

Wire it on the `.as`:

```atscript
@db.table 'orders'
export interface Order {
    @meta.id
    id: string

    @meta.label 'Status'
    @ui.table.component 'statusBadge'
    status: 'pending' | 'shipped' | 'cancelled'
}
```

And give it to the table:

::: vue

```ts
import StatusBadgeCell from "./cells/StatusBadgeCell.vue";

const components = { statusBadge: StatusBadgeCell };
```

```vue
<AsTableRoot url="/db/orders" :components="components" />
```

:::

::: react

```tsx
import { AsTableRoot } from "@atscript/react-table";
import { StatusBadgeCell } from "./cells/StatusBadgeCell";

const components = { statusBadge: StatusBadgeCell };

<AsTableRoot url="/db/orders" components={components} />;
```

:::

Every order row now shows a coloured status pill; the rest of the
table stays on the default renderers.

## Fetching sibling fields a cell needs

A custom cell can only read fields that are present in the row object —
and that object is exactly the **visible** columns. The table projects
just the displayed columns into `$select`, so if your cell tries to
composite a sibling field that isn't its own column, that field is
absent from `row` and the cell renders blank.

The classic case is an **identity cell**: a single `username` column
that paints an avatar plus a formatted "First Last". The `avatar`,
`firstName`, and `lastName` fields are never columns of their own — but
the cell needs all three to render.

### Per-column deps — `@ui.table.selectWith`

Co-locate `@ui.table.selectWith 'field'` on the field your cell
renders. Each annotation names one sibling **leaf** field path to also
fetch whenever the owning column is displayed; repeat it once per extra
field. The extra fields ride along in the row payload but are never
rendered as columns, never toggleable, and never appear in the config
dialog.

```atscript
@db.table 'users'
export interface UsersTable {
    @meta.id
    id: string

    @meta.label 'User'
    @ui.table.component 'identity'
    @ui.table.selectWith 'avatar'
    @ui.table.selectWith 'firstName'
    @ui.table.selectWith 'lastName'
    username: string

    @ui.table.exclude
    avatar: string

    @ui.table.exclude
    firstName: string

    @ui.table.exclude
    lastName: string
}
```

The `identity` cell now reads `avatar` / `firstName` / `lastName`
straight off `row`:

::: vue

```vue
<!-- cells/IdentityCell.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { getCellValue } from "@atscript/vue-table";
import type { ColumnDef } from "@atscript/ui";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const avatar = computed(() => getCellValue(props.row, "avatar"));
const name = computed(
  () => `${getCellValue(props.row, "firstName")} ${getCellValue(props.row, "lastName")}`,
);
</script>

<template>
  <td>
    <img :src="String(avatar)" class="as-identity-avatar" alt="" />
    <span>{{ name }}</span>
  </td>
</template>
```

:::

::: react

```tsx
// cells/IdentityCell.tsx
import type { AsCellComponentProps } from "@atscript/react-table";

export function IdentityCell({ row, cellProps }: AsCellComponentProps) {
  return (
    <td {...cellProps}>
      <img src={String(row.avatar)} className="avatar" alt="" />
      <span>
        {String(row.firstName)} {String(row.lastName)}
      </span>
    </td>
  );
}
```

A path with a dot, such as `address.city`, is read with
`getCellValue(row, "address.city")`.

:::

The deps are harvested from the visible columns: they ride **only**
while `username` is displayed, and disappear if the user toggles that
column off. `@ui.table.exclude` removes `avatar` / `firstName` /
`lastName` from the table entirely — they never become columns, can't
be added from the config dialog, and aren't filterable or sortable —
while `@ui.table.selectWith` still pulls their data into the payload so
the cell can read them.

### Renderless renderers — `alwaysSelected` {#renderless-renderers-alwaysselected}

A list or cards of your own inside `<AsTableRoot>` have no column to hang
`@ui.table.selectWith` on. Use the table-level `alwaysSelected` prop to
add leaf paths to `$select` unconditionally, regardless of which
columns are visible:

::: vue

```vue
<AsTableRoot url="/db/users" :always-selected="['avatar', 'firstName', 'lastName']">
  <template #default="{ results }">
    <article v-for="row in results" :key="String(row.id)" class="as-user-card">
      <img :src="String(row.avatar)" alt="" />
      <span>{{ row.firstName }} {{ row.lastName }}</span>
    </article>
  </template>
</AsTableRoot>
```

:::

::: react

```tsx
import { AsTableRoot, useTableState } from "@atscript/react-table";

const FIELDS = ["avatar", "firstName", "lastName"];

export const Users = () => (
  <AsTableRoot url="/db/users" alwaysSelected={FIELDS}>
    <UserCards />
  </AsTableRoot>
);

function UserCards() {
  const users = useTableState((state) => state.results);
  return users.map((user) => (
    <article key={String(user.id)}>
      <img src={String(user.avatar)} alt="" />
      {String(user.firstName)} {String(user.lastName)}
    </article>
  ));
}
```

:::

`alwaysSelected` is additive — it only unions extra paths into the
projection; it never restricts or removes anything. More on such an interface:
[Your own UI](/tables/own-ui).

### DOs and DON'Ts

- **DO** co-locate per-column deps with `@ui.table.selectWith` — they
  ride exactly when the owning column is visible.
- **DO** reach for `alwaysSelected` when a renderless table needs fields unconditionally, with no column to attach deps
  to.
- **DON'T** use either for a number cell's currency or unit sibling
  (`@db.amount.currency.ref` / `@db.unit.ref`). moost-db already
  includes those server-side whenever the amount is projected — they
  ride for free.
- **DON'T** expect the extra fields to surface as columns, appear in the
  config dialog, or ride while the owning column is hidden. Need them
  unconditionally? Use `alwaysSelected`.

Both sources degrade gracefully: a declared dep that the (possibly
access-narrowed) metadata doesn't expose — e.g. a field removed by
server-side access control for the current user — is silently dropped
rather than requested, so projecting a field the user can't see never
errors.

See the [Annotations Reference](/tables/annotations) for the
`@ui.table.selectWith` row.

## Next steps

- [Cells](/tables/cells) — the built-in cell library and locale
  provider.
- [Customization](/tables/customization) — replace dialogs, headers,
  row actions, the column menu.
