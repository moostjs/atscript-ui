---
description: A press on the name of a customer in a table opens a small window with the key facts - what it shows, the link to the record, on hover, as a link, footer, own cells and windows.
---

# Quick View of a Record

A table of orders shows the name of the customer. Who is that? With `quickView`, a press on the name opens a small window with the key facts of the customer, and the user stays with the orders:

::: picture
![A table of orders with dotted lines under the names of the customers. Below the name Northlight stands a small window with Bergen, the contact, "Customer since", the open amount and the link "Open customer".](/pictures/tables-quick-view.webp)

1. **A press on a name** opens the window. A fine dotted line shows which names have one.
2. **The title**, and a line below it.
3. **The key facts**, each with its label: [you choose them](#facts).
4. **A link** to [the page of the record](#href), if you give the address.

:::

On a phone the window comes from below.

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot url="/api/orders" :types="types">
    <AsTable
      :quick-view="{
        customerId: { href: '/customers/$1' },
        productId: { fields: ['price', 'stock'], href: '/products/$1' },
        officeId: true,
      }"
    />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import {
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  type QuickViewMap,
} from "@atscript/react-table";

const types = createDefaultCellTypes();
const quickView: QuickViewMap = {
  customerId: { href: "/customers/$1" },
  productId: { fields: ["price", "stock"], href: "/products/$1" },
  officeId: true,
};

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" types={types}>
    <AsTable quickView={quickView} />
  </AsTableRoot>
);
```

:::

It works for the columns whose values are keys of other records: a foreign key (`@db.rel.FK`), or a field with [`@ui.valueHelp`](/tables/annotations). The name keeps the color of the text. It works in `<AsTable>` and `<AsWindowTable>`, with a mouse, a finger and the keyboard.

Two things have to be there:

- **An address for the customers.** The window reads the record where the [picker of a filter](/tables/filter-pickers#dictionary-bindings) reads it: from the `@db.http.path` of the other type. So the table of the customers needs [a controller](https://db.atscript.dev/http/setup) on your server too, also if your app has no page with it.
- **A page of yours for `href`**, if you give one: a route such as `/customers/7`. The table makes the link, not the page.

## What it shows {#facts}

The model of the customer says it, with the annotations that [the pickers](/tables/filter-pickers) use, too:

```atscript
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    id: number

    @ui.dict.label  // the title
    name: string

    @ui.dict.descr  // the line below it
    trade?: string

    @ui.dict.attr   // the facts, each with its label
    city?: string

    @ui.dict.attr
    @db.amount.currency 'EUR'
    openAmount: decimal
}
```

A page can take other facts: `fields` lists them, in the order to show. Each value is written as in a table: amounts with their currency, dates and labels in the language of the user.

A field that this user [may not read](/tables/hidden-fields) is left out. One field with `@ui.dict.descr` or `@ui.dict.attr` is enough for a window, and so are `fields` or `href`. Without any of them, or when the user may read nothing of the records, the names stay plain text.

## The settings of a column {#settings}

| Entry                | Meaning                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `true`               | the facts that the model marks                                                                                |
| `["price", "stock"]` | these fields                                                                                                  |
| `{ … }`              | the settings below                                                                                            |
| `null`               | no quick view, such as for some users only                                                                    |
| **In the object**    |                                                                                                               |
| `fields`             | the facts, in place of the marked ones                                                                        |
| `href`               | the address of the record's page: the window gets a link "Open customer"                                      |
| `name: "link"`       | the name itself is the link to `href`, and a small button beside it opens the quick view                      |
| `hover: true`        | the window opens also when the mouse rests on the name, and goes with the mouse. A press on the name keeps it |

Only `href` may be a function. All the rest is plain data, so it can also come from your server, such as with the settings of a role.

### The link to the record {#href}

`href` is a text with `$1` in the place of the key, as in the [address of an action](/tables/action-links): `"/customers/$1"`. The key is encoded. For any other address take a function; it gets the key: `(id) => \`/shop?product=${id}\``.

The word after "Open" is the label of the column. A plain click goes through [your router](/tables/action-links), Ctrl-click and the menu of the browser work as on any link. An address that is a script (`javascript:`) is refused.

## What the user sees {#behavior}

- **While it loads**, the name and the labels are there already. A record read less than five seconds ago shows at once.
- **An empty value** is "–".
- **No such record, or not for this user:** "There is nothing to show here."
- **No connection:** "This could not be loaded.", with the button "Try again".
- **Closing:** Escape, the cross, a press outside, or a second press on the name. The focus goes back to the name.
- **A name that is cut off** shows itself whole in a small bubble: under a mouse that rests, at the focus of the keyboard and at a long tap. Not while its quick view is open, nor for a column with `hover` or `name: "link"`.
- **The row** works as before: a click beside the name selects it. A press on the name does not select or open the row.

Each name is one more stop for the Tab key. For a table that many people read with the keyboard, one column with a quick view is enough.

