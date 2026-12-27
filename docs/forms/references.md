---
description: A field that holds the id of another record, such as the customer of an order, becomes a searchable list - what the types need, how the list searches, what an empty field means, and how requests are signed.
---

# Pick a Record

An order belongs to a customer. Nobody wants to type the number of a customer, so the form shows a list to search and pick from, and stores the `id`.

## Two types and a controller {#the-annotations}

```atscript
// src/customer.as
@meta.label 'Customer'
@db.table 'customers'
@db.http.path '/api/customers' // [!code highlight]
export interface Customer {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Name'
    @ui.dict.label
    name: string

    @meta.label 'City'
    @ui.dict.descr
    city: string
}
```

```atscript
// src/order.as
import { Customer } from './customer'

@meta.label 'Order'
@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Customer'
    @db.rel.FK // [!code highlight]
    @expect.message 'Pick a customer'
    customerId: Customer.id // [!code highlight]

    @meta.label 'Due'
    due: string.day
}
```

- [`@db.rel.FK`](https://db.atscript.dev/relations/foreign-keys) with the type `Customer.id` says that the field holds the id of a customer.
- `@ui.dict.label` is the text of an entry in the list, `@ui.dict.descr` a second, paler text. Without a label, the list shows the first text field that is no key.
- The list reads from the controller of `Customer`. Make it like the one for orders in [A Server for Tables and Forms](/guide/server): a table in `db.ts`, a controller, and both in `main.ts`.

::: warning The other type needs its address
Without `@db.http.path` on `Customer`, a form made from an imported type does not know where the customers are. It shows a plain number input, and says nothing about it. Write the path as the browser asks for it, here with `/api`. Only a type that comes from a server, as in a workflow, has the path already.
:::

The form itself has nothing special:

::: vue

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log(order.customerId); // 3
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

:::

::: react

```tsx
// src/order-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);

  function save(order: Order) {
    console.log(order.customerId); // 3
  }

  return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
}
```

:::

::: tip Two customers in one type
Give each reference a name of its own, or the compiler refuses them: `@db.rel.FK 'buyer'` and `@db.rel.FK 'payer'`.
:::

A field that refers to a reference is one too: with `customerId: Order.customerId`, another form or a view shows the same list.

## How the list searches {#how-the-picker-resolves-the-target}

The list opens with the first 20 customers. What the user types is looked for on the server:

| The table of customers has                                                                                                         | Found is                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| nothing special                                                                                                                    | the **beginning** of the label, of the description and of a key that is a text, in upper or lower case. A key that is a number has to be typed completely. So does an ObjectId, and a UUID, a date or an IP address where the server does not search the column by its beginning |
| [a text index](https://db.atscript.dev/search/), or fields with [`@db.column.searchable`](https://db.atscript.dev/search/fallback) | what the search of the table finds                                                                                                                                                                                                                                               |

So with nothing special, "berl" finds the customers in Berlin, "004" finds the product `0042`, and "pot" does not find "Teapot". When people type a word from the middle of a name, mark the fields:

```atscript
@db.table 'products'
@db.http.path '/api/products'
export interface Product {
    @meta.id
    @db.column.searchable
    sku: string

    @ui.dict.label
    @db.column.searchable
    name: string
}
```

There are never more than 20 entries. The user types more to find the others, or opens [a dialog with a table](./reference-lists#a-picker-dialog-asrefpicker).

If the table lets clients [filter only by some fields](https://db.atscript.dev/http/query-gate), only these are searched.

## Working with the list {#picker-ux}

::: picture
![The field Customer twice. First with "Harbour Teas (101)". Then with the focus: the input has 101, and below it is a list of customers with their numbers and cities.](/pictures/forms-reference.webp)

1. **At rest** the input shows the name with the id. [Codes with a Text](./reference-texts) has the other ways.
2. **With the focus** it shows the id alone, and the list opens. The city is the `@ui.dict.descr`.

:::

- **Enter** picks the marked entry. While the list is open, it never submits the form. Pressed before the search has answered, it searches at once and picks nothing.
- **Deleting the text does not empty the field.** When the user leaves the input, the picked customer is back. The × empties the field.
- A field that is read-only or disabled has no list and no ×.

## Empty and required {#in-a-new-form}

A new form starts without a customer, also when the field is required. Then a submit is refused, with the text of `@expect.message`, or "Must not be empty".

`@meta.required` is for text, and a compile error on an id that is a number.

### What the × writes {#clearing-a-reference}

| Field                        | The × writes                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `customerId?`, new record    | nothing: the field is left out                                                                                           |
| `customerId?`, stored record | `null`, so that a save clears it. The form has to know that it [edits a stored record](./optional-fields#emptied-inputs) |
| `customerId`, required       | `null`, or `""` if the key is a text. The form cannot be submitted until a customer is picked                            |

Write an optional reference as `customerId?: Customer.id`. With `Customer.id | null` the form shows a plain input and no list.

If `""` is a value for you, such as "copy from nothing", give a text key the default `''` with `@meta.default ''`. Then `""` is accepted.

## What the server has to check {#security}

The list asks the server with the rights of the user, so the user sees the customers that the controller of `Customer` shows. [Limit the rows](https://db.atscript.dev/http/row-access) there.

::: warning A list is no check
A client can send any id, also one that the list never showed. The database refuses an id that does not exist, and the message then stands at the field (see [Errors from the Server](./errors)). Whether **this user** may use the customer is for your [write rules](https://db.atscript.dev/http/write-rules) to say.
:::

## Sign the requests {#authenticated-fetches-clientfactory}

The list sends the cookies of the page. If your API wants a token in a header, say how a client is made, once, before the first form:

::: vue

```ts
// src/main.ts
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/vue-form";
import { getToken } from "./session"; // your own

setDefaultClientFactory(
  (url, options) =>
    new Client(url, {
      ...options,
      // a function: it is asked before each request, so a renewed token is used
      headers: () => ({ Authorization: `Bearer ${getToken()}` }),
    }),
);
```

:::

::: react

```tsx
// src/main.tsx
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/react-form";
import { getToken } from "./session"; // your own

setDefaultClientFactory(
  (url, options) =>
    new Client(url, {
      ...options,
      // a function: it is asked before each request, so a renewed token is used
      headers: () => ({ Authorization: `Bearer ${getToken()}` }),
    }),
);
```

:::

It counts for tables too. For a single form there is the prop `clientFactory`, with a function of the same kind. Keep `...options`: the library passes the language and other things in it.

If you sign users in with Aooth, the cookies are enough. Its [`createAuthedFetch()`](https://aooth.moost.org/auth/client), given to the client as `fetch`, also renews a session that has run out and sends the request again.

::: warning With a `fetch` of your own, pass on its second argument
It holds the method, the body and the headers. Without it a save goes out as a plain `GET`, and nothing is stored:

```ts fragment
fetch: (input, init) => fetch(input, { ...init, credentials: "include" });
```

:::

## When customers change {#after-a-change}

The same search is not sent again within 5 seconds, and names once read are kept. After your own code has written a customer, let the lists ask again:

```ts fragment
import { invalidateValueHelpCache } from "@atscript/ui";

await customers.insert({ name: "Acme", city: "Berlin" });
invalidateValueHelpCache();
```

The actions of a table do this themselves.

If the address of the customers cannot be reached, or the user has no access, the field becomes a plain input with the id. If only a search fails, the list says so, and Enter sends it again.

## Next steps

- [Pick from a Dictionary](./reference-bindings): a list without a foreign key, narrowed by other fields, and one that fills other fields.
- [Dropdowns and Picker Dialogs](./reference-lists): other looks for the same field.
- [Codes with a Text](./reference-texts): what stands next to the id.
