# `<AsForm>`: props, events, control from code, buttons

Names are those of React; in Vue templates props take dashes (`:form-data`, `track-changes`), callbacks are events (`onSubmit` → `@submit`). The smallest form is in [SKILL.md](../SKILL.md#smallest-form).

## The three parts

- `def`: the description of the form. `formData`: `{ value: record }`, which the form edits in place. Both come from Vue `createAsFormDef(Type, context?, options?)`, called once in the setup, or React `useAsFormDef(Type, { data, context, …options })`.
- `types`: which component shows which kind of field. `createDefaultTypes()` has all; make the map once for the app.

`options`: `mode: "edit"` for a stored record, `metaFields: meta.fields` for a type from `/meta`, `versionColumn: false` to show the version. `context` is for functions that make start values.

**Start values:** text `""`, boolean `false`, list `[]`, `'a' | 'b'` its first value; optional fields, numbers, decimals, dates and references are missing; `@meta.default` wins.

```ts fragment
// Vue: a stored record that comes later. One value: `formData.value.due = "2027-01-16"`
const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });
void load(id).then((order) => (formData.value = order));
```

React: `useAsFormDef(Order, { data: order, mode: "edit" })`; `order` may be `undefined` until it is loaded ([react.md](react.md)).

## Props

| Prop                          | Default         | Meaning                                                                                                    |
| ----------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- |
| `def`, `types`                | required        | see above                                                                                                  |
| `formData`                    | an empty one    | always pass it                                                                                             |
| `components`                  |                 | your components by the name in `@ui.form.component`                                                        |
| `formContext`                 |                 | an object of yours, `context` in functions and rules                                                       |
| `errors`                      |                 | messages by path, `__form` for the whole form: [validation.md](validation.md#errors-of-the-server)         |
| `loading`                     | `false`         | locks the form; nothing submits it                                                                         |
| `firstValidation`             | `"on-change"`   | [when a message appears](validation.md#when-a-message-appears)                                             |
| `trackChanges`                | `false`         | [form-change-tracking.md](form-change-tracking.md). Read once                                              |
| `optionalMode`                | `"business"`    | `"technical"` shows "Not set": [optional-fields.md](optional-fields.md#not-set). Read when a field appears |
| `defaultOpenSections`         | `false`         | sections start open                                                                                        |
| `clientFactory`               | that of the app | how pickers reach the server. Read once                                                                    |
| `hideRootTitle`, `hideSubmit` | `false`         | no title (the description stays), no submit button                                                         |

`id`, `class` and other attributes go to the `<form>`. Do not put `<AsForm>` into a `<form>`.

| Event                                       | Arguments                     | When                                                                                                      |
| ------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `submit`                                    | `(record)`                    | valid, and normalized (`@normalize.*`)                                                                    |
| `error`                                     | `({ path, message }[])`       | a submit was refused                                                                                      |
| `action`                                    | `(name, record)`              | the button of an action; the data is **not** checked                                                      |
| `unsupported-action`, `onUnsupportedAction` | `(name, record)`              | the type has no such action                                                                               |
| `change`                                    | `(type, path, value, record)` | a change is finished: an edited input was left, a row added or removed, a shape switched. Not at each key |

`type` is `"update"`, `"array-add"`, `"array-remove"` or `"union-switch"`.

## Around the fields

| Vue slot                                                  | React prop                                                    | Stands                                                 | Gets too             |
| --------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------ | -------------------- |
| `form.header`, `form.before`, `form.after`, `form.footer` | `renderHeader`, `renderBefore`, `renderAfter`, `renderFooter` | at the top, before and after the fields, at the bottom |                      |
| `form.error`                                              | `renderError`                                                 | in place of the message above the button               | `message`, `dismiss` |
| `form.submit`                                             | `renderSubmit`                                                | in place of the submit button                          | `text`               |
| `form.loading`                                            | `renderLoading`                                               | over the form while `loading`                          |                      |

Each gets the state of the form: `title`, `description`, `data` (Vue: the container; React: the record), `errors`, `formError`, `hiddenErrors`, `loading`, `isDirty`, `changes`, `submitHidden`, `submit`, `action`, `reset`, `revert`, and whether the button is locked: `disabled` in Vue, `submitDisabled` in React.

```vue
<!-- Vue -->
<AsForm :def="def" :form-data="formData" :types="types" hide-root-title @submit="save">
  <template #form.header="{ title }"><h1>{{ title }}</h1></template>
  <template #form.submit="{ text, disabled, reset }">
    <button type="button" @click="reset()">Start again</button>
    <button type="submit" :disabled="disabled">{{ text }}</button>
  </template>
</AsForm>
```

- **An empty slot in Vue leaves the default there**: hide the button with `hide-submit`. In React `renderSubmit={() => null}` is empty.
- A button inside the form without `type="button"` submits it.
- A message of your own has to show `hiddenErrors` as well: [validation.md](validation.md#where-a-message-shows).

## Call the form from code

Vue: `const form = ref<AsFormExposed<typeof formData>>()` and `<AsForm ref="form" …>`; `InstanceType<typeof AsForm>` does not compile. React: `const form = useAsForm({ def, formData, onSubmit, … })` and `<AsForm form={form} types={types} />`; components inside take `useAsFormContext()`.

| Function                                    | Does                                                                                                                                                      |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submit()`                                  | the same as the button. Returns `{ ok: true, data }` or `{ ok: false, errors }`; `errors` is `[]` when the form is `loading`. Does not wait for your save |
| `reset()`                                   | empties the form                                                                                                                                          |
| `revert()`                                  | back to the loaded data; needs `trackChanges`                                                                                                             |
| `setErrors({ … })`, `clearErrors()`         | messages by path, in place of those set before; take all away                                                                                             |
| `action(name)`                              | runs an action                                                                                                                                            |
| `getPatch()`, `rebase()`, `rebaseOnto()`, … | [form-change-tracking.md](form-change-tracking.md)                                                                                                        |

**Two forms, one button:** `const a = first.submit(); const b = second.submit(); if (a.ok && b.ok) …`. With `first.submit().ok && second.submit().ok` the second one shows its messages too late.

**`reset()` gives the values of a new record**, also in a form for a stored one. Optional objects are off, added rows gone. What the form does not show stays: version, related rows, other properties. Errors of the server stay at fields whose value is the same and in `__form`. With change tracking the emptied form counts as unchanged.

**Another record:** `:key="id"` / `key={id}` on the component with the form. Without it the messages of the last submit stay (`clearErrors()`), and the answer to a running save can meet the wrong record.

**`loading`** until the record is there, or during a save in which nobody should type. The focus comes back afterwards. To let the user type on during a save: [canonical-example.md](canonical-example.md).

## The submit button

```atscript
@ui.form.submit.text 'Place the order'
@ui.form.fn.submit.disabled '(data) => !data.product'
export interface Order {
    @meta.label 'Product'
    product: string
}
```

A button elsewhere on the page: `<AsForm id="order" hide-submit …>` and `<button type="submit" form="order">`. Then Enter in a field submits too; with `type="button"` and `submit()` it does not.

**A form with actions only** has no submit button by its type, in `<AsForm>` and `<AsWfForm>`:

```atscript
@ui.form.submit.hidden
// or computed; with both the function decides:
// @ui.form.fn.submit.hidden '(data) => !data.product'
export interface Reminder {
    @meta.label 'Email'
    email?: string

    @ui.form.action 'remind', 'Yes, please'
    remind: ui.action
}
```

- Enter in a field does nothing then. `submit()` from code and a submit button of your own (inside, or `form="id"`) still submit; `formElement.requestSubmit()` without a button does not.
- `form.submit` / `renderSubmit` is left out too. The state has `submitHidden`: what the type says, not the prop.
- `hideSubmit` is for a page that has its own submit button elsewhere: Enter still submits.
- The dialog of a table action keeps its button.

## Actions

More buttons in the form, such as "Save for later". The data never has the field:

```atscript
export interface Order {
    @meta.label 'Product'
    product: string

    @ui.form.action 'save-draft', 'Save for later'
    @ui.form.grid.colSpan 'half'
    saveDraft: ui.action

    // a link below an input
    @meta.label 'Voucher'
    @ui.form.action 'check-voucher', 'Check the voucher'
    voucher?: string

    // "Need help? Write to us", centered below the submit button
    @ui.form.pushDown
    @ui.form.attr 'text', 'Need help?'
    @ui.form.attr 'align', 'center'
    @ui.form.action 'help', 'Write to us'
    help: ui.action
}
```

- `@action="(name, draft) => …"` / `onAction={(name, draft) => …}`. The draft can be incomplete or wrong.
- `@ui.form.disabled` and `@ui.form.fn.disabled` lock the button.
- **An action does not run in a row of a list or in a variant of a union** (`unsupported-action`). For a button in each row write [a component for the row](container-components.md#a-row-of-a-list).
- Your own button for all of them: the entry `action` in `types`. It gets `formAction: { id, label }` and runs it with Vue `emit("action", formAction.id)` / React `onAction(formAction.id)`.
- In a workflow the action goes to the server: skill `atscript-ui-wf`.