The [status](/tables/customization#status) of a cell shows in the name, too. All texts are in the [list of texts](/api/ui-text-codes), to translate.

## More below the facts {#footer}

::: vue

The slot `quick-view-footer` stands beside the link once the record is there. `quick-view-content` replaces the facts. Both get [what the window shows](/api/vue-table#quickviewcontent): `record` with the fields it has read, `row` and `column` of the table, `title` and `facts`.

```vue
<AsTable :quick-view="{ customerId: { fields: ['city', 'email'] } }">
  <template #quick-view-footer="{ record }">
    <a :href="`mailto:${record?.email}`">Write an e-mail</a>
  </template>
</AsTable>
```

:::

::: react

`renderQuickViewFooter` stands beside the link once the record is there. `renderQuickViewContent` replaces the facts. Both get [what the window shows](/api/react-table#quickviewcontent): `record` with the fields it has read, `row` and `column` of the table, `title` and `facts`.

```tsx
import { AsTable } from "@atscript/react-table";

export const OrderRows = () => (
  <AsTable
    quickView={{ customerId: { fields: ["city", "email"] } }}
    renderQuickViewFooter={({ record }) => (
      <a href={`mailto:${String(record?.email)}`}>Write an e-mail</a>
    )}
  />
);
```

:::

`record` has the marked fields and those in `fields`, not the whole customer.

## In a cell of your own {#own-cell}

A [cell of your own](/tables/custom-cells) opens the quick view of its column with one button:

::: vue

```vue
<!-- src/CustomerCell.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useAsQuickViewName, useCellText } from "@atscript/vue-table";

const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellText } = useCellText();
const { isOffered, buttonProps } = useAsQuickViewName(
  () => props.row,
  () => props.column,
);
</script>

<template>
  <td>
    <button v-if="isOffered" v-bind="buttonProps">{{ cellText(row, column) }}</button>
    <template v-else>{{ cellText(row, column) }}</template>
  </td>
</template>
```

:::

::: react

```tsx
// src/customer-cell.tsx
import { useAsQuickViewName, useCellText, type AsCellComponentProps } from "@atscript/react-table";

export function CustomerCell({ row, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  const { isOffered, buttonProps } = useAsQuickViewName(row, column);
  return <td {...cellProps}>{isOffered ? <button {...buttonProps}>{text}</button> : text}</td>;
}
```

:::

## A window of your own {#own-window}

`useAsQuickView()` has what the window shows and closes it. Give your window to the table with `controls.quickView`:

::: vue

```vue
<!-- src/CustomerCard.vue -->
<script setup lang="ts">
import { AsFacts, useAsQuickView } from "@atscript/vue-table";

const { content, close, retry, onLinkClick } = useAsQuickView();
</script>

<template>
  <aside v-if="content" class="card">
    <h2>{{ content.title }}</h2>
    <p v-if="content.phase === 'none'">There is nothing to show here.</p>
    <button v-else-if="content.phase === 'failed'" @click="retry">Try again</button>
    <AsFacts v-else :facts="content.facts" :loading="content.phase === 'loading'" />
    <a v-if="content.link" :href="content.link.href" @click="onLinkClick">{{
      content.link.text
    }}</a>
    <button @click="close">Close</button>
  </aside>
</template>
```

:::

::: react

```tsx
// src/customer-card.tsx
import { AsFacts, useAsQuickView } from "@atscript/react-table";

export function CustomerCard() {
  const { content, close, retry, onLinkClick } = useAsQuickView();
  if (!content) return null;
  const { title, phase, facts, link } = content;
  return (
    <aside className="card">
      <h2>{title}</h2>
      {phase === "none" ? (
        <p>There is nothing to show here.</p>
      ) : phase === "failed" ? (
        <button onClick={retry}>Try again</button>
      ) : (
        <AsFacts facts={facts} loading={phase === "loading"} />
      )}
      {link && (
        <a href={link.href} onClick={onLinkClick}>
          {link.text}
        </a>
      )}
      <button onClick={close}>Close</button>
    </aside>
  );
}
```

:::

For a window that behaves like ours in your own markup, there is `useAsQuickViewWindow()`: it stands beside the name, comes from below on a phone, takes the focus and gives it back, and closes by Escape, a press outside and the Tab key.

::: vue

```vue
<!-- src/CustomerWindow.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { useAsQuickView, useAsQuickViewWindow } from "@atscript/vue-table";

const { content } = useAsQuickView();
const dialog = ref<HTMLDialogElement | null>(null);
useAsQuickViewWindow(dialog);
</script>

<template>
  <dialog v-if="content" ref="dialog" :key="content.id" tabindex="-1">
    {{ content.title }}
  </dialog>
</template>
```

:::

::: react

```tsx
// src/customer-window.tsx
import { useAsQuickView, useAsQuickViewWindow } from "@atscript/react-table";

export function CustomerWindow() {
  const { content } = useAsQuickView();
  const ref = useAsQuickViewWindow();
  return (
    content && (
      <dialog ref={ref} key={content.id} popover="manual" tabIndex={-1}>
        {content.title}
      </dialog>
    )
  );
}
```

:::

In [a table of your own](/tables/own-ui), without `<AsTable>`, put `<AsQuickView />` once inside `<AsTableRoot>`, and give `quickView` to `useTableRenderer()`.

## The facts alone {#as-facts}

`<AsFacts>` is the list of labels and values. It works anywhere on a page, also without a table:

::: vue

```vue
<AsFacts :type="Customer" :row="customer" :fields="['city', 'openAmount']" />
```

:::

::: react

```tsx
import { AsFacts } from "@atscript/react-table";
import { Customer } from "./customer.as";

export const CustomerFacts = ({ customer }: { customer: Customer }) => (
  <AsFacts type={Customer} row={customer} fields={["city", "openAmount"]} />
);
```

:::

For other markup, `useAsFacts(type, row, fields)` gives the same labels and texts.
