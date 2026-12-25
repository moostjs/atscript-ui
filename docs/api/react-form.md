---
description: The components, hooks and types of @atscript/react-form - props, callbacks, render props, the form handle, field props, inputs, pickers, focus and texts.
outline: [2, 3]
framework: react
counterpart: /api/vue-form
---

# @atscript/react-form

Forms from your `.as` types, for React 19: the components, and the hooks they are made of. The guide is [Forms](/forms/). This page lists what each export takes and gives.

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/react-form
```

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderForm({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
}
```

Every component also has a file of its own, such as `@atscript/react-form/as-input`. The part without components is `@atscript/react-form/locale` ([Language and texts](#language-and-texts)). The options of `useAsPicker()` have the type `UseAsPickerOptions`, its result has `UseAsPickerReturn`: so it is for all hooks. Keep all packages of Atscript UI at the same version.

The components render on a server. They are client components, so a file that uses them has `"use client"` in an app with React Server Components ([Next.js](/guide/nextjs)).

## Components

The type of the props of a component is `As…Props`, such as `AsFormProps`.

### `<AsForm>` {#asform}

A form with all its fields. Give it the options of [`useAsForm()`](#useasform-options), or a `form` that you have made with it.

| Prop                             | Default           | Meaning                                                                                                                                      |
| -------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `types`                          | required          | The component for each [field type](/forms/field-types): [`createDefaultTypes()`](#createdefaulttypes), or a map of your own                 |
| `components`                     | —                 | Your components by the name in `@ui.form.component`                                                                                          |
| `def`, `formData`, `onSubmit`, … | —                 | The form itself: all [`UseAsFormOptions`](#useasform-options). Not together with `form`                                                      |
| `form`                           | —                 | A handle from `useAsForm()`, to act on the form from around it. One handle is for one form on the page                                       |
| `hideRootTitle`                  | `false`           | Leaves out the title of the form, when your page shows it. The description stays                                                             |
| `hideSubmit`                     | `false`           | Leaves out the submit button. A button elsewhere submits with `form="id"`                                                                    |
| `renderHeader`                   | —                 | At the top of the form                                                                                                                       |
| `renderBefore`, `renderAfter`    | —                 | Before and after the fields                                                                                                                  |
| `renderError`                    | a banner          | In place of the banner with the errors that belong to no field on the page. Also gets `message` and `dismiss`. Called only for such an error |
| `renderSubmit`                   | the submit button | In place of the submit button. Also gets `text`                                                                                              |
| `renderFooter`                   | —                 | At the bottom, below the fields with `@ui.form.pushDown`                                                                                     |
| `renderLoading`                  | a spinner         | Over the form while it is `loading`                                                                                                          |

Each render prop gets the state of the form:

```typescript
type AsFormRenderState<TFormData = unknown, TFormContext = unknown> = AsFormState<
  TFormData,
  TFormContext
> &
  Pick<AsFormHandle<TFormData, TFormContext>, "submit" | "action" | "reset" | "revert"> & {
    form: AsFormHandle<TFormData, TFormContext>;
  };
```

Other attributes (`id`, `className`, `data-…`) go to the `<form>`. `children` and `onReset` are not taken. `method` is `"post"` unless you pass another one: when a user submits a page before its script runs, the browser sends the form itself, and with GET everything typed, a password too, would stand in the address. `action` is an address for that case, never a function.

Guides: [Around the fields](/forms/customization#around-the-fields), [Submit, Reset and Load from Code](/forms/form-control).

### `<AsFormRoot>` {#asformroot}

A form without any markup: it runs the form while it is on the page, and your components inside draw it.

| Prop            | Default  | Meaning                                                                                                |
| --------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `form`          | required | The handle from `useAsForm()`                                                                          |
| `types`         | —        | For the `<AsField>`s inside. A form without any needs none                                             |
| `components`    | —        | Your components by the name in `@ui.form.component`                                                    |
| `hideRootTitle` | `false`  | Leaves out the title of the form                                                                       |
| `children`      | —        | Your fields, or a function that gets the [`AsFormState`](#useasformstate-select-form) and returns them |

It draws no `<form>`. Yours takes [`form.formProps`](#asformhandle). Guide: [Hooks Only](/forms/own-ui-react).

### `<AsField>` {#asfield}

One field, drawn by the component that `types` and `components` have for it.

| Prop          | Default  | Meaning                                                                                                |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `field`       | required | The field of the definition, from [`fieldOf()`](#fieldof) for example. The same object at every render |
| `error`       | —        | An error of your own, in place of those of the rules. One in `errors` of the form wins over it         |
| `onRemove`    | —        | For a row of a list: removes it                                                                        |
| `canRemove`   | —        | Whether the list may lose a row                                                                        |
| `removeLabel` | —        | The name of the remove button                                                                          |
| `arrayIndex`  | —        | The index of the row, for `#2` in its label                                                            |
| `followValue` | —        | See [`useAsField()`](#useasfield)                                                                      |

Guide: [A Form in Your Own Layout](/forms/own-ui).

### `<AsIterator>` {#asiterator}

Several fields, one `<AsField>` for each, without markup around them.

| Prop                                   | Default      | Meaning                                                                         |
| -------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| `def`                                  | required     | The definition of the form, or `field.objectDef` of an object                   |
| `fields`                               | `def.fields` | Only these fields, such as `def.mainFields`                                     |
| `pathPrefix`, `levels`                 | —            | As for [`<AsFieldScope>`](#asfieldscope)                                        |
| `onRemove`, `canRemove`, `removeLabel` | —            | Passed to every field, for a row of a list whose fields stand without a section |

### `<AsFieldScope>` {#asfieldscope}

Tells the fields inside where they are in the data. `<AsField>` does it for its component. You need it around the fields of an object, a list, a tuple or a union that you draw with `useAsField()` alone.

| Prop         | Default        | Meaning                                                                                                                                            |
| ------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `position`   | the one around | `position` from [`useAsField()`](#useasfield) or [`useAsUnion()`](#useasunion)                                                                     |
| `pathPrefix` | —              | A path to add, when the paths of the fields do not have it                                                                                         |
| `levels`     | `0`            | How many levels of nesting your markup stands for. `1` when a tab takes the place of a section, so that the sections inside look as they do in one |
| `children`   | —              | The fields                                                                                                                                         |

Guide: [Components That Hold Fields](/forms/container-components).

### `<AsCollapsible>` {#ascollapsible}

A section that opens and closes, for an object, a list or a tuple. For an optional one that is not set, it shows the "Add …" button.

| Prop              | Default            | Meaning                                                                                    |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `path`            | required           | `path` of the field. The form remembers by it which sections are open                      |
| `level`           | required           | `level` of the field. Odd levels look like sections, even ones like cards. `0` starts open |
| `title`           | —                  | The heading                                                                                |
| `description`     | —                  | Below the heading                                                                          |
| `defaultOpen`     | `false`            | Starts open. `defaultOpenSections` of the form opens it too                                |
| `optional`        | `false`            | The field is optional                                                                      |
| `optionalEnabled` | `false`            | The optional field is set. While it is not, `empty` or the "Add …" button shows            |
| `onAdd`           | —                  | Sets the value. Without it there is no "Add …" button                                      |
| `locked`          | `false`            | Disables the "Add …" button                                                                |
| `error`           | —                  | Shown above the body, or below the empty state                                             |
| `errorId`         | —                  | The id of the element with the error                                                       |
| `hidden`          | `false`            | Hides the section                                                                          |
| `arrayIndex`      | —                  | The index of a row, for `#2` in the heading                                                |
| `isDirty`         | `false`            | Marks the section as changed                                                               |
| `className`       | —                  | For the root element                                                                       |
| `ref`             | —                  | The `<details>` element. `null` while the empty state shows                                |
| `titleExtras`     | —                  | Next to the heading                                                                        |
| `badges`          | —                  | In the header, before the number of errors                                                 |
| `actions`         | —                  | Buttons at the end of the header                                                           |
| `empty`           | the "Add …" button | In place of the empty state                                                                |
| `children`        | —                  | The body                                                                                   |

While it is closed, the header shows how many errors are inside. Guide: [Collapsible Sections](/forms/collapsible-sections).

### `<AsPickerPopup>` {#aspickerpopup}

A popup below an input, for a list of your own. Escape, a press outside and Tab out of it close it, and nothing around it.

| Prop        | Default                | Meaning                                                                                      |
| ----------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| `open`      | required               | Whether it shows                                                                             |
| `onClose`   | required               | It wants to close                                                                            |
| `anchor`    | required               | The input with what belongs to it, as an element. A press there is not outside               |
| `anchorRef` | required               | A ref to that element                                                                        |
| `inputRef`  | required               | A ref to the input: it keeps the focus while the list opens                                  |
| `align`     | `"center"`             | Which side of a list wider than the input lines up with it: `"start"`, `"center"` or `"end"` |
| `container` | in place, at the input | The element to put the popup in, when something around the input cuts it off                 |
| `className` | —                      | For the popup                                                                                |
| `children`  | required               | The list                                                                                     |

## Parts you can replace

### `createDefaultTypes()` {#createdefaulttypes}

```typescript
function createDefaultTypes(): AsTypeComponents;
```

A new map with our component for each field type. Make it once, outside of your components, and add your own: `{ ...createDefaultTypes(), date: CalendarInput }`. Guide: [What You Can Replace](/forms/customization).

### The field components {#fields}

| Component                                           | Field types                                          |
| --------------------------------------------------- | ---------------------------------------------------- |
| `<AsInput>`                                         | `text`, `textarea`, `password`                       |
| `<AsNumber>`                                        | `number`                                             |
| `<AsDecimal>`                                       | `decimal`                                            |
| `<AsSelect>`                                        | `select`                                             |
| `<AsRadio>`                                         | `radio`                                              |
| `<AsMultiSelect>`                                   | `multiselect`, `tags`                                |
| `<AsCheckbox>`                                      | `checkbox`                                           |
| `<AsDate>`, `<AsDatetime>`, `<AsTime>`              | `date`, `datetime`, `time` (they take `AsDateProps`) |
| `<AsRef>`                                           | `ref`                                                |
| `<AsObject>`, `<AsArray>`, `<AsTuple>`, `<AsUnion>` | `object`, `array`, `tuple`, `union`                  |
| `<AsParagraph>`                                     | `paragraph`                                          |
| `<AsAction>`                                        | `action`                                             |

They take the [props of a field component](#ascomponentprops-v). Which type of a `.as` file gets which of them is in [Field Types](/forms/field-types). These have props of their own:

### `<AsRef>` {#asref}

The picker of a [reference](/forms/references).

| Prop             | Default                | Meaning                                                                               |
| ---------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| `renderTrailing` | —                      | After the input, such as a button that opens a dialog                                 |
| `renderListEnd`  | —                      | Below the rows of the list, such as "See all"                                         |
| `popupContainer` | in place, at the input | The element to put the list in, as `container` of [`<AsPickerPopup>`](#aspickerpopup) |

Both functions get what another picker of the same field needs:

```typescript
interface AsRefRenderState {
  /** What is typed. Empty once the list has closed. */
  searchText: string;
  /** Picks a row: writes its value, fills other fields, validates. */
  selectItem: (row: Record<string, unknown>) => void;
  /** What the list is narrowed to. */
  scope: ValueHelpScope;
  /** The one of the form, if it has one. */
  clientFactory?: ClientFactory | undefined;
  /** Closes the list. */
  close: () => void;
  /** Focuses the input and leaves the list closed: for when your dialog closes. */
  focus: () => void;
}
```

Guide: [Your own button next to the list](/forms/reference-lists#a-picker-of-your-own-next-to-the-list).

### `<AsMultiSelect>` {#asmultiselect}

Several values as chips with a list, or [tags](/forms/choices#tags). It takes `popupContainer`, as `<AsRef>` does.

### `<AsAction>` {#asaction}

The button of a [`ui.action`](/forms/actions).

| Prop    | Default  | Meaning                                                              |
| ------- | -------- | -------------------------------------------------------------------- |
| `text`  | —        | A text before the button: `@ui.form.attr 'text', 'Questions?'`       |
| `align` | `"left"` | `"left"`, `"center"` or `"right"`: `@ui.form.attr 'align', 'center'` |

`@ui.form.disabled` and `@ui.form.fn.disabled` disable the button.

### `<AsFieldShell>` {#asfieldshell}

What our inputs stand in: the label, the description, the buttons to unset or remove, the button of an [action at the input](/forms/actions#at-an-input), the error or the hint, and "Not set". Pass it the props of your component: `<AsFieldShell {...props}>your input</AsFieldShell>`.

| Prop                   | Default               | Meaning                                                                                 |
| ---------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| `children`             | —                     | The input                                                                               |
| `fieldClass`           | —                     | A class for the root element, next to `className`                                       |
| `chromeless`           | `false`               | Leaves out label, description, the unset button and "Not set": your input has its own   |
| `hideEmptyPlaceholder` | `false`               | Shows the input of a field that is not set, in place of "Not set"                       |
| `hideOptionalClear`    | `false`               | Leaves out the unset button                                                             |
| `hideVariantPicker`    | `false`               | Leaves out the switch between the shapes of a union, for a component that shows its own |
| `renderHeader`         | the label             | In place of the label                                                                   |
| `renderStatus`         | the error or the hint | In place of what stands below the input. Give an element of yours the id `statusId`     |
| `afterInput`           | —                     | Below the input                                                                         |

`data-…` and `aria-…` attributes go to its root element, other unknown props go nowhere. The two functions get:

```typescript
interface AsFieldShellState {
  /** Whether to mark the field as changed. */
  isDirty: boolean;
  /** The id for the element that tells a screen reader "modified". */
  statusId: string;
  /** What stands below the input: the error, else the hint. */
  error: string | undefined;
  hint: string | undefined;
}
```

Guide: [In the field shell](/forms/custom-components#in-the-field-shell).

### `AsTypeComponents`, `AsFieldComponents` {#astypecomponents}

```typescript
/** For `types`: by field type, your own of `@ui.form.type` too. */
type AsTypeComponents = {
  text?: AsFieldComponent<string>;
  textarea?: AsFieldComponent<string>;
  password?: AsFieldComponent<string>;
  select?: AsFieldComponent<never>;
  multiselect?: AsFieldComponent<never>;
  tags?: AsFieldComponent<never>;
  radio?: AsFieldComponent<never>;
  checkbox?: AsFieldComponent<boolean>;
  paragraph?: AsFieldComponent<never>;
  action?: AsFieldComponent<never>;
  object?: AsFieldComponent<never>;
  array?: AsFieldComponent<never>;
  union?: AsFieldComponent<never>;
  tuple?: AsFieldComponent<never>;
  ref?: AsFieldComponent<never>;
  decimal?: AsFieldComponent<never>;
  number?: AsFieldComponent<number>;
  date?: AsFieldComponent<never>;
  datetime?: AsFieldComponent<never>;
  time?: AsFieldComponent<never>;
} & AsFieldComponents;

/** For `components`: by the name in `@ui.form.component`. */
type AsFieldComponents = Record<string, AsFieldComponent<never>>;

type AsFieldComponent<V = unknown> = JSXElementConstructor<AsComponentProps<V>> & {
  readsValue?: boolean;
};
```

`never` means a value of any type. A map may leave out what its forms do not use. A field without a component shows a notice.

`MyComponent.readsValue = false` says that a component for an object, a list, a tuple or a union does not use `value`. It then does not render again for every change inside.

## The form

### `useAsFormDef()` {#useasformdef}

```typescript
function useAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  options?: UseAsFormDefOptions<AsFormDefOf<T>["formData"]["value"]>,
): AsFormDefOf<T>;

interface AsFormDefOf<T extends TAtscriptAnnotatedType> {
  def: FormDef<TAtscriptDataType<T>>;
  formData: { value: TAtscriptDataType<T> };
}
```

The definition of a form and its data, made once for the component, and again for another `type`. Hand both to `<AsForm>` or `useAsForm()`.

#### `UseAsFormDefOptions`

| Option                                | Default                    | Meaning                                                                                                                                                                                                                                                     |
| ------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`                                | the defaults of a new form | The record to edit. The form gets a copy. It is compared by content: other data replaces what the form holds, `undefined` leaves the form as it is                                                                                                          |
| `context`                             | —                          | `context` for `@ui.form.fn.value` while the defaults are made                                                                                                                                                                                               |
| `mode`, `metaFields`, `versionColumn` | —                          | As for [`createFormDef()`](/api/ui-forms#createformdef). Another value makes the definition again and keeps the data, so `mode: row ? "edit" : "create"` works for a record that comes later                                                                |
| `dataKey`                             | —                          | For a type that is [read again, in another language](/guide/i18n-types#a-served-form-in-another-language) for example: with the same key the data stays, with what the user has typed. Name the source and the record in it, `"https://a.example/orders/1"` |

The type of the data is that of the **filled** form. A required number, date or reference without a default is missing until the user fills it. Guides: [What Stays the Same](/guide/react-renders), [Save and Conflicts](/forms/saving-edits).

### `createAsFormDef()` {#createasformdef}

```typescript
function createAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  context?: Record<string, unknown>,
  options?: CreateFormDefOptions,
): AsFormDefOf<T>;
```

The same outside of a component, new at each call. The form edits the data in place, so call it once and keep the result.

### `useAsForm()` {#useasform-options}

```typescript
function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): AsFormHandle<TFormData, TFormContext>;
```

Makes a form and returns its [handle](#asformhandle), the same object at every render. The form runs only while one `<AsForm form={form}>` or `<AsFormRoot form={form}>` is on the page.

#### `UseAsFormOptions`

| Option                | Default                            | Meaning                                                                                                                                                                                                                                           |
| --------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `def`                 | required                           | The definition, from `useAsFormDef()`                                                                                                                                                                                                             |
| `formData`            | an empty one of its own            | The container `{ value }` from `useAsFormDef()`. The form edits it in place: pass **the same object at every render**, and none that is frozen                                                                                                    |
| `formContext`         | —                                  | An object of yours for rules and functions: `context` in `@ui.form.fn.…`                                                                                                                                                                          |
| `firstValidation`     | `"on-change"`                      | When a field checks itself before the first submit: `"on-change"`, `"touched-on-blur"`, `"on-blur"` or `"on-submit"`. `"none"` checks nothing, at the submit either. See [When does validation fire](/forms/validation#when-does-validation-fire) |
| `errors`              | —                                  | Errors by path, such as those of a server, `__form` for the form itself. Each hides when its field is edited. A **new** object shows them all again                                                                                               |
| `loading`             | `false`                            | [Locks the form](/forms/form-control#lock-the-form)                                                                                                                                                                                               |
| `trackChanges`        | `false`                            | Compares the data with what was loaded: `isDirty`, `getPatch()`, `revert()`. Read once                                                                                                                                                            |
| `optionalMode`        | that of the app, else `"business"` | `"business"`: an optional field is a plain input. `"technical"`: it can be ["Not set"](/forms/optional-fields#technical-mode-the-tri-state). `@ui.form.optionalMode` of a field wins. Read when a field mounts                                    |
| `defaultOpenSections` | `false`                            | Sections start open, also those that appear later. The rows of a list, and required lists and tuples, always do. Ignored with `sections`                                                                                                          |
| `sections`            | one of its own                     | A store from [`createAsNestedSectionsStore()`](#useasnestedsections), for an "Expand all" of your page. Read once                                                                                                                                 |
| `clientFactory`       | that of the app                    | How the pickers of this form [reach the server](/api/ui-clients#clientfactory). Read once                                                                                                                                                         |
| `onSubmit`            | —                                  | `(data) => void`. The data is valid, and [normalized](/forms/validation#normalized-before-validation)                                                                                                                                             |
| `onError`             | —                                  | `(errors: TAsFormError[]) => void`. A submit was refused                                                                                                                                                                                          |
| `onAction`            | —                                  | `(name, data) => void`. The button of an [action](/forms/actions). The data is normalized, not validated                                                                                                                                          |
| `onUnsupportedAction` | —                                  | `(name, data) => void`. An action that the type does not declare                                                                                                                                                                                  |
| `onChange`            | —                                  | `(type, path, value, data) => void`. The user has finished a change: left an edited input, added or removed a row, switched a shape                                                                                                               |

The callbacks are always those of the last render. Their `data` is the order itself, without the container (`TAsFormValue`).

```typescript
type TAsFormError = { path: string; message: string };
type TAsChangeType = "update" | "array-add" | "array-remove" | "union-switch";
```

### `AsFormHandle` {#asformhandle}

```typescript
interface AsFormHandle<TFormData = unknown, TFormContext = unknown> {
  /** Validates and submits, as the button does. While `loading`: `{ ok: false, errors: [] }`. */
  submit: () => TAsFormSubmitResult<{ value: TFormData }>;
  /** Runs an action, as its button does. */
  action: (name: string) => void;
  /** Back to the values of a new form. */
  reset: () => Promise<void>;
  /** Back to the loaded data. */
  revert: () => Promise<void>;
  /** Sets errors by path; those set before go. */
  setErrors: (errors: Record<string, string>) => void;
  clearErrors: () => void;
  /** Hides one error of `errors`. */
  dismissError: (path: string) => void;
  /** Hides the banner, until the next submit, a reset or new `errors`. */
  dismissFormError: () => void;
  /** The changes as a patch of the record. */
  getPatch: <TPatch extends Record<string, any> = Record<string, unknown>>(
    options?: FormDiffOptions,
  ) => TPatch;
  getChanges: () => FormFieldChange[];
  isDirtyPath: (path: string) => boolean;
  /** After a save: `sent` is `getState().data` from when it began. */
  rebase: (sent?: TFormData) => void;
  /** Takes a newer row, and keeps the edits of the user. */
  rebaseOnto: (row: TFormData, options?: FormRebaseOptions) => RebaseOntoResult;
  getState: () => AsFormState<TFormData, TFormContext>;
  /** For a `<form>` of your own: `method`, `ref` and `onSubmit`. */
  formProps: AsFormElementProps;
}

type TAsFormSubmitResult<TFormData> =
  | { ok: true; data: TAsFormValue<TFormData> }
  | { ok: false; errors: TAsFormError[] };

interface RebaseOntoResult {
  /** Changed on both sides, to different values. */
  conflicts: string[];
  /** The edits that are left on top of the new row. */
  reapplied: FormFieldChange[];
}
```

These functions are for events and effects. While rendering, read the form with [`useAsFormState()`](#useasformstate-select-form): nothing renders again for what a function of the handle returned.

- **`revert`, `getPatch`, `getChanges`, `isDirtyPath`, `rebase` and `rebaseOnto` need `trackChanges`.** Without it they do nothing, or say that nothing has changed.
- **`rebase()`** without an argument, or as an event handler, takes the current data as saved. So does an argument that is not data of this form. Development reports that.
- **`rebaseOnto()`** changes nothing without a row. For a field changed on both sides, `{ conflict: "ours" }` (the default) keeps the value of the user, `"theirs"` takes that of the row.
- **After `reset()` and `revert()`**, `<AsForm>` puts the focus on its first field, if the element that had it is gone.

Guides: [What reset does](/forms/form-control#what-reset-does), [Errors from the Server](/forms/errors), [Change Tracking](/forms/change-tracking), [Save and Conflicts](/forms/saving-edits).

### `useAsFormState()` {#useasformstate-select-form}

```typescript
function useAsFormState<TFormData = unknown, TFormContext = unknown>(
  select?: undefined,
  form?: AsFormHandle<TFormData, TFormContext>,
): AsFormState<TFormData, TFormContext>;
function useAsFormState<R, TFormData = unknown, TFormContext = unknown>(
  select: (state: AsFormState<TFormData, TFormContext>) => R,
  form?: AsFormHandle<TFormData, TFormContext>,
): R;

interface AsFormState<TFormData = unknown, TFormContext = unknown> {
  readonly def: FormDef;
  /** Another number after each reset and for another form: a `key` for what has to start over. */
  readonly mountKey: number;
  readonly title: string | undefined;
  readonly description: string | undefined;
  /** A copy of the data, a new one after each change. */
  readonly data: TFormData;
  /** Your `errors`, without those the user has dealt with. */
  readonly errors: Readonly<Record<string, string | undefined>> | undefined;
  /** The error of the form itself: a rule of its interface, else `__form`. */
  readonly formError: string | undefined;
  /** Errors that no field on the page shows. */
  readonly hiddenErrors: readonly TAsHiddenError[];
  /** `@ui.form.fn.submit.disabled`, or `loading`. */
  readonly submitDisabled: boolean;
  readonly loading: boolean;
  readonly submitText: string;
  readonly formContext: TFormContext | undefined;
  /** These four need `trackChanges`. */
  readonly isDirty: boolean;
  readonly changes: readonly FormFieldChange[];
  readonly isDirtyPath: (path: string) => boolean;
  readonly getPatch: <TPatch extends Record<string, any> = Record<string, unknown>>(
    options?: FormDiffOptions,
  ) => TPatch;
  readonly optionalMode: TOptionalMode | undefined;
  /** Whether the form edits a stored record. */
  readonly edit: boolean;
}

type TAsHiddenError = { path: string; label: string; message: string };
```

What the form shows now. With `select`, the component renders again only when the selected value changes: `useAsFormState((state) => state.isDirty, form)`. Without `form` it is the form around the component.

### `useAsFormContext()` {#useasformcontext}

```typescript
function useAsFormContext<TFormData = unknown, TFormContext = unknown>(): AsFormHandle<
  TFormData,
  TFormContext
>;
```

The handle of the form around the component. It throws outside of a form.

### `useTracked()` {#following-the-state}

```typescript
function useTracked<T>(read: () => T): T;
```

Calls a function that reads the form, and renders the component again when its result changes: `const text = useTracked(displayText)`. Use it for `displayText`, and for the functions of [`useAsFieldScope()`](#useasfieldscope). Called without it, they say what is true now, and nothing follows.

## A field

### `AsComponentProps` {#ascomponentprops-v}

```typescript
interface AsComponentProps<V = unknown> {
  // The value
  /** `undefined` while nothing is filled in. An object or a list is a copy. */
  value: V | undefined;
  onChange(value: V | undefined): void;
  /** Call it when the focus leaves the whole control. */
  onBlur: () => void;
  /** The field holds a value: neither `undefined` nor `null`. */
  isSet: boolean;
  /** What to write when the user empties the input. */
  emptiedValue?: unknown;
  /** The value as text, for a field that is only read. Call it in `useTracked()`. */
  displayText: () => string;

  // Texts
  label?: string | undefined;
  description?: string | undefined;
  hint?: string | undefined;
  placeholder?: string | undefined;
  /** The title of an object, a list or a tuple. */
  title?: string | undefined;
  /** `@ui.form.label.singular`, for "Add address". */
  singularLabel?: string | undefined;

  // State
  error?: string | undefined;
  disabled?: boolean | undefined;
  readonly?: boolean | undefined;
  hidden?: boolean | undefined;
  /** An empty input would not be valid. */
  required?: boolean | undefined;
  /** Changed since it was loaded. `false` without `trackChanges`, and in the rows of a list. */
  isDirty: boolean;

  // Optional fields
  optional?: boolean | undefined;
  optionalMode?: TOptionalMode | undefined;
  onToggleOptional?: ((enabled: boolean) => void) | undefined;
  /** Switched on, and still without a value: show the empty input, not "Not set". */
  switchedOn?: boolean | undefined;

  // The field
  field: FormFieldDef;
  type: string;
  /** The last part of `path`: in a list it is the same in every row. */
  name: string;
  /** `"shipTo.city"`, `"lines.0.qty"`; `""` for the form itself. */
  path: string;
  /** How deep an object or a list is nested. The form itself is 0. */
  level?: number | undefined;
  options?: TFormEntryOptions[] | undefined;
  /** The dictionary of a reference. */
  valueHelp?: ValueHelpInfo | undefined;
  maxLength?: number | undefined;
  autocomplete?: string | undefined;
  /** The on-screen keyboard. */
  inputmode?: HTMLAttributes<HTMLElement>["inputMode"];

  // An action
  /** `@ui.form.action`: its `id` and `label`. */
  formAction?: TFormAction | undefined;
  onAction: (name: string) => void;

  // A row of a list
  arrayIndex?: number | undefined;
  onRemove?: (() => void) | undefined;
  canRemove?: boolean | undefined;
  removeLabel?: string | undefined;

  // Before and after the input
  prefix?: string | undefined;
  suffix?: string | undefined;
  /** CSS classes of icons. */
  prefixIcon?: string | undefined;
  suffixIcon?: string | undefined;
  /** There may be a prefix or a suffix, even if it is empty now: keep its place. */
  hasAdornment: boolean;
  /** Codes, such as `EUR` and `kg`. */
  currencyCode?: string | undefined;
  unitCode?: string | undefined;
  /** Decimals to show, and decimals the database stores. */
  scale?: number | undefined;
  precisionScale?: number | undefined;

  // For the elements
  /** For the root element: the place in the grid and the state too. */
  className: string;
  style?: CSSProperties | undefined;
  inputId: string;
  errorId: string;
  descId: string;
  statusId?: string | undefined;
  /** For `aria-describedby` of the input. */
  ariaDescribedBy?: string | undefined;
}
```

What `<AsField>` gives a component. An attribute from `@ui.form.attr` arrives as one more prop, and wins over one of the same name. Guide: [What the control has to do](/forms/custom-components#the-props).

### `useAsField()` {#useasfield}

```typescript
function useAsField<V = unknown>(
  field: FormFieldDef<V> | FormFieldDef,
  options?: UseAsFieldOptions,
): UseAsFieldReturn<V>;

interface UseAsFieldReturn<V = unknown> extends AsComponentProps<V> {
  /** The component that the maps of the form have for the field. */
  component: AsFieldComponent | undefined;
  /** For `<AsFieldScope position={position}>` around the fields inside. */
  position: AsFieldPosition;
}
```

`<AsField>` as a hook: all that its component would get. The field belongs to the form while your component is on the page.

#### `UseAsFieldOptions`

| Option                                               | Default | Meaning                                                                                                                                                                                                             |
| ---------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `error`                                              | —       | An error of your own, in place of those of the rules. One in `errors` of the form wins over it                                                                                                                      |
| `onRemove`, `canRemove`, `removeLabel`, `arrayIndex` | —       | For a row of a list, as for [`<AsField>`](#asfield)                                                                                                                                                                 |
| `followValue`                                        | `false` | Only for an object, a list, a tuple or a union. `value` is `undefined` unless this is `true`, because the component would then render for every change inside. `"component"`: as `readsValue` of its component says |

Guide: [Hooks Only](/forms/own-ui-react).

### `useAsCustomField()` {#useascustomfield-options}

```typescript
function useAsCustomField<V, TFormData = unknown, TFormContext = unknown>(
  options: UseAsCustomFieldOptions<V, TFormData, TFormContext>,
): UseAsCustomFieldReturn;

interface UseAsCustomFieldReturn {
  /** The error of the form at this path, else that of the first rule that fails. */
  error: string | undefined;
  onBlur: () => void;
  isDirty: boolean;
}
```

Adds rules of your own to the form: for a control that the type does not know, or a second rule beside a field.

#### `UseAsCustomFieldOptions`

| Option       | Default  | Meaning                                                                                                                                                              |
| ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`       | required | Where its errors belong in the data                                                                                                                                  |
| `value`      | required | The value to check                                                                                                                                                   |
| `onChange`   | required | Writes it, at a reset for example                                                                                                                                    |
| `rules`      | —        | Functions `(value, data, context) => true \| string` (`TFormRule`). They run as the fields do, and refuse a submit. They do not run while the field around is hidden |
| `resetValue` | —        | What a reset writes. Only for a value that is not in the data of the form                                                                                            |

Guide: [Your own rules](/forms/custom-components#useasfield).

### `fieldOf()` {#fieldof}

A field by its name, with the type of its value: `fieldOf(def, "total")`. It is the one of [`@atscript/ui`](/api/ui-forms#fieldof).

### `useAsFieldShell()` {#useasfieldshell-props}

```typescript
function useAsFieldShell(props: UseAsFieldShellOptions): UseAsFieldShellReturn;

interface UseAsFieldShellReturn {
  /** The label, and the `#2` of a row. */
  labelParts: { base: string; suffix?: string } | undefined;
  /** Neither disabled nor read-only. */
  editable: boolean;
  /** Show the input, or "Not set" in its place. */
  showEditor: boolean;
  showPlaceholder: boolean;
  /** Which buttons to show. */
  showOptionalClear: boolean;
  showRemove: boolean;
  /** Whether to mark the field as changed. */
  isDirty: boolean;
  /** `undefined` while "Not set" shows. */
  hint: string | undefined;
  statusId: string;
  /** `aria-describedby` for the "Not set" button. */
  placeholderDescribedBy: string | undefined;
  /** For the element around the input. */
  inputRowProps: { onFocus: () => void; onBlur: (event: FocusEvent<HTMLElement>) => void };
}
```

`<AsFieldShell>` without its markup. It takes the props of your component.

## Fields that hold others

Call these in the component of the field. Where you have called `useAsField()` yourself, pass the `position` it returned. They throw for a field of another kind, and without the right position. In a field that is disabled or read-only their functions do nothing.

### `useAsArray()` {#useasarray}

```typescript
function useAsArray(field: FormFieldDef, options?: UseAsArrayOptions): UseAsArrayReturn;

interface UseAsArrayReturn {
  rows: AsArrayRow[];
  /** The kinds of rows to add, when the items are a union. Else empty. */
  variants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: boolean;
  /** `false` at `@expect.maxLength` and `@expect.minLength`, and while locked. */
  canAdd: boolean;
  canRemove: boolean;
  /** `@ui.array.add.label`, `@ui.array.remove.label`. */
  addLabel: string | undefined;
  removeLabel: string | undefined;
  /** Adds a row at the end, of a kind when the items are a union. */
  addItem: (variant?: number) => void;
  removeItem: (index: number) => void;
  /** Removes all rows. An optional list is not set afterwards. */
  clear: () => void;
}

interface AsArrayRow {
  /** The React key. It stays with the row. */
  key: string;
  index: number;
  /** For `<AsField>` or `useAsField()`. */
  field: FormFieldDef;
  remove: () => void;
}
```

#### `UseAsArrayOptions`

| Option     | Default                         | Meaning                                                          |
| ---------- | ------------------------------- | ---------------------------------------------------------------- |
| `position` | the one around the component    | `position` from `useAsField(field)`                              |
| `itemName` | —                               | The label of a row without one of its own, shown as "Address #2" |
| `locked`   | what the form and the field say | Whether rows can be added and removed                            |

Guide: [Your Own Array, Union or Tuple](/forms/own-structures).

### `useAsTuple()` {#useastuple}

```typescript
function useAsTuple(field: FormFieldDef, options?: UseAsTupleOptions): UseAsTupleReturn;

interface UseAsTupleOptions {
  /** `position` from `useAsField(field)`. */
  position?: AsFieldPosition | undefined;
}

interface UseAsTupleReturn {
  positions: AsTuplePosition[];
  isOptional: boolean;
  isEmpty: boolean;
  /** Unsets an optional tuple. */
  clear: () => void;
  /** Gives empty positions their defaults. A required tuple does it by itself. */
  fillMissing: () => void;
}

interface AsTuplePosition {
  field: FormFieldDef;
  /** For the label of a position without one of its own: "Number #2". */
  arrayIndex: number | undefined;
}
```

### `useAsUnion()` {#useasunion}

```typescript
function useAsUnion(field: FormFieldDef, options?: UseAsUnionOptions): UseAsUnionReturn;

interface UseAsUnionOptions {
  /** `position` from `useAsField(field)`. */
  position?: AsFieldPosition | undefined;
}

interface UseAsUnionReturn extends AsUnionVariant {
  /** The field of the shape that shows. */
  innerField: FormFieldDef | undefined;
  isSet: boolean;
  /** The focus is in an input of the shape: keep it on the page, even if the union is empty. */
  editing: boolean;
  /** For `<AsFieldScope>` around the fields of the shape. */
  position: AsFieldPosition;
}

interface AsUnionVariant {
  variants: FormUnionVariant[];
  currentIndex: number;
  /** Switches the shape. Switched back, a shape has its data again. */
  changeVariant: (index: number) => void;
}
```

### `useAsUnionVariant()`, `variantLabel()` {#useasunionvariant}

```typescript
function useAsUnionVariant(): AsUnionVariant | undefined;
function variantLabel(variant: FormUnionVariant, t: UiT, text?: UserTextT): string;
```

`useAsUnionVariant()` is for the component of a shape: the switch of the union around it, `undefined` in any other field. `<AsFieldShell>` shows it by itself, see `hideVariantPicker`. `variantLabel()` is the name of a shape in the language of the app: `variantLabel(variant, t, modelTexts)`, with [`useAsLocale()`](#useaslocale) and [`useAsModelTexts()`](#useasmodeltexts).

## The place in the form

```typescript
/** Where the component is in the data: `"shipTo"`, `"lines.2"`; `""` at the root. */
function useAsPath(): string;

/** How deep: 0 for the form itself, 1 in a section; -1 outside. */
function useAsLevel(): number;

/** The value at a path from the root, and a function that sets it. */
function useAsValueAt<T = unknown>(path: string): UseAsValueAtReturn<T>;

/** The same for a field next to the component. */
function useAsSibling<T = unknown>(name: string): UseAsSiblingReturn<T>;

/** The ones of these fields that are not hidden. */
function useAsVisibleFields(fields: readonly FormFieldDef[] | undefined): FormFieldDef[];

/** The number of errors at each path and below it. */
function useAsDescendantErrorCounts(): ReadonlyMap<string, number>;

/** Hides an error of `errors`, as an edit of the field does. */
function useAsErrorDismiss(): (path: string) => void;

/** `types` and `components` of the form. */
function useAsTypeMap(): UseAsTypeMapReturn;

type UseAsValueAtReturn<T = unknown> = [
  value: T | undefined,
  setValue: (value: T | undefined) => void,
];

interface UseAsTypeMapReturn {
  types: AsTypeComponents;
  components: AsFieldComponents | undefined;
}
```

A value that you set counts as an edit of the user: the field is validated, `onChange` hears of it, and it is in the patch. Objects that are missing on the way are created. For the whole data take `data` of [`useAsFormState()`](#useasformstate-select-form).

Outside of a form, `useAsPath()` and `useAsLevel()` give what is said above, a value is `undefined`, and setting or hiding does nothing. The other hooks throw.

### `useAsFieldScope()` {#useasfieldscope}

```typescript
function useAsFieldScope(): UseAsFieldScopeReturn;

interface UseAsFieldScopeReturn {
  absolutePath: (field: FormFieldDef) => string;
  /** The value of an annotation: computed by the first key, else fixed by the second. */
  resolveProp: <T>(
    field: FormFieldDef,
    fnKey?: string,
    staticKey?: string,
    opts?: TResolveFieldPropOptions<T>,
  ) => T | undefined;
  /** What the functions of `@ui.form.fn.…` get. */
  scopeFor: (field: FormFieldDef, opts?: { withEntry?: boolean }) => TFnScope;
  /** A value as the user reads it. */
  displayText: (
    field: Pick<FormFieldDef, "path" | "prop" | "valueHelpInfo">,
    value: unknown,
    options?: readonly TFormEntryOptions[],
  ) => string;
}
```

About a field inside your component that you do not draw, such as the name of a tab. The functions read the form as it is now. Call them in `useTracked()` to follow it:

```tsx fragment
const { resolveProp } = useAsFieldScope();
const label = useTracked(() => resolveProp<string>(field, UI_FORM_FN_LABEL, META_LABEL));
```

`resolveProp` computes only with the [resolver for functions](/forms/dynamic-fields#install-the-resolver). Its options are those of [`resolveFieldProp()`](/api/ui#resolvefieldprop), and `withEntry`, which adds the state of the field itself as `entry`.

### `useAsOptionalField()` {#useasoptionalfield-field}

```typescript
function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn;

interface UseAsOptionalFieldReturn {
  /** The type has it as optional. */
  optional: boolean;
  /** It holds a value, or was switched on and is still empty. */
  enabled: boolean;
  /** Sets it to its default, else an empty value; or unsets it. */
  toggle: (enabled: boolean) => void;
}
```

Switches an optional field on and off that your component does not draw. A number, a date or a reference has no empty value: `enabled` is `true`, and nothing is in the data until the user has filled it. Guide: [Optional fields](/forms/container-components).

## Sections

### `useAsSection()` {#useassection-options}

```typescript
function useAsSection(options: UseAsSectionOptions): UseAsSectionReturn;

interface UseAsSectionOptions {
  /** `path` and `level` of the field. */
  path: string;
  level: number;
  /** Default: `defaultOpenSections` of the form. */
  defaultOpen?: boolean | undefined;
}

interface UseAsSectionReturn {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** The errors inside. */
  errorCount: number;
}
```

`<AsCollapsible>` without its markup. A refused submit opens the section when an error is inside. Guide: [Collapsible Sections](/forms/collapsible-sections).

### `useAsNestedSections()`, `createAsNestedSectionsStore()` {#useasnestedsections}

```typescript
function useAsNestedSections(store?: AsNestedSectionsStore): UseAsNestedSectionsReturn;

interface UseAsNestedSectionsReturn {
  /** The paths of the open sections. */
  open: ReadonlySet<string>;
  isOpen: (path: string) => boolean;
  allOpen: boolean;
  setOpen: (path: string, open: boolean) => void;
  toggle: (path: string) => void;
  /** Opens all sections on the page. */
  expandAll: () => void;
  collapseAll: () => void;
}

function createAsNestedSectionsStore(options?: {
  /** Sections start open. A function is asked for each. Default `false`. */
  defaultOpen?: boolean | (() => boolean | undefined) | undefined;
}): AsNestedSectionsStore;

/** Its functions are for events. */
interface AsNestedSectionsStore {
  isOpen: (path: string) => boolean;
  allOpen: () => boolean;
  setOpen: (path: string, open: boolean) => void;
  toggle: (path: string) => void;
  expandAll: () => void;
  collapseAll: () => void;
}
```

Which sections are open: in the form around the component, or in a store that your page makes and gives to one form or several as `sections`. Without a store, `useAsNestedSections()` throws outside of a form. Guide: [Expand all from the page](/forms/sections#expand-all-from-the-page).

## Inputs

These hooks take the props of a field component and return the props of an `<input>`: `<input {...useAsNumberInput(props).inputProps} />`. In an input with a `ref` of your own, call both refs.

### `useAsTextInput()` {#useastextinput}

```typescript
function useAsTextInput(
  value: string | number | null | undefined,
  onText: (text: string, event: Event) => void,
  options?: UseAsTextInputOptions,
): UseAsTextInputReturn;

interface UseAsTextInputOptions {
  /** `type` and `autocomplete` of the props: they tell a secret. */
  type?: string | undefined;
  autocomplete?: string | undefined;
}

interface UseAsTextInputReturn {
  inputProps: AsTextInputProps;
}

interface AsTextInputProps {
  /** Not there for a password or a one-time code. */
  value?: string | number | undefined;
  ref: RefCallback<HTMLInputElement | HTMLTextAreaElement>;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}
```

::: warning Pass the props of the field for a password
React writes the `value` of an input into the HTML of the page, where a script that records it can read it. With `options`, a password (`type` is `"password"`) and a code (`autocomplete` is `one-time-code`, `current-password` or `new-password`) stay out of it. `<AsInput>` does this.
:::

Also for a `<textarea>`. While the user composes a character, such as a Japanese one, `onText` waits until it is finished.

### `useAsNumberInput()` {#useasnumberinput}

```typescript
/** For a value that is a text, `field` is required. */
function useAsNumberInput<V = number | string | null>(
  options: UseAsNumberInputOptions<V> & { … },
): UseAsNumberInputReturn;

interface UseAsNumberInputReturn {
  inputProps: AsNumberInputProps;
}

interface AsNumberInputProps extends AsTextInputProps {
  onKeyDown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
}
```

A number in one `<input type="text">`, as the language of the user writes it. The text stays as typed (`10.` on the way to `10.7`) until the focus leaves.

#### `UseAsNumberInputOptions`

| Option              | Default     | Meaning                                                                                                                |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `value`, `onChange` | required    | The value, and what writes it                                                                                          |
| `field`             | —           | Whether it stores a number or the text of a decimal, `"12.50"`. Without it a number. A `value` that is a text needs it |
| `emptiedValue`      | `undefined` | What an emptied input writes                                                                                           |
| `prefix`, `suffix`  | —           | A pasted text may have them                                                                                            |
| `readonly`          | `false`     | No key and no paste changes the value                                                                                  |
| `onBlur`            | —           | The focus has left                                                                                                     |

### `useAsDecimalInput()` {#useasdecimalinput}

```typescript
function useAsDecimalInput<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalInputReturn;

interface UseAsDecimalInputReturn {
  inputProps: AsNumberInputProps;
  /** How many decimals the input takes. */
  scale: number;
}
```

A decimal in one input, without losing a digit: a value that is a text stays a text, and an empty one becomes a text. Without the focus it shows `1,234.50`. The arrow keys step it by 1.

#### `UseAsDecimalOptions`

It has the options of `UseAsNumberInputOptions`, and:

| Option           | Default                  | Meaning                                                                |
| ---------------- | ------------------------ | ---------------------------------------------------------------------- |
| `scale`          | `precisionScale`, else 2 | Decimals to show and to take. A value that has more is shown with them |
| `precisionScale` | —                        | Decimals that the database stores                                      |

### `useAsDecimal()` {#useasdecimal}

```typescript
function useAsDecimal<V = number | string | null>(
  options: UseAsDecimalOptions<V>,
): UseAsDecimalReturn;

interface UseAsDecimalReturn {
  /** The input before the separator, and the one after it. */
  integerProps: AsNumberInputProps & AsDecimalPartProps;
  decimalProps: AsNumberInputProps & AsDecimalPartProps;
  /** With 0 there is no second input. */
  scale: number;
  decimalSeparator: string;
  isNegative: boolean;
  /** `1,234.50` */
  text: string;
}

interface AsDecimalPartProps {
  ref: RefCallback<HTMLInputElement>;
  onPaste: (event: ClipboardEvent) => void;
}
```

A decimal in two inputs that behave like one, as in `<AsDecimal>`: arrow keys and a typed separator go from one to the other, and a pasted number is split.

### `useAsDate()` {#useasdate}

```typescript
function useAsDate<V = number | string | null>(options: UseAsDateOptions<V>): UseAsDateReturn;

interface UseAsDateOptions<V> {
  value: V | undefined;
  onChange(value: V | undefined): void;
  kind: "date" | "datetime" | "time";
  /** Default `undefined`. */
  emptiedValue?: unknown;
  /** Whether it stores a text or a timestamp. Without it the value decides. */
  field?: { prop: TAtscriptAnnotatedType } | undefined;
}

interface UseAsDateReturn {
  inputProps: AsDateInputProps;
}

interface AsDateInputProps {
  type: "date" | "datetime-local" | "time";
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}
```

Writes a date as the field stores it: milliseconds for a number, `YYYY-MM-DD` for `string.date`, an ISO time for `string.isoDate`. A time of day is the text `HH:mm`. Dates are in the time zone of the user.

### `useAsTriStateCheckbox()` {#useastristatecheckbox}

```typescript
function useAsTriStateCheckbox(options: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn;

interface UseAsTriStateCheckboxOptions {
  value: boolean | undefined;
  onChange(value: boolean | undefined): void;
}

interface UseAsTriStateCheckboxReturn {
  inputProps: {
    ref: RefObject<HTMLInputElement | null>;
    checked: boolean;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  };
  indeterminate: boolean;
}
```

A checkbox for a value that may be missing: it is then neither checked nor unchecked. A click writes `true` or `false`, never `undefined`.

## Pickers

### `useAsRefPicker()` {#useasrefpicker}

```typescript
function useAsRefPicker(options: UseAsRefPickerOptions): UseAsRefPickerReturn;

interface UseAsRefPickerReturn {
  /** `"none"`: no dictionary, or the user may not read it. Show a text input. */
  status: "loading" | "ready" | "none";
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  rows: readonly AsRefPickerRow[];
  searching: boolean;
  /** `rows` do not belong to the typed text: a search is due, runs or has failed. */
  pending: boolean;
  /** Searches at once, when `pending` and no search runs. */
  searchNow: () => void;
  selectedKey: string | undefined;
  /** What the input shows: the text of the value, or what is typed. */
  inputText: string;
  /** The user has typed: opens the list and searches. */
  type: (text: string) => void;
  /** What is typed. Empty once the list has closed. */
  searchText: string;
  scope: ValueHelpScope;
  clientFactory: ClientFactory | undefined;
  onFocus: () => void;
  onBlur: () => void;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (row: Record<string, unknown>) => void;
  canClear: boolean;
  /** Empties the field and what the last pick has filled. */
  clear: () => void;
}

interface AsRefPickerRow {
  /** Several rows can hold the same value, so take this as the key. */
  key: string;
  code: string;
  label: string | undefined;
  description: string | undefined;
  /** For `selectItem()`. */
  row: Record<string, unknown>;
}
```

`<AsRef>` without its markup: the list, the search and the text of the input. `UseAsRefPickerOptions` are `value`, `onChange`, `onBlur`, `displayText`, `valueHelp`, `disabled`, `readonly` and `emptiedValue` of the props, so pass the props. Always pick with `selectItem()`: `onChange()` fills no other fields. Guide: [Dropdowns and Picker Dialogs](/forms/reference-lists).

### `useAsPicker()` {#useaspicker}

```typescript
function useAsPicker<T>(options: UseAsPickerOptions<T>): UseAsPickerReturn<T>;

interface UseAsPickerReturn<T> {
  /** For the text input. It keeps the focus while the list is open. */
  inputProps: {
    role: AriaRole;
    autoComplete: "off";
    "aria-autocomplete": "list";
    "aria-expanded": boolean;
    "aria-controls": string | undefined;
    "aria-activedescendant": string | undefined;
    onKeyDown: (event: KeyboardEvent) => void;
  };
  /** For the element with the options, the one that scrolls. */
  listProps: {
    ref: RefObject<HTMLDivElement | null>;
    id: string;
    role: AriaRole;
    tabIndex: -1;
    "aria-multiselectable": true | undefined;
  };
  getOptionProps: (item: T, index: number) => AsPickerOptionProps;
  /** Marks the first option, when the search has changed. */
  markFirst: () => void;
  /** Marks the selected option, when the value was cleared. */
  markSelected: () => void;
}

interface AsPickerOptionProps {
  id: string;
  role: AriaRole;
  "aria-selected": boolean;
  /** For your CSS. */
  "data-state": "checked" | "unchecked";
  /** The marked option, which Enter picks. */
  "data-highlighted": "" | undefined;
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: () => void;
  onClick: () => void;
}
```

The keyboard and the ARIA attributes of an input with a list below it. You filter the options. `<AsPickerPopup>` places the list and closes it on a press outside.

#### `UseAsPickerOptions`

| Option                 | Default  | Meaning                                                                                                                                   |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `items`                | required | The options that show, in their order                                                                                                     |
| `getKey`               | required | `(item) => string`                                                                                                                        |
| `isSelected`           | required | `(item) => boolean`                                                                                                                       |
| `onPick`               | required | An option was clicked, or Enter pressed on the marked one                                                                                 |
| `open`, `onOpenChange` | required | Whether the list is open                                                                                                                  |
| `multiple`             | `false`  | Several can be picked: the list stays open                                                                                                |
| `pending`              | `false`  | The options do not belong to the typed text yet. **Say it when they come from a search**, or Enter picks the first one of an earlier text |
| `onEnter`              | —        | Enter has picked nothing: search now                                                                                                      |

A list that opens marks the selected option. Without one it marks none, or the first with `multiple`. So Enter changes nothing until the user has typed or moved the mark. While the list is open, Enter never submits the form.

```tsx fragment
const picker = useAsRefPicker(props);
const list = useAsPicker({
  items: picker.rows,
  getKey: (row) => row.key,
  isSelected: (row) => row.key === picker.selectedKey,
  onPick: (row) => picker.selectItem(row.row),
  open: picker.isOpen,
  onOpenChange: picker.setOpen,
  pending: picker.pending,
  onEnter: picker.searchNow,
});
```

### `useAsTags()` {#useastags}

```typescript
function useAsTags(options: UseAsTagsOptions): UseAsTagsReturn;

interface UseAsTagsOptions {
  value: (string | number)[] | undefined;
  onChange(value: (string | number)[] | undefined): void;
  /** Whether each tag may stand once only, and whether they are numbers. */
  field?: FormFieldDef | undefined;
  onBlur?: (() => void) | undefined;
}

interface UseAsTagsReturn {
  tags: readonly (string | number)[];
  /** The marked tag, which Backspace removes. */
  marked: number | undefined;
  remove: (index: number) => void;
  inputProps: {
    value: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
  };
}
```

[Tags](/forms/choices#tags) without markup. Enter, a comma or leaving the input adds the typed text. A pasted text is split at its commas. Backspace marks the last tag, then removes it.

### `useAsValueHelp()` {#useasvaluehelp}

```typescript
function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;

interface UseAsValueHelpReturn {
  status: UseAsValueHelpStatus; // "loading" | "ready" | "error"
  /** What the dictionary has: its keys, label and description. */
  resolved: ResolvedValueHelp | null;
  searchText: string;
  /** Searches after a pause in typing. */
  search: (text: string) => void;
  results: readonly Record<string, unknown>[];
  searching: boolean;
  /** `results` do not belong to `searchText`: a search is due, runs or has failed. */
  pending: boolean;
  searchNow: () => void;
  scope: ValueHelpScope;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (item: Record<string, unknown>) => void;
  /** Writes a value without a row, and empties what the last pick has filled. */
  commitValue: (value: unknown) => void;
  /** Writes `value`, empties the search and what the last pick has filled. */
  clear: (value?: unknown) => void;
}
```

The dictionary alone, for a picker that is no list below an input.

#### `UseAsValueHelpOptions`

| Option              | Default  | Meaning                                                                                                                      |
| ------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `info`              | required | `valueHelp` of the props                                                                                                     |
| `value`, `onChange` | required | Those of the props                                                                                                           |
| `onBlur`            | —        | That of the props: a pick validates the field with it                                                                        |
| `open`              | `true`   | Whether the list shows. When a field that narrows the list changes, an open one searches at once, a closed one when it opens |
| `limit`             | `20`     | Rows in one search. Read once                                                                                                |
| `readonly`          | `false`  | Asks for no rows                                                                                                             |

A column or a fill that the user may not read is left out, and development names it in the console.

### Helpers for controls {#helpers-for-controls}

```typescript
/** An input with a list or chips: calls `onLeave` once the user has left all of it. */
function useAsControlUse(onLeave: (() => void) | undefined): UseAsControlUseReturn;

interface UseAsControlUseReturn {
  onInputFocus: () => void;
  onInputBlur: () => void;
  onListOpen: (open: boolean) => void;
  /** A press has changed the value, such as the × of a chip. */
  onEdited: () => void;
}

/** Several inputs that make one value: `<div {...useAsGroupUse(onBlur).groupProps}>`. */
function useAsGroupUse(onLeave: (() => void) | undefined): UseAsGroupUseReturn;

interface UseAsGroupUseReturn {
  groupProps: AsGroupUseProps;
}

interface AsGroupUseProps {
  onFocus: (event: FocusEvent) => void;
  onBlur: (event: FocusEvent) => void;
  onMouseDown: (event: MouseEvent) => void;
  onChange: (event: FormEvent) => void;
}

/** A menu below a button. A press outside or Escape closes the menu alone. */
function useAsDropdown<E extends HTMLElement = HTMLElement>(
  options?: UseAsDropdownOptions,
): UseAsDropdownReturn<E>;

interface UseAsDropdownOptions {
  /** Keeps the menu closed. */
  locked?: boolean | undefined;
}

interface UseAsDropdownReturn<E extends HTMLElement> {
  /** For the element around the button and the menu. */
  ref: RefObject<E | null>;
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  /** Runs `callback`, then closes. */
  select: (callback: () => void) => void;
}

/** Calls `close` for a press outside, which then closes nothing else. */
function useAsOutsidePress(
  open: boolean,
  isInside: (target: EventTarget | null) => boolean,
  close: () => void,
): void;

/** Whether a key belongs to an input method that composes a character: ignore it. */
function isComposing(event: KeyboardEvent): boolean;
```

## Focus {#focus}

Only inputs, selects and textareas are focused, no buttons and checkboxes, unless it says so. A picker that gets the focus this way does not open its list.

```typescript
/** For a dialog that has opened: the first field to edit, else the submit button. */
function focusFirstField(dialog: HTMLElement | null | undefined): void;

/** Call it as a dialog opens; the function it returns gives the focus back. */
function rememberFocus(opener?: Element | null): () => void;

/** The same for `onCloseAutoFocus` of a Radix dialog. */
function useAsFocusReturn(open: boolean): (event?: Event) => void;

/** Keeps the focus in an element while it is locked. */
function useAsBusyFocus(root: RefObject<HTMLElement | null>, busy: boolean): void;

/** For a button that brings in fields, such as "Add address". */
function useAsFocusFirstAfter<E extends HTMLElement = HTMLElement>(): UseAsFocusFirstAfterReturn<E>;

interface UseAsFocusFirstAfterReturn<E extends HTMLElement> {
  /** For the element whose fields get the focus. */
  rootRef: RefObject<E | null>;
  /** Runs `action`, then focuses the first input. `renders`: when it is there. Default `1`. */
  runAndFocus: (action: () => void, renders?: number) => void;
  /** The same for the first input that was not there before. */
  runAndFocusNew: (action: () => void, renders?: number) => void;
}

/** The same with an action that opens the section at `path` too. */
function useAsOptionalAddFlow(options: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn;

interface UseAsOptionalAddFlowOptions {
  path: string;
}

interface UseAsOptionalAddFlowReturn {
  /** For `runAndFocus()`. */
  openingSection: (action: () => void) => () => void;
}

/** Runs an action, then focuses the first input in `scope` that was not there before. */
function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** Removes a row. The focus goes to the remove button of the next row, else to "Add". */
function removeRowKeepingFocus(
  remove: () => void,
  index: number,
  targets: RowFocusTargets,
): Promise<void>;

interface RowFocusTargets {
  rows: () => readonly (Element | undefined)[];
  removeButton: (row: Element) => HTMLElement | null | undefined;
  addButton: () => HTMLElement | null | undefined;
}

/** Empties a field. The focus goes to `button`, or stays at the field. */
function clearKeepingFocus(
  clear: () => void,
  field: HTMLElement | null | undefined,
  button?: () => HTMLElement | null | undefined,
): Promise<void>;

/** For a button beside an input that goes when it is pressed, such as the × of a chip. */
function pressKeepingFocus(
  press: () => void,
  input: () => HTMLElement | null | undefined,
  chip?: { index: number; buttons: () => ArrayLike<HTMLElement> | undefined },
): Promise<void>;

/** For `onFocus` of an input that is replaced more often than edited: selects its text. */
function selectOnFocus(event: { readonly target: EventTarget | null }): void;

/** A focus that opens no list, and whether the focus event of now is one. */
function focusQuietly(element: HTMLElement | null | undefined): void;
function isQuietFocus(): boolean;

/** For `keydown` of a button that adds or removes: a held Enter presses it once. */
function ignoreHeldEnter(event: globalThis.KeyboardEvent): void;

/** What stands where an element stood, after a render has replaced it. */
function replacementOf(element: Element | null | undefined): () => HTMLElement | null;
```

- **`focusFirstField()`** waits for a picker that is loading. In a form that is only read it takes the first button. It moves the focus only when the dialog itself or nothing has it.
- **`rememberFocus()`** gives the focus to `opener`, else to what had it. Safari gives a clicked button no focus, so pass the button there. For an entry of a menu that is gone, the button of the menu gets it.

Guides: [A dialog of your own](/forms/own-ui#a-dialog-of-your-own), [Your Own Array, Union or Tuple](/forms/own-structures).

## Language and texts

Everything here is also in `@atscript/react-form/locale`, for a page without a form. Guide: [Language & Translations](/guide/i18n).

### `<AsLocaleProvider>` {#aslocaleprovider}

The language of the app. One, around everything.

| Prop         | Default             | Meaning                                                                                                                                                                                                                |
| ------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locale`     | that of the browser | A code such as `"de-DE"`, for texts and numbers                                                                                                                                                                        |
| `translate`  | —                   | `(id, params, locale) => string \| undefined`: your translator (`UiTranslate`), asked first. `undefined` takes the built-in text. **Keep the same function** while its texts are the same, or everything renders again |
| `served`     | —                   | In the browser, the texts that the render on the server has used                                                                                                                                                       |
| `ssrContext` | —                   | On a server, an object made for this one render. It collects these texts                                                                                                                                               |
| `children`   | —                   | Your app                                                                                                                                                                                                               |

```typescript
function getAsServedTexts(ssrContext: object): AsServedTexts | undefined;
type AsServedTexts = Readonly<Record<string, Readonly<Record<string, string>>>>;
```

Call `getAsServedTexts()` after the render, and send the result to the browser as JSON, for `served`. `undefined` when the server has served none. Guide: [Server rendering](/guide/i18n-server#server-rendering).

### `useAsLocale()` {#useaslocale}

```typescript
function useAsLocale(): UseAsLocaleReturn;

interface UseAsLocaleReturn {
  /** `undefined` for that of the browser. */
  locale: string | undefined;
  /** A built-in text: `t("UI_CANCEL")`, `t("UI_FORM_ADD", { item: "address" })`. */
  t: UiT;
}
```

The codes are in [`AS_UI_MESSAGES`](/api/ui-values#as-ui-messages).

### `useAsModelTexts()` {#useasmodeltexts}

```typescript
function useAsModelTexts(): UserTextT | undefined;
```

Translates labels, hints and options of your types: the last argument of [`fieldText()`](/api/ui-values#usertext) and `variantLabel()`. `undefined` when the server has translated them. Guide: [Texts of Your Types](/guide/i18n-types#in-your-own-components).

### `useValueHelpTexts()` {#usevaluehelptexts}

```typescript
function useValueHelpTexts(clientFactory?: ClientFactory): UseValueHelpTextsReturn;

interface UseValueHelpTextsReturn {
  /** The text of a code. `peek`: only one that is already loaded. */
  text: (
    field: { valueHelpInfo?: ValueHelpInfo },
    value: unknown,
    opts?: { peek?: boolean },
  ) => ValueText | undefined;
  /** Loads several with one request. */
  load: (info: ValueHelpInfo, values: Iterable<unknown>) => Promise<void>;
}
```

The [texts of codes](/forms/reference-texts) outside of a form: `useTracked(() => texts.text(field, code))`. In a form take `displayText`.

## Helpers

```typescript
/** `className` from what `@ui.form.classes` gives: a text, an object or a list. */
function classOf(value: unknown): string;

/** `style` from what `@ui.form.styles` gives: CSS text, an object or a list. */
function styleOf(styles: unknown): CSSProperties | undefined;

/** The names that are set, joined. */
function cx(...names: (string | false | null | undefined)[]): string;
```

### From `@atscript/ui` {#re-exports}

These are the exports of [`@atscript/ui`](/api/ui), so that a form needs no second import.

| Export                                                                                                                                             | Described in                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `setDefaultClientFactory`, `getDefaultClientFactory`, `resetDefaultClientFactory`, `ClientFactory`, `ClientFactoryOptions`, `TypedClientFactory`   | [Clients & the Meta Cache](/api/ui-clients)             |
| `setDefaultOptionalMode`, `getDefaultOptionalMode`, `resolveOptionalMode`, `emptiedValue`, `isFieldRequired`, `TOptionalMode`                      | [Optional fields](/api/ui-forms#setdefaultoptionalmode) |
| `FormDef`, `FormFieldDef`, `FormUnionVariant`, `FieldPathOf`, `FieldValueAt`, `CreateFormDefOptions`, `TFormAction`                                | [Make a form](/api/ui-forms#createformdef)              |
| `FormFieldChange`, `FormDiffOptions`, `FormRebaseOptions`                                                                                          | [Changes and patches](/api/ui-forms#form-diff-engine)   |
| `optKey`, `optLabel`, `optionValue`, `TFormEntryOptions`, `formatIndexedLabelParts`                                                                | [Form Functions](/api/ui-forms#resolveoptions)          |
| `isObjectField`, `isArrayField`, `isTupleField`, `isUnionField`, `isFieldHidden`, `isFieldDisabled`, `isFieldReadonly`, `hasFieldMeta`, `joinPath` | [@atscript/ui](/api/ui)                                 |
| `META_LABEL`, `UI_FORM_FN_LABEL`, `UI_FORM_OPTIONAL_MODE`                                                                                          | [Annotation keys](/api/ui#annotation-key-constants)     |
| `ValueHelpInfo`, `ValueHelpScope`, `ResolvedValueHelp`, `ValueText`, `ValueLabel`, `ValueLabelArrangement`                                         | [Value Help](/api/ui-value-help)                        |
| `UiT`, `UiTextParams`, `UiTranslate`, `UserTextT`                                                                                                  | [Values & Texts](/api/ui-values)                        |
| `TFnScope`, `TFieldEvaluated`                                                                                                                      | [@atscript/ui-fns](/api/ui-fns#tfnscope)                |

## For adapters

Exported for the other packages for React, and for an adapter of your own. An app does not need them.

| Export                                                                                                                                                                         | What it does                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `useUnit`, `useLive`, `useAsUnitTexts`, `plainOf`, `Unit`, `WatchSource` of `/reactivity`                                                                                      | Tie a component to the state that the packages are built on. `useTracked` of this path also takes a ref. The types of Vue show there |
| `/internal`: `saysSame`, `remember`, `copyOf`, `keptParts`, `sameParts`, `keep`, `useLatest`, `useSame`, `useHandedDown`, `useHydrating`, `writeShown`, `Start`, `OrUndefined` | Only for our own packages: any release may change them                                                                               |
