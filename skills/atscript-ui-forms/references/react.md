# Forms in React

`@atscript/react-form`, React 19. The rules of rendering (R1–R11) and Next.js come first: [react.md of `atscript-ui`](../../atscript-ui/references/react.md). The other files hold for both frameworks and have React examples; this one has the names and what is only so in React.

## Names

| Vue                                                                               | React                                                                                |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `createAsFormDef(Type, context, options)`                                         | `useAsFormDef(Type, { data, context, …options })` in a component                     |
| `:form-data`, `track-changes`, …                                                  | the same prop in camelCase                                                           |
| `@submit`, `@error`, `@action`, `@unsupported-action`, `@change`                  | `onSubmit`, `onError`, `onAction`, `onUnsupportedAction`, `onChange`                 |
| `form.submitHidden.value`, `submitHidden` of the slots                            | `useAsFormState((s) => s.submitHidden)`, `submitHidden` of the render props          |
| `useAsPasskey(props, (name) => emit("action", name))`: refs                       | `useAsPasskey(props)`: values                                                        |
| slots `form.header`, …                                                            | `renderHeader`, …                                                                    |
| template ref, `AsFormExposed`                                                     | the handle of `useAsForm()`                                                          |
| `useAsFormPatch()`                                                                | the handle in events, `useAsFormState((s) => s.isDirty)` while rendering             |
| `props.model.value`                                                               | `value`, `onChange(value)`; `isSet`                                                  |
| `props.class`, emit `action`                                                      | `className`, `onAction(name)`                                                        |
| `TAsComponentProps`, `TAsTypeComponents`                                          | `AsComponentProps`, `AsTypeComponents`, `AsFieldComponents`                          |
| **`useAsField({ rules, … })`**                                                    | **`useAsCustomField`**. `useAsField(field)` is something else: `<AsField>` as a hook |
| `useAsData()`                                                                     | `useAsSibling(name)`, `useAsValueAt(path)`; `displayText` of `useAsFieldScope()`     |
| `provideAsNestedSectionsStore()`                                                  | `createAsNestedSectionsStore()`, the prop `sections`, `useAsNestedSections(store?)`  |
| `provideAsNestedLevel(1)`                                                         | `<AsFieldScope levels={1}>`                                                          |
| imports of `fieldOf`, `isObjectField`, `optKey`, `META_LABEL` from `@atscript/ui` | also from `@atscript/react-form`                                                     |

## Rules

| #   | Rule                                                                                                                                                                                                                                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`useAsFormDef(Type, { data: row, mode: "edit" })` copies `data` and compares it by content.** The same content in a new object changes nothing; `undefined` leaves the form as it is, so render at once with `loading: !row`. **Other content replaces what the user typed**: keep the first row in state and give later ones to `form.rebaseOnto(row)`. |
| 2   | **`formData` is no React state.** Never copy it into state or read `formData.value` while rendering: `useAsFormState((s) => s.data)` inside the form, `useAsFormState((s) => s.data, form)` outside. It is a new copy after each change.                                                                                                                   |
| 3   | `errors` live in `useState`: a new object shows them all again.                                                                                                                                                                                                                                                                                            |
| 4   | One handle of `useAsForm()` is for one form on the page; two forms call it twice. `<AsForm>` takes `form`, or `def` and `formData`, not both.                                                                                                                                                                                                              |
| 5   | `onChange` of the form comes when a change is finished, not at each key.                                                                                                                                                                                                                                                                                   |
| 6   | `mode: row ? "edit" : "create"` works for a record that comes later: the data stays.                                                                                                                                                                                                                                                                       |
| 7   | A type that is read again in another language: `dataKey` names source and record (`"/api/orders/1"`), then the data stays, with what was typed.                                                                                                                                                                                                            |

## With a query library

TanStack Query and SWR read the row again by themselves. The first one is `data`, each later one goes to `rebaseOnto()`:

```tsx fragment
// rendered with key={order.id}
function OrderForm({ order }: { order: Order }) {
  const [first] = useState(order);
  const { def, formData } = useAsFormDef(Order, { data: first, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });

  // not useEffect: the form would compute values from the old row first
  useLayoutEffect(() => {
    form.rebaseOnto(order); // the user's changes stay on top
  }, [form, order]);

  async function save() {
    const patch = form.getPatch<PatchOf<typeof Order>>();
    const sent = form.getState().data;
    await client.update({ id: order.id, ...patch });
    form.rebase(sent); // before the row is read again
    await queryClient.invalidateQueries({ queryKey: ["orders", order.id] });
  }

  return <AsForm form={form} types={types} />;
}
```

Passing each new row as `data` replaces the changes, and the next patch has the old version and is refused. One save at a time and the errors: as in [canonical-example.md](canonical-example.md#react), which is also the page without such a library.
