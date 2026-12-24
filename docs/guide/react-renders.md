---
outline: deep
framework: react
---

# React: What Stays the Same Between Renders

A component runs again at every render, and an object written in its body is a new one each time. A form
holds on to a few objects: hand it the same ones. Most of it comes for free with `useAsFormDef`; this page
is the full list.

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

// Outside of the component: one map for the whole app.
const types = createDefaultTypes();

export function ContactForm({ save }: { save: (contact: Contact) => void }) {
  // The same `def` and `formData` at every render.
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} onSubmit={(data) => save(data)} />;
}
```

## The list

| What                                        | Keep it the same with                                 | Otherwise                                                        |
| ------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| `def`, `formData`                           | `useAsFormDef(type)`                                  | the form starts over at every render, and what was typed is lost |
| `types`, `components`                       | a constant outside of the component                   | every field renders again                                        |
| the components in these maps                | functions at the top level of a file                  | the field is taken off the page and put back: the focus is lost  |
| `errors` (the answer of the server)         | `useState`                                            | an error comes back that the user has dealt with                 |
| `translate` of `<AsLocaleProvider>`         | a function outside of the component, or `useCallback` | every text is read again                                         |
| `clientFactory`, `sections`, `trackChanges` | read once, when the form starts                       | a later value has no effect                                      |

While developing, the console says so when `def`, `formData`, `errors` or `translate` is another one at
every render.

These may be new every time:

- **Callbacks** (`onSubmit`, `onChange`, …). The form calls the one of the last render. You need no
  `useCallback`.
- **`data` of `useAsFormDef`**. It is compared by its content: `{ data: { name } }` is fine.
- **`formContext`**. It is compared by its content. A function in it counts as new each time.
- **`renderFooter` and the other `render…` props**.

## Data from the server

`useAsFormDef` takes the record as `data` and makes a copy, so the form never changes your state. Data
with other content that comes later replaces what the form holds: that is how a form follows a reload.

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();

export function EditContact({ contact, save }: { contact: Contact; save: (c: Contact) => void }) {
  const { def, formData } = useAsFormDef(Contact, { data: contact, mode: "edit" });
  return <AsForm def={def} formData={formData} types={types} onSubmit={(data) => save(data)} />;
}
```

It also replaces what the user has typed since. For another record, let React start a new form:
`<EditContact key={contact.id} contact={contact} />`. To take over a newer version and keep the edits of
the user, use `rebaseOnto`: see [a row from a query library](/forms/change-tracking#a-row-from-a-query-library).

The form edits its container in place, `formData.value`. So it is not state of React, and frozen state of
Redux or Immer cannot take its place: `useAsFormDef` makes a copy of it.

## Reading the form while rendering

`useAsForm` returns a handle with functions for events: `form.submit()`, `form.reset()`. The handle never
changes, so it does not make a component render. What a component shows comes from `useAsFormState`, which
renders again when that value changes:

```tsx
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();

export function ContactPage() {
  const { def, formData } = useAsFormDef(Contact);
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

With a function, only that value counts. Without one, `useAsFormState()` gives the whole state and the
component renders at every change of it. The function may return a new object or array:
`(state) => ({ dirty: state.isDirty, text: state.submitText })` renders when one of its values is another.
`useTableState` and `useWfFormState` work the same way.

Replace what you pass in, never edit it. A copy of an edited list of columns or filters is still seen as another
one, but a row is known by its identity: an edited row is the same one, also in a new array. Write
`rows.map((row) => (row.id === id ? { ...row, name } : row))`.

## A lookup next to the data

A page often has a record and something to look its values up in, such as the names of its customers. Hand
the lookup to the form as `formContext`, and read it from there:

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  formContext={{ names }}
  types={types}
  renderAfter={({ data, formContext }) => <p>{formContext?.names[data.customer].title}</p>}
/>
```

`data` and `formContext` of the state belong together. The form gets the record of a render right after it,
so a render prop that reads `names` of the page itself runs once with the new names and the last record. The
same goes for a component of yours that takes the names from a React context: there,
`useAsFormState((state) => state.formContext)` has the right ones. A `key={record.id}` on the component with
`useAsFormDef` does it, too: another record is then another form.

Set both in one update. Of two updates, such as `form.rebaseOnto(row)` now and the names in a transition, the
page shows one before the other.

## A function that throws

A function you give to `useAsFormState`, a rule, or one of the [`@ui.form.fn.*`](/forms/dynamic-fields) may
throw: `names[id].title` for an `id` that is not there, say.

- In the first render of the component that shows it, this is an error of the page: the nearest error
  boundary catches it. The same is true for a field that starts over after a `reset()`.
- On the page, the component keeps what the function said last, and everything else goes on. The error goes
  to `reportError`, once for each component, so `window.onerror` and your error tracker hear of it. No error
  boundary does. The new text shows as soon as the function answers.

So a form may show the title of the last record while the function throws for the new one. When a value
can be missing, write it down: `names[id]?.title`. A table keeps nothing: the last answer may be about another
record, so a [row function that throws](/tables/customization#a-row-function-that-throws) has no answer for that
row, also in the first render. What your own components and render props throw while
they render goes to the error boundary, always.

## When a component renders without end

A component that passes something in and reads what comes of it can render again for each of its own renders,
if both are new every time. The packages compare what they can: a list of columns or a filter by its content,
the handlers of `rowAttrs` not at all, as the last ones are called. Rows of your own may be mapped while
rendering, too. What cannot be compared is a function or an element inside of data:

```tsx fragment
// New rows with a new function in each, at every render.
const rows = orders.map((order) => ({ ...order, open: () => show(order.id) }));
```

If the component also reads such a row back, from the toolbar's state for example, React stops it with "Maximum
update depth exceeded". The console says before that what was new each time. Make it with `useMemo`:

```tsx fragment
const rows = useMemo(
  () => orders.map((order) => ({ ...order, open: () => show(order.id) })),
  [orders, show],
);
```

## React Compiler

Your components can be compiled. The rule above matters more then: the compiler keeps the result of a call
whose arguments did not change, so `form.getChanges()` in the body of a component would show the first
answer for good. `useAsFormState` is a hook and is not affected.

## Strict Mode

`<StrictMode>` mounts every component twice while developing. A form keeps its data, its open sections and
its errors, and a workflow is started once.

## See also

- [`useAsFormDef`](/api/react-form#useasformdef-type-options), [`useAsForm`](/api/react-form#useasform-options),
  [`useAsFormState`](/api/react-form#useasformstate-select-form)
- [Your own UI](/forms/own-ui-react)
- [Next.js](./nextjs): what a server component can hand to a form.
