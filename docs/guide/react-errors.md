---
description: What a React form or table shows when one of your functions throws, how to pass a lookup together with the data, and how to stop a component that renders again and again.
framework: react
---

# Functions That Throw or Render Without End

You give functions to forms and tables: rules, selectors, and [`@ui.form.fn.*`](/forms/dynamic-fields) in a type. This page says what happens when one of them throws, how to avoid the most common reason, and what to do about "Maximum update depth exceeded".

## When a function throws

Take `names[id].title` for an `id` that is not there.

| Where it throws                                    | What happens                                                                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| in the first render of the component that shows it | It is an error of the page: the nearest error boundary catches it. Also for a field that starts over after a `reset()` |
| later, in a form                                   | The component keeps the last answer, and everything else goes on. It shows the next good answer at once                |
| in a row function of a table                       | The row has [no answer](/tables/customization#a-row-function-that-throws): the last one may be about another record    |
| in your own component or `render…` prop            | It always goes to the error boundary                                                                                   |

In the second case no error boundary hears of the error. It goes to `reportError`, once for each component, so `window.onerror` and your error tracker get it.

::: warning
A form can show the title of the last record while the function throws for the new one. When a value can be missing, say so in the function: `names[id]?.title`.
:::

## A lookup next to the data

A page often has a record, and something to look its values up in, such as the names of the customers. Give the lookup to the form as `formContext`, and read it from there:

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  formContext={{ names }}
  types={types}
  renderAfter={({ data, formContext }) => <p>{formContext?.names[data.customerId]}</p>}
/>
```

`data` and `formContext` always belong together there. A `render…` prop that reads `names` of your page itself runs once with the new names and the old record, as the form gets a new record right after the render. The same goes for a component of yours that takes the names from a React context: read `useAsFormState((state) => state.formContext)` in it.

- **Set both in one update.** With `form.rebaseOnto(order)` now and the names in a transition, the page shows one before the other.
- **Or start another form.** With `key={order.id}` on the component that calls `useAsFormDef`, no old record is left.

## When a component renders without end

A component that passes something in and reads what comes of it renders again for each of its own renders, if both are new every time. React then stops it with "Maximum update depth exceeded". While you develop, the console says before that what was new each time.

Lists of columns, filters and mapped rows are compared by their content, so they are safe. A function or an element inside a row cannot be compared:

```tsx fragment
// New rows with a new function in each, at every render.
const rows = orders.map((order) => ({ ...order, open: () => show(order.id) }));
```

Make such rows with `useMemo`:

```tsx fragment
const rows = useMemo(
  () => orders.map((order) => ({ ...order, open: () => show(order.id) })),
  [orders, show],
);
```

Better still, leave functions out of rows: `onRowClick` and [the cells of your own](/tables/custom-cells) get the row.

## Next steps

- [What Stays the Same](./react-renders): which objects a form needs unchanged
- [Dynamic Fields](/forms/dynamic-fields): functions in a type
- [Replace Parts of a Table](/tables/customization): row functions
