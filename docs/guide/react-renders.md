---
description: The objects a form or table has to get unchanged from render to render in React, how to load a record, and how to show the state of a form.
framework: react
---

# What Stays the Same

React runs your component again at each render, and an object that you write in its body is a new one each time. A form holds on to a few objects: give it the same ones. With `useAsFormDef` and a constant for the types map this is done:

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

// Outside of the component: one map for the whole app.
const types = createDefaultTypes();

export function OrderForm({ save }: { save: (order: Order) => void }) {
  // The same `def` and `formData` at every render.
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} onSubmit={(order) => save(order)} />;
}
```

## The list

| What                                        | Keep it the same with                                 | Otherwise                                                        |
| ------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| `def`, `formData`                           | `useAsFormDef(type)`                                  | the form starts over at every render, and what was typed is lost |
| `types`, `components`                       | a constant outside of the component                   | every field renders again                                        |
| the components in these maps                | functions at the top level of a file                  | the field is taken off the page and put back: the focus is lost  |
| `errors`, the answer of your server         | `useState`                                            | an error comes back that the user has dealt with                 |
| `translate` of `<AsLocaleProvider>`         | a function outside of the component, or `useCallback` | every text is read again                                         |
| `clientFactory`, `sections`, `trackChanges` | they are read once, when the form starts              | a later value has no effect                                      |

While you develop, the console tells you when `def`, `formData`, `errors` or `translate` is another object at every render.

These may be new every time:

- **Callbacks** such as `onSubmit` and `onChange`. The form calls the one of the last render, so you need no `useCallback`.
- **`data` of `useAsFormDef`** and **`formContext`**. They are compared by their content. A function in `formContext` counts as new each time.
- **`renderFooter`** and the other `render…` props.

## Load a record

`useAsFormDef` takes the record as `data` and makes a copy, so the form never changes your state:

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function EditOrder({ order, save }: { order: Order; save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order, { data: order, mode: "edit" });
  return <AsForm def={def} formData={formData} types={types} onSubmit={(data) => save(data)} />;
}
```

::: warning Other data replaces what the user has typed
When `data` comes with other content later, after a reload for example, it replaces what the form holds.
:::

- **For another record**, let React start another form: `<EditOrder key={order.id} order={order} />`.
- **For a newer version of the same record**, use `rebaseOnto`, which keeps the edits: [A row from a query library](/forms/saving-edits#a-row-from-a-query-library).

A form edits `formData.value` in place. So frozen state of Redux or Immer cannot be its `formData`; give it to `useAsFormDef` as `data`.

## Reading the form while rendering

`useAsForm` returns a handle with functions for events, such as `form.submit()` and `form.reset()`. The handle never changes, so it does not make a component render. What a component shows comes from `useAsFormState`, which renders again when that value changes:

```tsx
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderPage() {
  const { def, formData } = useAsFormDef(Order);
  const form = useAsForm({ def, formData, trackChanges: true });
  const isDirty = useAsFormState((state) => state.isDirty, form);
  return (
    <>
      <button type="button" disabled={!isDirty} onClick={() => form.revert()}>
        Undo
      </button>
      <AsForm form={form} types={types} />
    </>
  );
}
```

- Without a function, `useAsFormState()` gives the whole state, and the component renders at every change of it.
- The function may return a new object or array, such as `(state) => ({ dirty: state.isDirty, text: state.submitText })`. The component renders when one of the values in it is another one.
- `useTableState` and `useWfFormState` work the same way.

## Never edit what you pass in

Make a new object for each change. A row of a table is known by its identity, so an edited row still counts as the old one, also in a new array. Write `rows.map((row) => (row.id === id ? { ...row, status } : row))`.

## React Compiler and Strict Mode

Your components can be compiled. The compiler keeps the result of a call whose arguments did not change, so `form.getChanges()` in the body of a component would show its first answer forever. Read such values with `useAsFormState`.

`<StrictMode>` mounts each component twice while you develop. A form keeps its data, its open sections and its errors, and a workflow is started once.

## Next steps

- [Functions That Throw or Render Without End](./react-errors)
- [Change Tracking](/forms/change-tracking): what differs from the loaded record
- [Hooks Only with React](/forms/own-ui-react): a form without our components
- [`@atscript/react-form`](/api/react-form): all options and hooks
