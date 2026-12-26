---
description: Atscript UI is logic first, with a look that you can replace. The words its documentation uses - type and annotation, def and formData, types map, root and parts, resolver, meta address, run and token.
---

# Core Concepts

**Atscript UI is logic first; the look is yours.** Fields, labels, checks, errors, options, unsaved changes, queries, filters, sorting, pages, selection, actions, saved views and totals come from your types, and live in public composables, hooks and state. The components that ship with it are one look on top of them. Keep them, replace one field or cell, or write all the markup yourself: the logic stays the same.

The words below are used in the rest of the documentation. Each has its own page with the details.

```text
 order.as ──▶ def ──────────────▶ form
    │          ▲ resolver           │
    │          │                    ▼
    │       types map            formData ──▶ your code
    │
    └──▶ server ── /meta, rows ──▶ table
```

## Type and annotation

A **type** is an interface in an `.as` file; the Atscript docs call it a [model](https://atscript.dev/packages/typescript/#model). An [**annotation**](https://atscript.dev/packages/typescript/annotations) is a line that starts with `@` and adds a fact to what stands below it: a label, a rule, a column width.

```atscript
@meta.label 'Order'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.date
}
```

You import the type into your code and give it to a form. See [The `.as` File](./the-as-file).

## `def` and `formData`

A form needs two things. **`def`** says which fields there are, with their order, rules and layout. It is made from the type once and does not change while the user types. **`formData`** holds the values. It is a container with the record inside: `{ value: { due: "2027-01-15" } }`.

::: vue

`createAsFormDef(Order)` makes both. See [Your First Form](/forms/hello-world).

:::

::: react

`useAsFormDef(Order)` makes both, and gives the same two at each render. See [Your First Form](/forms/hello-world).

:::

A table makes its description itself, from what the server says.

## Types map

The **types map** says which component shows which kind of field or cell: `text`, `number`, `select`, `date` and so on. `createDefaultTypes()` gives the built-in ones. Put your own component under a name, and all fields of this kind use it. See [What You Can Replace](/forms/customization) and [Cells of Your Own](/tables/custom-cells).

## Root and parts

`<AsForm>` renders a whole form. Around a table there are two components: **`<AsTableRoot>`** holds its state, such as filters, sorting and rows, and renders no table. The **parts** inside it, such as `<AsTable>` and `<AsFilters>`, show that state. So you can leave out a part, move it, or [write your own](/tables/own-ui), such as cards on a phone. See [The State of a Table](/tables/state). A form can be taken apart too: [A Form in Your Own Layout](/forms/own-ui).

## Resolver

The **resolver** reads the annotations of a field for the components. By default it reads fixed values, such as `@ui.form.hidden`. With `installDynamicResolver()` it also runs the functions that you write into annotations, such as `@ui.form.fn.hidden '(v, data) => !data.gift'`.

::: warning
These functions are strings that are turned into code. Load types only from sources that you trust. See [Dynamic Fields](/forms/dynamic-fields#security).
:::

## `/meta`

A table has an address, `/api/orders` for example. It first asks `/api/orders/meta`, which describes the columns, the actions and what the user may do, and then for the rows. [Atscript DB](https://db.atscript.dev/http/meta) answers both; [your own function](/tables/query-function) can do it too. That is why a table needs no type in the browser. See [A Server for Tables and Forms](./server).

## Run and token

A [workflow](/workflows/) is a form of several steps that the server leads. One user going through it is a **run**. Between two steps the run waits, and the browser holds a [**token**](https://wooks.moost.org/wf/tokens#what-a-token-is) that says which run it is. The state of the run is in your database, or inside the token in encrypted form. The choice has consequences for security: see [Choose Where the State Lives](/workflows/state-persistence).

## Next steps

- [Quick Start](./quick-start): a form on the page in five minutes
- [Forms](/forms/), [Tables](/tables/) and [Workflows](/workflows/)
- [Styling](/styling/): colors, icons and the look of single parts
