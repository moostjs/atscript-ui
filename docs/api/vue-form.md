---
description: The components, composables and types of @atscript/vue-form - props, events, slots, what the form gives you, field props, inputs, pickers, focus and texts.
outline: [2, 3]
framework: vue
counterpart: /api/react-form
---

# @atscript/vue-form

Forms from your `.as` types, for Vue 3: the components, and the composables they are made of. The guide is [Forms](/forms/). This page lists what each export takes and gives.

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/vue-form
```

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const { def, formData } = createAsFormDef(Order);
const types = createDefaultTypes();

function save(order: Order) {
  console.log(order.total);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

Every component also has a file of its own, such as `@atscript/vue-form/as-input`, with the component as the default export. The part without components is `@atscript/vue-form/locale` ([Language and texts](#language-and-texts)). The options of `useAsNumber()` have the type `UseAsNumberOptions`, its result has `UseAsNumberReturn`: so it is for all of them (`Use…Options`, `Use…Return`). Keep all packages of Atscript UI at the same version.

With [`AsResolver()`](/api/ui-styles#asresolver) you use `<AsForm>`, `<AsField>`, `<AsIterator>` and `<AsCollapsible>` without an import. All others need one.

## Components

### `<AsForm>` {#asform}

A form with all its fields. `Props` of `@atscript/vue-form/as-form` is the type of its props.

| Prop                  | Default                            | Meaning                                                                                                                                                                                                                                           |
| --------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `def`                 | required                           | The definition, from [`createAsFormDef()`](#createasformdef)                                                                                                                                                                                      |
| `formData`            | an empty one of its own            | The container `{ value }` from `createAsFormDef()`. The form edits it in place                                                                                                                                                                    |
| `types`               | required                           | The component for each [field type](/forms/field-types): [`createDefaultTypes()`](#createdefaulttypes), or a map of your own                                                                                                                      |
| `components`          | —                                  | Your components by the name in `@ui.form.component`                                                                                                                                                                                               |
| `formContext`         | —                                  | An object of yours for rules and functions: `context` in `@ui.form.fn.…`                                                                                                                                                                          |
| `firstValidation`     | `"on-change"`                      | When a field checks itself before the first submit: `"on-change"`, `"touched-on-blur"`, `"on-blur"` or `"on-submit"`. `"none"` checks nothing, at the submit either. See [When does validation fire](/forms/validation#when-does-validation-fire) |
| `errors`              | —                                  | Errors by path, such as those of a server, `__form` for the form itself. Each hides when its field is edited. A **new** object shows them all again                                                                                               |
| `loading`             | `false`                            | [Locks the form](/forms/form-control#lock-the-form)                                                                                                                                                                                               |
| `trackChanges`        | `false`                            | Compares the data with what was loaded: `isDirty`, `getPatch()`, `revert()`. Read once                                                                                                                                                            |
| `optionalMode`        | that of the app, else `"business"` | `"business"`: an optional field is a plain input. `"technical"`: it can be ["Not set"](/forms/optional-fields#technical-mode-the-tri-state). `@ui.form.optionalMode` of a field wins. Read when a field mounts                                    |
| `defaultOpenSections` | `false`                            | Sections start open, also those that appear later. The rows of a list, and required lists and tuples, always do. Ignored with a store of [`provideAsNestedSectionsStore()`](#useasnestedsections) above the form                                  |
| `clientFactory`       | that of the app                    | How the pickers of this form [reach the server](/api/ui-clients#clientfactory). Read once                                                                                                                                                         |
| `hideRootTitle`       | `false`                            | Leaves out the title of the form, when your page shows it. The description stays. Read once                                                                                                                                                       |
| `hideSubmit`          | `false`                            | Leaves out the submit button. A button elsewhere submits with `form="id"`                                                                                                                                                                         |

| Event                | Arguments                   | When                                                                                           |
| -------------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| `submit`             | `(data)`                    | The data is valid, and [normalized](/forms/validation#normalized-before-validation)            |
| `error`              | `(errors: TAsFormError[])`  | A submit was refused                                                                           |
| `action`             | `(name, data)`              | The button of an [action](/forms/actions). The data is normalized, not validated               |
| `unsupported-action` | `(name, data)`              | An action that the type does not declare                                                       |
| `change`             | `(type, path, value, data)` | The user has finished a change: left an edited input, added or removed a row, switched a shape |

`data` is the order itself, without the container (`TAsFormValue`).

```typescript
type TAsFormError = { path: string; message: string };
type TAsChangeType = "update" | "array-add" | "array-remove" | "union-switch";
```

| Slot                        | In place of       | Meaning                                                                                                         |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `form.header`               | —                 | At the top of the form                                                                                          |
| `form.before`, `form.after` | —                 | Before and after the fields                                                                                     |
| `form.error`                | a banner          | The errors that belong to no field on the page. Also gets `message` and `dismiss`. Drawn only for such an error |
| `form.submit`               | the submit button | Also gets `text`. An empty slot does not remove the button, `hideSubmit` does                                   |
| `form.footer`               | —                 | At the bottom, below the fields with `@ui.form.pushDown`                                                        |
| `form.loading`              | a spinner         | Over the form while it is `loading`                                                                             |

Each slot gets the [state of the form and its functions](#slotprops).

Other attributes (`id`, `class`, `data-…`) go to the `<form>`. `method` is `"post"` unless you pass another one: when a user submits a page before its script runs, the browser sends the form itself, and with GET everything typed, a password too, would stand in the address.

Guides: [Around the fields](/forms/customization#around-the-fields), [Submit, Reset and Load from Code](/forms/form-control).

A form without our markup, for your own `<form>`, is a component that calls [`useAsForm()`](#useasform-options).

### `<AsField>` {#asfield}

One field, drawn by the component that `types` and `components` have for it.

| Prop          | Default  | Meaning                                                                                        |
| ------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `field`       | required | The field of the definition, from [`fieldOf()`](#fieldof) for example                          |
| `error`       | —        | An error of your own, in place of those of the rules. One in `errors` of the form wins over it |
| `onRemove`    | —        | For a row of a list: a function that removes it                                                |
| `canRemove`   | `false`  | Whether the list may lose a row                                                                |
| `removeLabel` | —        | The name of the remove button                                                                  |
| `arrayIndex`  | —        | The index of the row, for `#2` in its label                                                    |

Guide: [A Form in Your Own Layout](/forms/own-ui).

### `<AsIterator>` {#asiterator}

Several fields, one `<AsField>` for each, without markup around them.

| Prop                                   | Default      | Meaning                                                                                                                       |
| -------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `def`                                  | required     | The definition of the form, or `field.objectDef` of an object                                                                 |
| `fields`                               | `def.fields` | Only these fields, such as `def.mainFields`                                                                                   |
| `pathPrefix`                           | —            | A path to add, when the paths of the fields do not have it                                                                    |
| `levels`                               | —            | How many levels of nesting your markup stands for, as for [`provideAsNestedLevel()`](#provideasnestedlevel-levels). Read once |
| `onRemove`, `canRemove`, `removeLabel` | —            | Passed to every field, for a row of a list whose fields stand without a section                                               |

There is no component that only sets the position. `<AsField>` does it for its component, `pathPrefix` and `levels` do the rest. Guide: [Components That Hold Fields](/forms/container-components).

### `<AsCollapsible>` {#ascollapsible}

A section that opens and closes, for an object, a list or a tuple. For an optional one that is not set, it shows the "Add …" button. The type of its props is `TAsCollapsibleProps`.

| Prop              | Default  | Meaning                                                                                    |
| ----------------- | -------- | ------------------------------------------------------------------------------------------ |
| `path`            | required | `path` of the field. The form remembers by it which sections are open                      |
| `level`           | required | `level` of the field. Odd levels look like sections, even ones like cards. `0` starts open |
| `title`           | —        | The heading                                                                                |
| `description`     | —        | Below the heading                                                                          |
| `defaultOpen`     | `false`  | Starts open. `defaultOpenSections` of the form opens it too                                |
| `optional`        | `false`  | The field is optional                                                                      |
| `optionalEnabled` | `false`  | The optional field is set. While it is not, the slot `empty` or the "Add …" button shows   |
| `onAdd`           | —        | A function that sets the value. Without it there is no "Add …" button                      |
| `locked`          | `false`  | Disables the "Add …" button                                                                |
| `error`           | —        | Shown above the body, or below the empty state                                             |
| `errorId`         | —        | The id of the element with the error, while the empty state shows                          |
| `hidden`          | `false`  | Hides the section                                                                          |
| `arrayIndex`      | —        | The index of a row, for `#2` in the heading                                                |
| `isDirty`         | `false`  | Marks the section as changed                                                               |

| Slot           | Meaning                                    |
| -------------- | ------------------------------------------ |
| `title-extras` | Next to the heading                        |
| `badges`       | In the header, before the number of errors |
| `actions`      | Buttons at the end of the header           |
| `body`         | The body                                   |
| `empty`        | In place of the "Add …" button             |

`TAsCollapsibleSlots` is the type of the slots. While the section is closed, the header shows how many errors are inside.

A `ref` to it has `runAndFocus(action)` and `runAndFocusNew(action, ticks?)`: they run a function that brings in fields, then focus the first input, or the first one that was not there before. Guide: [Collapsible Sections](/forms/collapsible-sections).

## Parts you can replace

### `createDefaultTypes()` {#createdefaulttypes}

```typescript
function createDefaultTypes(): TAsTypeComponents;
```

A new map with our component for each field type. Make it once for the app, and add your own: `{ ...createDefaultTypes(), date: CalendarInput }`. Guide: [What You Can Replace](/forms/customization).

### The field components {#fields}

| Component                                           | Field types                         |
| --------------------------------------------------- | ----------------------------------- |
| `<AsInput>`                                         | `text`, `textarea`, `password`      |
| `<AsNumber>`                                        | `number`                            |
| `<AsDecimal>`                                       | `decimal`                           |
| `<AsSelect>`                                        | `select`                            |
| `<AsRadio>`                                         | `radio`                             |
| `<AsMultiSelect>`                                   | `multiselect`, `tags`               |
| `<AsCheckbox>`                                      | `checkbox`                          |
| `<AsDate>`, `<AsDatetime>`, `<AsTime>`              | `date`, `datetime`, `time`          |
| `<AsRef>`                                           | `ref`                               |
| `<AsObject>`, `<AsArray>`, `<AsTuple>`, `<AsUnion>` | `object`, `array`, `tuple`, `union` |
| `<AsParagraph>`                                     | `paragraph`                         |
| `<AsAction>`                                        | `action`                            |

They take the [props of a field component](#tascomponentprops-v). Which type of a `.as` file gets which of them is in [Field Types](/forms/field-types). These have slots or props of their own (`<AsMultiSelect>` has none):

### `<AsRef>` {#asref-slots}

The picker of a [reference](/forms/references).

| Slot       | Meaning                                               |
| ---------- | ----------------------------------------------------- |
| `trailing` | After the input, such as a button that opens a dialog |
| `list-end` | Below the rows of the list, such as "See all"         |

Both slots get what another picker of the same field needs:

```typescript
interface TAsRefSlotProps {
  /** What is typed. Empty once the list has closed. */
  searchText: string;
  /** Picks a row: writes its value, fills other fields, validates. */
  selectItem: (row: Record<string, unknown>) => void;
  /** What the list is narrowed to. */
  scope: ValueHelpScope;
  /** The one of the form, if it has one. */
  clientFactory?: ClientFactory;
  /** Closes the list. */
  close: () => void;
  /** Focuses the input and leaves the list closed: for when your dialog closes. */
  focus: () => void;
}
```

Guide: [Your own button next to the list](/forms/reference-lists#a-picker-of-your-own-next-to-the-list).

### `<AsAction>` {#asaction}

The button of a [`ui.action`](/forms/actions).

| Prop    | Default  | Meaning                                                              |
| ------- | -------- | -------------------------------------------------------------------- |
| `text`  | —        | A text before the button: `@ui.form.attr 'text', 'Questions?'`       |
| `align` | `"left"` | `"left"`, `"center"` or `"right"`: `@ui.form.attr 'align', 'center'` |

It emits `action` with the name of the action. `@ui.form.disabled` and `@ui.form.fn.disabled` disable the button.

### `<AsFieldShell>` {#asfieldshell}

What our inputs stand in: the label, the description, the buttons to unset or remove, the button of an [action at the input](/forms/actions#at-an-input), the error or the hint, and "Not set". Pass it the props of your component, `displayText` may be left out: `<AsFieldShell v-bind="$props" @action="emit('action', $event)">`.

| Prop                   | Default | Meaning                                                                               |
| ---------------------- | ------- | ------------------------------------------------------------------------------------- |
| `fieldClass`           | —       | A class for the root element, next to `class`                                         |
| `chromeless`           | `false` | Leaves out label, description, the unset button and "Not set": your input has its own |
| `hideEmptyPlaceholder` | `false` | Shows the input of a field that is not set, in place of "Not set"                     |
| `hideOptionalClear`    | `false` | Leaves out the unset button                                                           |

There is no prop to leave out the switch between the shapes of a union: a component that calls [`useAsUnionVariant()`](#useasunionvariant) takes it over.

| Event    | Arguments | When                                 |
| -------- | --------- | ------------------------------------ |
| `action` | `(name)`  | The button of the action was pressed |

| Slot          | Gets                                                          | Meaning                                                                                                            |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `default`     | `inputId`, `errorId`, `descId`                                | The input                                                                                                          |
| `header`      | `inputId`, `descId`, `optionalEnabled`, `isDirty`, `statusId` | In place of the label                                                                                              |
| `after-input` | `descId`                                                      | Below the input                                                                                                    |
| `status`      | `isDirty`, `error`, `hint`, `statusId`, `inputId`             | In place of the error, the hint and the "modified" for a screen reader. Give an element of yours the id `statusId` |

Guide: [In the field shell](/forms/custom-components#in-the-field-shell).

### `TAsTypeComponents` {#tastypecomponents}

```typescript
/** For `types`: by field type, your own of `@ui.form.type` too. */
type TAsTypeComponents = {
  text?: Component;
  textarea?: Component;
  password?: Component;
  select?: Component;
  multiselect?: Component;
  tags?: Component;
  radio?: Component;
  checkbox?: Component;
  paragraph?: Component;
  action?: Component;
  object?: Component;
  array?: Component;
  union?: Component;
  tuple?: Component;
  ref?: Component;
  decimal?: Component;
  number?: Component;
  date?: Component;
  datetime?: Component;
  time?: Component;
} & Record<string, Component>;
```

A map may leave out what its forms do not use. A field without a component shows a notice. `components`, by the name in `@ui.form.component`, is a plain `Record<string, Component>`.

## The form

### `createAsFormDef()` {#createasformdef}

```typescript
function createAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  context?: Record<string, unknown>,
  opts?: CreateFormDefOptions,
): {
  def: FormDef<TAtscriptDataType<T>>;
  formData: { value: UnwrapRef<TAtscriptDataType<T>> };
};
```

The definition of a form and its data, with the defaults of a new form. Hand both to `<AsForm>`. `context` is what `@ui.form.fn.value` gets while the defaults are made. `opts` are those of [`createFormDef()`](/api/ui-forms#createformdef), such as `{ mode: "edit" }` for a stored record.

`formData` is reactive, and the form edits it in place: write `formData.value = row` to [fill it later](/forms/change-tracking#filling-the-container-after-mount). Call it once in the setup, not in a `computed`.

The type of the data is that of the **filled** form. A required number, date or reference without a default is missing until the user fills it.

### `useAsForm()` {#useasform-options}

```typescript
function useAsForm<TFormData = unknown, TFormContext = unknown>(
  options: UseAsFormOptions<TFormData, TFormContext>,
): UseAsFormReturn<TFormData, TFormContext>;
```

`<AsForm>` without its markup: for a component of yours with its own `<form>`. Call it in the setup. Fields and composables below that component belong to the form.

#### `UseAsFormOptions`

The options are the [props of `<AsForm>`](#asform) as **functions**: `def: () => props.def`. A plain value would not be followed.

| Option                                                                                                                                                                            | Default  | Meaning                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| `def`                                                                                                                                                                             | required | As the prop                                                                                                    |
| `formData`, `types`, `components`, `formContext`, `firstValidation`, `errors`, `loading`, `trackChanges`, `optionalMode`, `defaultOpenSections`, `clientFactory`, `hideRootTitle` | —        | As the props. `types` may be left out by a form without `<AsField>`                                            |
| `emits`                                                                                                                                                                           | —        | The events as functions: `submit`, `error`, `action`, `unsupportedAction`, `change`. No functions around these |

Guide: [A Form in Your Own Layout](/forms/own-ui).

### `UseAsFormReturn` {#useasformreturn}

```typescript
interface UseAsFormReturn<TFormData = unknown, TFormContext = unknown> {
  /** Validates and submits: for `@submit.prevent` of your `<form>`. */
  onSubmit: () => TAsFormSubmitResult<TFormData>;
  /** The container `{ value }`. */
  data: ComputedRef<TFormData>;
  title: ComputedRef<string | undefined>;
  description: ComputedRef<string | undefined>;
  submitText: ComputedRef<string>;
  /** `@ui.form.fn.submit.disabled`, or `loading`. */
  submitDisabled: ComputedRef<boolean>;
  formContext: ComputedRef<TFormContext | undefined>;

  /** Your `errors`, without those the user has dealt with. */
  errors: ComputedRef<Record<string, string | undefined> | undefined>;
  /** The error of the form itself: a rule of its interface, else `__form`. */
  formError: ComputedRef<string | undefined>;
  /** Errors that no field on the page shows. */
  hiddenErrors: ComputedRef<TAsHiddenError[]>;
  /** What the last submit has found. */
  internalErrors: Ref<Record<string, string>>;
  /** Sets errors by path; those set before go. */
  setErrors: (errors: Record<string, string>) => void;
  clearErrors: () => void;
  /** Hides one error of `errors`. */
  dismissError: (path: string) => void;
  /** Hides the banner, until the next submit, a reset or new `errors`. */
  dismissFormError: () => void;

  /** Back to the values of a new form. */
  reset: () => Promise<void>;
  /** Back to the loaded data. Needs `trackChanges`. */
  revert: () => Promise<void>;
  /** Change tracking; `undefined` without `trackChanges`. */
  patch: AsFormPatchHandle | undefined;
  /** Runs an action, as its button does. */
  invokeAction: (name: string) => void;
  /** For components of yours that change the data past `<AsField>`: emits `change`. */
  handleChange: (type: TAsChangeType, path: string, value: unknown) => void;
  /** The `:key` of your `<AsField>`s: they start over after a reset, and for another form. */
  remountKey: Ref<number>;
  /** All that the slots of `<AsForm>` get. */
  slotProps: ComputedRef<{ … }>;
}

type TAsFormSubmitResult<TFormData> =
  | { ok: true; data: TAsFormValue<TFormData> }
  | { ok: false; errors: TAsFormError[] };

type TAsHiddenError = { path: string; label: string; message: string };
```

While the form is `loading`, a submit does nothing and returns `{ ok: false, errors: [] }`.

After a reset the element with the focus may be gone. `<AsForm>` then focuses its first field, your own form has to do it.

#### What the slots get {#slotprops}

| Name                                                                   | Meaning                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `title`, `description`, `submitText`, `formContext`                    | As above, as plain values                                                 |
| `data`                                                                 | The container `{ value }`                                                 |
| `errors`, `formError`, `hiddenErrors`                                  | The errors                                                                |
| `disabled`, `loading`                                                  | Whether the submit button is disabled, and the form locked                |
| `submit()`, `action(name)`, `reset()`, `revert()`                      | What to do with the form                                                  |
| `setErrors()`, `clearErrors()`, `dismissError()`, `dismissFormError()` | As above                                                                  |
| `isDirty`, `changes`, `getPatch()`, `getChanges()`, `isDirtyPath()`    | Change tracking. Without `trackChanges` they say that nothing has changed |
| `displayText(field, value)`                                            | A value as the user reads it                                              |

### `AsFormExposed` {#asformexposed}

```typescript
interface AsFormExposed<TFormData = any> {
  submit: () => TAsFormSubmitResult<TFormData>;
  action: (name: string) => void;
  reset: () => Promise<void>;
  revert: () => Promise<void>;
  setErrors: (errors: Record<string, string>) => void;
  clearErrors: () => void;
  /** These need `track-changes`. */
  readonly isDirty: boolean;
  readonly changes: readonly FormFieldChange[];
  getPatch: AsFormPatchHandle["getPatch"];
  getChanges: AsFormPatchHandle["getChanges"];
  isDirtyPath: AsFormPatchHandle["isDirtyPath"];
  rebase: AsFormPatchHandle["rebase"];
  rebaseOnto: AsFormPatchHandle["rebaseOnto"];
}
```

What a `ref` to `<AsForm>` has. Name this type, as `InstanceType<typeof AsForm>` does not compile:

```ts fragment
const form = ref<AsFormExposed<typeof formData>>();
```

Without `track-changes`, `isDirty` is `false`, `getPatch()` returns `{}`, and `revert()`, `rebase()` and `rebaseOnto()` do nothing. Guide: [Submit, Reset and Load from Code](/forms/form-control).

### `useAsFormPatch()` {#useasformpatch}

```typescript
function useAsFormPatch(): AsFormPatchHandle;

interface AsFormPatchHandle {
  isDirty: ComputedRef<boolean>;
  changes: ComputedRef<FormFieldChange[]>;
  /** The changes as a patch of the record. */
  getPatch: <TPatch extends Record<string, any> = Record<string, unknown>>(
    opts?: FormDiffOptions,
  ) => TPatch;
  getChanges: () => FormFieldChange[];
  isDirtyPath: (path: string) => boolean;
  /** After a save: `snapshot` is `deepClone(formData)` from when it began. */
  rebase: { (): void; (snapshot: { value?: unknown }): void };
  /** Takes a newer row as `{ value: row }`, and keeps the edits of the user. */
  rebaseOnto: (upstream: Record<string, unknown>, opts?: FormRebaseOptions) => RebaseOntoResult;
}

interface RebaseOntoResult {
  /** Changed on both sides, to different values. */
  conflicts: string[];
  /** The edits that are left on top of the new row. */
  reapplied: FormFieldChange[];
}
```

Change tracking of the form around the component. It throws outside of a form, and in a form without `track-changes`.

- **`rebase()`** without an argument, or as an event handler, takes the current data as saved. So does an argument that is no container `{ value }`. Development reports that.
- **`rebaseOnto()`** takes the container too: a bare row changes nothing, and development reports it. For a field changed on both sides, `{ conflict: "ours" }` (the default) keeps the value of the user, `"theirs"` takes that of the row.
- **`formData.value = row`** makes the row the loaded data as long as the user has changed nothing. In a changed form the comparison stays with the old data: use `rebase()` or `rebaseOnto()` there.

Guides: [Change Tracking](/forms/change-tracking), [Save and Conflicts](/forms/saving-edits).

## A field

### `TAsComponentProps` {#tascomponentprops-v}

```typescript
interface TAsComponentProps<V = unknown> {
  // The value
  /** Read and write `model.value`: `v-model="model.value"`. */
  model: { value: V };
  /** Call it when the focus leaves the whole control. */
  onBlur: () => void;
  /** What to write when the user empties the input. */
  emptiedValue?: unknown;
  /** The value as text, for a field that is only read. */
  displayText: () => string;
  /** Only for a paragraph or an action: what it shows. */
  value?: unknown;

  // Texts
  label?: string;
  description?: string;
  hint?: string;
  placeholder?: string;
  /** The title of an object, a list or a tuple. */
  title?: string;
  /** `@ui.form.label.singular`, for "Add address". */
  singularLabel?: string;

  // State
  error?: string;
  disabled?: boolean;
  readonly?: boolean;
  hidden?: boolean;
  /** An empty input would not be valid. */
  required?: boolean;
  /** Changed since it was loaded. `false` without `track-changes`, and in the rows of a list. */
  isDirty?: boolean;

  // Optional fields
  optional?: boolean;
  optionalMode?: TOptionalMode;
  onToggleOptional?: (enabled: boolean) => void;
  /** Switched on, and still without a value: show the empty input, not "Not set". */
  switchedOn?: boolean;

  // The field
  field?: FormFieldDef;
  type: string;
  /** The last part of `path`: in a list it is the same in every row. */
  name?: string;
  /** `"shipTo.city"`, `"lines.0.qty"`; `""` for the form itself. */
  path: string;
  /** How deep an object or a list is nested. The form itself is 0. */
  level?: number;
  options?: TFormEntryOptions[];
  /** The dictionary of a reference. */
  valueHelp?: ValueHelpInfo;
  maxLength?: number;
  autocomplete?: string;

  // An action
  /** `@ui.form.action`: its `id` and `label`. Run it with the event `action`. */
  formAction?: TFormAction;

  // A row of a list
  arrayIndex?: number;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;

  // Before and after the input
  prefix?: string;
  suffix?: string;
  /** CSS classes of icons. */
  prefixIcon?: string;
  suffixIcon?: string;
  /** There may be a prefix or a suffix, even if it is empty now: keep its place. */
  hasAdornment?: boolean;
  /** Codes, such as `EUR` and `kg`. */
  currencyCode?: string;
  unitCode?: string;
  /** Decimals to show, and decimals the database stores. */
  scale?: number;
  precisionScale?: number;

  // For the elements
  /** For the root element. */
  class?: Record<string, boolean> | string;
  style?: Record<string, string> | string;
  inputId: string;
  errorId: string;
  descId: string;
  statusId?: string;
  /** For `aria-describedby` of the input. */
  ariaDescribedBy?: string;
}

/** For `defineEmits<TAsComponentEmits>()`. */
interface TAsComponentEmits<_V = unknown> {
  (e: "action", name: string): void;
}
```

What `<AsField>` gives a component. Declare all of it, `defineProps<TAsComponentProps<string>>()`: a prop that you do not declare lands as an attribute in the HTML. An attribute from `@ui.form.attr`, such as `inputmode` for the on-screen keyboard, arrives as one more prop. `TAsBaseComponentProps` is the part with `disabled` and `hidden`.

Guide: [What the control has to do](/forms/custom-components#the-props).

### `useAsField()` {#useasfield-opts}

```typescript
function useAsField<TValue = any, TFormData = any, TContext = any>(
  opts: UseAsFieldOptions<TValue, TFormData, TContext>,
): UseAsFieldReturn<TValue>;

interface UseAsFieldReturn<TValue = any> {
  /** The value: `v-model="model"`. */
  model: WritableComputedRef<TValue>;
  /** The error of the form at this path, else that of the first rule that fails. */
  error: ComputedRef<string | undefined>;
  onBlur: () => void;
  isDirty: ComputedRef<boolean>;
}
```

Adds rules of your own to the form: for a control that the type does not know, or a second rule beside a field. For a field of the type take `<AsField>`, which gives a component all its props.

#### `UseAsFieldOptions`

| Option                 | Default  | Meaning                                                                                                                                                              |
| ---------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`                 | required | `() => string`: where its errors belong in the data                                                                                                                  |
| `getValue`, `setValue` | required | Read and write the value                                                                                                                                             |
| `rules`                | —        | Functions `(value, data, context) => true \| string` (`TFormRule`). They run as the fields do, and refuse a submit. They do not run while the field around is hidden |
| `resetValue`           | —        | What a reset writes. Only for a value that is not in the data of the form                                                                                            |

Guide: [Your own rules](/forms/custom-components#useasfield).

### `fieldOf()` {#fieldof}

A field by its name, with the type of its value: `fieldOf(def, "total")`. Import it from [`@atscript/ui`](/api/ui-forms#fieldof).

## Fields that hold others {#composables-field-structure}

Call these in the component of the field. In a field that is disabled or read-only their functions do nothing.

### `useAsArray()` {#useasarray}

```typescript
function useAsArray(field: FormArrayFieldDef, locked?: ComputedRef<boolean>): UseAsArrayReturn;

interface UseAsArrayReturn {
  arrayValue: ComputedRef<unknown[]>;
  /** One `:key` for each row. It stays with the row. */
  itemKeys: string[];
  /** The field of a row, for `<AsField>`. `name`: the label of a row without one of its own. */
  getItemField: (index: number, name?: string) => FormFieldDef;
  isUnion: boolean;
  /** The kinds of rows to add, when the items are a union. Else empty. */
  unionVariants: FormUnionVariant[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  /** `false` at `@expect.maxLength` and `@expect.minLength`, and while locked. */
  canAdd: ComputedRef<boolean>;
  canRemove: ComputedRef<boolean>;
  /** `@ui.array.add.label`, `@ui.array.remove.label`. */
  addLabel: ComputedRef<string | undefined>;
  removeLabel: ComputedRef<string | undefined>;
  /** Adds a row at the end, of a kind when the items are a union. */
  addItem: (variantIndex?: number) => void;
  removeItem: (index: number) => void;
  /** Removes all rows. An optional list is not set afterwards. */
  clear: () => void;
}
```

`isArrayField(field)` of [`@atscript/ui`](/api/ui#type-guards) gives the type for `field`. `locked` says whether rows can be added and removed, in place of what the form and the field say. Guide: [Your Own Array, Union or Tuple](/forms/own-structures).

### `useAsTuple()` {#useastuple}

```typescript
function useAsTuple(field: FormTupleFieldDef): UseAsTupleReturn;

interface UseAsTupleReturn {
  /** One field for each position. */
  itemFields: FormFieldDef[];
  /** Whether a position has a label of its own. Without one, pass its index as `arrayIndex`. */
  positionLabeled: boolean[];
  isOptional: boolean;
  isEmpty: ComputedRef<boolean>;
  /** Unsets an optional tuple. */
  clear: () => void;
  /** Gives empty positions their defaults. A required tuple does it by itself. */
  fillMissing: () => void;
}
```

### `useAsUnion()` {#useasunion}

```typescript
function useAsUnion(props: TAsComponentProps): UseAsUnionReturn;

interface UseAsUnionReturn {
  unionField: ComputedRef<FormUnionFieldDef | undefined>;
  hasMultipleVariants: ComputedRef<boolean>;
  /** The index of the shape that shows. */
  localUnionIndex: Ref<number>;
  /** The field of that shape, for `<AsField>`. */
  innerField: ComputedRef<FormFieldDef | undefined>;
  /** Switches the shape. Switched back, a shape has its data again. */
  changeVariant: (newIndex: number) => void;
  /** The union is set. */
  optionalEnabled: ComputedRef<boolean>;
}
```

### `useAsUnionVariant()`, `variantLabel()` {#useasunionvariant}

```typescript
function useAsUnionVariant(): TAsUnionContext | undefined;

interface TAsUnionContext {
  variants: FormUnionVariant[];
  currentIndex: Ref<number>;
  changeVariant: (index: number) => void;
}

function variantLabel(variant: FormUnionVariant, t: UiT, text?: UserTextT): string;
```

`useAsUnionVariant()` is for the component of a shape: the switch of the union around it, `undefined` in any other field. The component that calls it has to show the switch: `<AsFieldShell>` inside it does not show it any more. `variantLabel()` is the name of a shape in the language of the app: `variantLabel(variant, t, modelTexts())`, with [`useAsLocale()`](#useaslocale-provideaslocale-getter) and [`useAsModelTexts()`](#useasmodeltexts).

## The place in the form {#composables-custom-container-renderers}

```typescript
/** Where the component is in the data: `"shipTo"`, `"lines.2"`; `""` at the root. */
function useAsPath(): UseAsPathReturn;

interface UseAsPathReturn {
  path: ComputedRef<string>;
}

/** How deep: 0 for the form itself, 1 in a section; -1 outside. */
function useAsLevel(): ComputedRef<number>;

/** The ones of these fields that are not hidden. */
function useAsVisibleFields(
  fields: MaybeRefOrGetter<FormFieldDef[] | undefined>,
): ComputedRef<FormFieldDef[]>;

/** The number of errors at each path and below it. `undefined` outside of a form. */
function useAsDescendantErrorCounts(): ComputedRef<Map<string, number>> | undefined;

/** Hides an error of `errors`, as an edit of the field does. */
function useAsErrorDismiss(): AsErrorDismiss;
type AsErrorDismiss = (path: string) => void;

/** `types` of the form. */
function useAsTypeMap(): UseAsTypeMapReturn;

interface UseAsTypeMapReturn {
  types: ComputedRef<Record<string, Component>>;
}
```

### `useAsData()` {#useasdata}

```typescript
function useAsData(): UseAsDataReturn;

interface UseAsDataReturn {
  /** The whole data, without the container. */
  rootData: ComputedRef<unknown>;
  /** The value at a path from the root. */
  getValueAt: (path: string) => ComputedRef<unknown>;
  setValueAt: (path: string, value: unknown) => void;
  /** The same for a field next to the component. */
  siblingValue: <T = unknown>(name: string) => ComputedRef<T | undefined>;
  setSibling: (name: string, value: unknown) => void;
  /** A value as the user reads it. */
  displayText: (
    field: Pick<FormFieldDef, "path" | "prop" | "valueHelpInfo">,
    value: unknown,
    options?: readonly TFormEntryOptions[],
  ) => string;
  optionalMode: ComputedRef<TOptionalMode | undefined>;
  /** Whether the form edits a stored record. */
  edit: ComputedRef<boolean>;
}
```

The data of the form around the component. A value that you set counts as an edit of the user: the field is validated, the form emits `change`, and it is in the patch. Objects that are missing on the way are created. Outside of a form a value is `undefined`, a text is empty, and setting does nothing.

### `provideAsNestedLevel()` {#provideasnestedlevel-levels}

```typescript
function provideAsNestedLevel(levels?: number): void;
```

For a component whose markup takes the place of a section, such as a tab: the sections inside then look as they do in one. `levels` is how many it stands for. Default `1`. Call it in the setup. `levels` of [`<AsIterator>`](#asiterator) does the same.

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
}
```

About a field inside your component that you do not draw, such as the name of a tab. The functions read the form as it is now. Call them in a `computed` or in the template to follow it:

```ts fragment
const { resolveProp } = useAsFieldScope();
const label = computed(() => resolveProp<string>(props.field, UI_FORM_FN_LABEL, META_LABEL));
```

`resolveProp` computes only with the [resolver for functions](/forms/dynamic-fields#install-the-resolver). Its options are those of [`resolveFieldProp()`](/api/ui#resolvefieldprop), and `withEntry`, which adds the state of the field itself as `entry`.

### `useAsOptionalField()` {#useasoptionalfield-field}

```typescript
function useAsOptionalField(field: FormFieldDef): UseAsOptionalFieldReturn;

interface UseAsOptionalFieldReturn {
  /** The type has it as optional. */
  optional: boolean;
  /** It holds a value, or was switched on and is still empty. */
  enabled: ComputedRef<boolean>;
  /** Sets it to its default, else an empty value; or unsets it. */
  toggle: (enabled: boolean) => void;
}
```

Switches an optional field on and off that your component does not draw. A number, a date or a reference has no empty value: `enabled` is `true`, and nothing is in the data until the user has filled it. Guide: [Components That Hold Fields](/forms/container-components).

## Sections

### `useAsNestedSectionsStore()`, `provideAsNestedSectionsStore()` {#useasnestedsections}

```typescript
function useAsNestedSectionsStore(): AsNestedSectionsStore | undefined;

function provideAsNestedSectionsStore(options?: {
  /** Sections start open. A function is asked for each. Default `false`. */
  defaultOpen?: MaybeRefOrGetter<boolean | undefined>;
}): AsNestedSectionsStore;

interface AsNestedSectionsStore {
  /** The paths of the open sections. */
  open: Ref<Set<string>>;
  isOpen: (id: string) => boolean;
  allOpen: () => boolean;
  setOpen: (id: string, open: boolean) => void;
  toggle: (id: string) => void;
  /** Opens all sections on the page. */
  expandAll: () => void;
  collapseAll: () => void;
  /** Tell it that a section of your own is on the page, and that it is gone. */
  register: (id: string) => void;
  unregister: (id: string) => void;
}
```

Which sections are open: in the form around the component, or in a store that your page provides above one form or several. The id of a section is the path of its field. Without a store around, `useAsNestedSectionsStore()` returns `undefined`. Guide: [Expand all from the page](/forms/sections#expand-all-from-the-page).

For a section with markup of your own, take the number of errors from `useAsDescendantErrorCounts()`. Guide: [Collapsible Sections](/forms/collapsible-sections).

## Inputs

These composables read and write the value in the language of the user. Pass the props of a field component as functions, and write what `onCommit` gives you to `props.model.value`.

A text needs none: `v-model="model.value"`. In the browser, Vue writes nothing typed into the HTML of the page, so a password does not stand there.

### `useAsNumber()` {#useasnumber-options}

```typescript
function useAsNumber(opts: UseAsNumberOptions): UseAsNumberReturn;

interface UseAsNumberOptions {
  modelValue: () => string | number | null | undefined;
  /** Default: that of the app. */
  locale?: () => string | undefined;
  /** A number, `null` for an empty input. */
  onCommit: (value: number | null) => void;
}

interface UseAsNumberReturn {
  /** For the input, with the decimal separator of the language. */
  displayValue: ComputedRef<string>;
  /** The same with a point. */
  rawValue: ComputedRef<string>;
  /** Takes the text of the input. */
  setFromInput: (raw: string) => void;
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
}
```

A number in one input. A field that stores a decimal keeps a text: take `useAsDecimalInput()` for it.

### `useAsDecimalInput()` {#useasdecimalinput-options}

```typescript
function useAsDecimalInput(opts: UseAsDecimalInputOptions): UseAsDecimalInputReturn;

/** All of `useAsDecimal()` too. */
interface UseAsDecimalInputReturn extends UseAsDecimalReturn {
  /** `<input type="text" v-bind="inputProps" />` */
  inputProps: ComputedRef<AsDecimalInputProps>;
}

interface AsDecimalInputProps {
  value: string;
  onInput: (event: Event) => void;
  onKeydown: (event: KeyboardEvent) => void;
  onFocus: (event: FocusEvent) => void;
  onBlur: () => void;
}
```

A decimal in one input, without losing a digit: a value that is a text stays a text, and an empty one becomes a text. The text stays as typed (`10.` on the way to `10.7`) until the focus leaves, then it is `1,234.50`. The arrow keys step it by 1.

#### `UseAsDecimalInputOptions`

It has the options of [`UseAsDecimalOptions`](#useasdecimal), and:

| Option             | Default | Meaning                                                       |
| ------------------ | ------- | ------------------------------------------------------------- |
| `prefix`, `suffix` | —       | Functions: a pasted text may have them                        |
| `readonly`         | —       | A function: while it returns `true`, no key changes the value |
| `onBlur`           | —       | The focus has left                                            |

### `useAsDecimal()` {#useasdecimal}

```typescript
function useAsDecimal(opts: UseAsDecimalOptions): UseAsDecimalReturn;

interface UseAsDecimalReturn {
  /** Decimals to show and to take: more than declared, when the value has more. */
  scale: ComputedRef<number>;
  storageScale: ComputedRef<number>;
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
  /** `1,234.50` */
  displayValue: ComputedRef<string>;
  /** `1234.50` */
  rawValue: ComputedRef<string>;
  /** For two inputs. */
  parts: ComputedRef<{ sign: "" | "-"; integer: string; decimal: string }>;
  /** Takes a whole text, or the two parts. */
  setFromInput: (raw: string) => void;
  setFromParts: (sign: "" | "-", integer: string, decimal: string) => void;
}
```

The value of a decimal, for an input of your own.

#### `UseAsDecimalOptions`

| Option         | Default                | Meaning                                                                                                                    |
| -------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `modelValue`   | required               | `() => props.model.value`                                                                                                  |
| `onCommit`     | required               | Gets the new value, a text if it was one, `null` for an empty input                                                        |
| `scale`        | `storageScale`, else 2 | `() => props.scale`. When it becomes smaller, for a currency with fewer decimals, the value is rounded and committed again |
| `storageScale` | —                      | `() => props.precisionScale`: decimals that the database stores                                                            |
| `locale`       | that of the app        | A function                                                                                                                 |

### `useAsDualInput()` {#useasdualinput}

```typescript
function useAsDualInput(opts: UseAsDualInputOptions): UseAsDualInputReturn;

interface UseAsDualInputReturn {
  /** The refs of the input before the separator, and of the one after it. */
  integerInput: Ref<HTMLInputElement | null>;
  decimalInput: Ref<HTMLInputElement | null>;
  /** What they show. */
  integerDisplay: ComputedRef<string>;
  decimalDisplay: ComputedRef<string>;
  /** One of them has the focus. */
  focusActive: Ref<boolean>;
  /** Their events. `onBlurAll` is for both. */
  onIntegerFocus: (e?: FocusEvent) => void;
  onIntegerInput: (e: Event) => void;
  onIntegerKeydown: (e: KeyboardEvent) => void;
  onIntegerPaste: (e: ClipboardEvent) => void;
  onDecimalFocus: (e?: FocusEvent) => void;
  onDecimalInput: (e: Event) => void;
  onDecimalKeydown: (e: KeyboardEvent) => void;
  onDecimalPaste: (e: ClipboardEvent) => void;
  onBlurAll: (e: FocusEvent) => void;
}
```

A decimal in two inputs that behave like one, as in `<AsDecimal>`: arrow keys and a typed separator go from one to the other, and a pasted number is split. It works on top of `useAsDecimal()`.

#### `UseAsDualInputOptions`

| Option                                           | Default  | Meaning                                                       |
| ------------------------------------------------ | -------- | ------------------------------------------------------------- |
| `scale`, `decimalSeparator`, `parts`, `rawValue` | required | Functions that return what `useAsDecimal()` has               |
| `setFromParts`, `setFromInput`                   | required | Those of `useAsDecimal()`                                     |
| `thousandsSeparator`                             | —        | A function. It is needed to read a pasted `1,234`             |
| `prefix`, `suffix`                               | —        | Functions: a pasted text may have them                        |
| `readonly`                                       | —        | A function: while it returns `true`, no key changes the value |
| `onBlur`                                         | —        | The focus has left both inputs                                |

### `useAsDate()` {#useasdate-options}

```typescript
function useAsDate(opts: UseAsDateOptions): UseAsDateReturn;

interface UseAsDateOptions {
  modelValue: () => string | number | null | undefined;
  kind: "date" | "datetime" | "time";
  /** `field.prop`: whether it stores a text or a timestamp. Without it the value decides. */
  prop?: TAtscriptAnnotatedType;
  /** `null` for an empty input. */
  onCommit: (value: number | string | null) => void;
}

interface UseAsDateReturn {
  /** The `type` and the `value` of the input. */
  inputType: "date" | "datetime-local" | "time";
  displayValue: ComputedRef<string>;
  /** Takes the text of the input. */
  setFromInput: (raw: string) => void;
}
```

Writes a date as the field stores it: milliseconds for a number, `YYYY-MM-DD` for `string.date`, an ISO time for `string.isoDate`. A time of day is the text `HH:mm`. Dates are in the time zone of the user.

### `useAsTriStateCheckbox()` {#useastristatecheckbox}

```typescript
function useAsTriStateCheckbox(options: UseAsTriStateCheckboxOptions): UseAsTriStateCheckboxReturn;

interface UseAsTriStateCheckboxOptions {
  modelValue: () => boolean | undefined;
  onCommit: (value: boolean) => void;
}

interface UseAsTriStateCheckboxReturn {
  checked: ComputedRef<boolean>;
  indeterminate: ComputedRef<boolean>;
  /** The `ref` of the input. It is needed for the third state. */
  inputRef: Ref<HTMLInputElement | null>;
  onChange: (e: Event) => void;
}
```

A checkbox for a value that may be missing: it is then neither checked nor unchecked. A click writes `true` or `false`, never `undefined`.

## Pickers

There is no composable for the keyboard of a list or for tags. Use a combobox of [Reka UI](https://reka-ui.com/), as `<AsRef>` does, or `<AsRef>` with its [slots](#asref-slots).

### `useAsValueHelp()` {#useasvaluehelp}

```typescript
function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn;

interface UseAsValueHelpReturn {
  /** `"error"`: the user may not read the dictionary. Show a text input. */
  status: Ref<"loading" | "ready" | "error">;
  /** What the dictionary has: its keys, label and description. */
  resolved: ShallowRef<ResolvedValueHelp | null>;
  /** Write it to search, after a pause in typing. */
  searchText: Ref<string>;
  results: ShallowRef<Record<string, unknown>[]>;
  searching: Ref<boolean>;
  /** Asks for the first rows. Only needed outside of a component. */
  kickoff: () => Promise<void>;
  scope: ComputedRef<ValueHelpScope>;
  /** Writes the value of a row, and the fields that it fills. */
  selectItem: (item: Record<string, unknown>) => void;
  /** Writes a value without a row, and empties what the last pick has filled. */
  commitValue: (value: unknown) => void;
  /** Writes `value`, empties the search and what the last pick has filled. */
  clear: (value?: unknown) => void;
}
```

The dictionary of a reference, for a picker of your own. Always pick with `selectItem()`: writing the model fills no other fields. Guide: [Dropdowns and Picker Dialogs](/forms/reference-lists).

#### `UseAsValueHelpOptions`

| Option     | Default                     | Meaning                                                                                                                                      |
| ---------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `info`     | required                    | `valueHelp` of the props                                                                                                                     |
| `model`    | required                    | `model` of the props                                                                                                                         |
| `onBlur`   | required                    | That of the props: a pick validates the field with it                                                                                        |
| `open`     | —                           | A ref that says whether the list shows. When a field that narrows the list changes, an open one searches at once, a closed one when it opens |
| `limit`    | `20`                        | Rows in one search                                                                                                                           |
| `readonly` | —                           | A function: while it returns `true`, no rows are asked for                                                                                   |
| `hidden`   | whether the field is hidden | A function: while it returns `true`, nothing is asked for                                                                                    |

A column or a fill that the user may not read is left out, and development names it in the console.

### Helpers for controls {#helpers-for-controls}

```typescript
/** A menu below a button. A press outside or Escape closes the menu alone. */
function useAsDropdown(containerRef: Ref<HTMLElement | null>): {
  isOpen: Ref<boolean>;
  toggle: () => void;
  close: () => void;
  /** Runs `callback`, then closes. */
  select: (callback: () => void) => void;
};
```

`containerRef` is the element around the button and the menu.

## Focus {#focus}

Only inputs, selects and textareas are focused, no buttons and checkboxes, unless it says so. A picker that gets the focus this way does not open its list.

```typescript
/** For a dialog that has opened: the first field to edit, else the submit button. */
function focusFirstField(dialog: HTMLElement | null | undefined): void;

/** Call it as a dialog opens; the function it returns gives the focus back. */
function rememberFocus(opener?: Element | null): () => void;
```

- **`focusFirstField()`** waits for a picker that is loading. In a form that is only read it takes the first button. It moves the focus only when the dialog itself or nothing has it.
- **`rememberFocus()`** gives the focus to `opener`, else to what had it. Safari gives a clicked button no focus, so pass the button there. For an entry of a menu that is gone, the button of the menu gets it.

Guides: [A dialog of your own](/forms/own-ui#a-dialog-of-your-own), [Your Own Array, Union or Tuple](/forms/own-structures).

### `useAsBusyFocus()` {#useasbusyfocus-root-busy}

```typescript
function useAsBusyFocus(
  root: () => HTMLElement | null | undefined,
  busy: () => boolean | undefined,
): void;
```

Keeps the focus in an element while it is locked, for a form of your own that is `inert` while it saves. Call it in the setup.

### `useAsFocusFirstAfter()` and others {#useasfocusfirstafter}

```typescript
/** Runs an action, then focuses the first input in `scope`. */
function focusFirstAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** The same for the first input that was not there before. */
function focusNewFocusableAfter(
  action: () => void,
  scope: () => HTMLElement | null | undefined,
  ticks?: number,
): Promise<void>;

/** Both for the element of a template ref. */
function useAsFocusFirstAfter(onToggleOptional?: (enabled: boolean) => void): {
  rootRef: Ref<HTMLElement | null>;
  runAndFocus: (action: () => void, ticks?: number) => void;
  runAndFocusNew: (action: () => void, ticks?: number) => void;
  /** Switches the optional field on, and focuses its input. */
  enableOptional: () => void;
};

/** The same with an action that opens the section at `path` too. */
function useAsOptionalAddFlow(options: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn;

interface UseAsOptionalAddFlowOptions {
  path: () => string | undefined;
}

interface UseAsOptionalAddFlowReturn {
  /** For `runAndFocusNew()` of `<AsCollapsible>`. */
  composeAction: (action: () => void) => () => void;
  runAndFocusNew: (
    scope: () => HTMLElement | null | undefined,
    action: () => void,
    ticks?: number,
  ) => Promise<void>;
}
```

For a button that brings in fields, such as "Add address". `ticks` is after how many updates of the page the fields are there. Default `1`, and `2` for `runAndFocusNew()` of `useAsOptionalAddFlow()`, where a section has to open first.

When a row is removed, its button is gone with the focus. `removeRowKeepingFocus(remove, index, targets)` runs `remove`, then focuses the remove button of the next row, else the "Add" button. `targets` has `rows()`, `removeButton(row)` and `addButton()`, which return the elements.

### `selectOnFocus()` {#selectonfocus}

```typescript
function selectOnFocus(event: { readonly target: EventTarget | null }): void;
```

For an input that is replaced more often than edited, such as a number: `<input @focus="selectOnFocus" />` selects its text, and the first click leaves it selected.

## Language and texts

Everything here but `useAsModelTexts()` is also in `@atscript/vue-form/locale`, for a page without a form. Guide: [Language & Translations](/guide/i18n).

### `provideAsLocale()`, `useAsLocale()` {#useaslocale-provideaslocale-getter}

```typescript
function provideAsLocale(getter: () => string | undefined, translate?: UiTranslate): void;

function useAsLocale(): UseAsLocaleReturn;

interface UseAsLocaleReturn {
  /** `undefined` for that of the browser. */
  locale: ComputedRef<string | undefined>;
  /** A built-in text: `t("UI_CANCEL")`, `t("UI_FORM_ADD", { item: "address" })`. */
  t: UiT;
}
```

`provideAsLocale()` sets the language of the app, for texts and numbers. Call it once, in the setup of the root component: `provideAsLocale(() => language.value)`. `translate` is your translator, `(id, params, locale) => string | undefined`, and is asked first. `undefined` takes the built-in text.

`useAsLocale()` is for your own components. The codes are in [`AS_UI_MESSAGES`](/api/ui-values#as-ui-messages).

### `getAsServedTexts()`, `provideAsServedTexts()` {#getasservedtexts}

```typescript
function getAsServedTexts(ssrContext: object): AsServedTexts | undefined;
function provideAsServedTexts(app: App, served: AsServedTexts | undefined): void;
type AsServedTexts = Readonly<Record<string, Readonly<Record<string, string>>>>;
```

For a page that a server renders. On the server, call `getAsServedTexts()` with the context of the render when it is done, and send the result to the browser as JSON. There, call `provideAsServedTexts()` before `app.mount()`. Guide: [Server rendering](/guide/i18n-server#server-rendering).

### `useAsModelTexts()` {#useasmodeltexts}

```typescript
function useAsModelTexts(): () => UserTextT | undefined;
```

Returns a function. Call that where you show a text: it translates labels, hints and options of your types, as the last argument of [`fieldText()`](/api/ui-values#usertext) and `variantLabel()`. It returns `undefined` when the server has translated them. Guide: [Texts of Your Types](/guide/i18n-types#in-your-own-components).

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

The [texts of codes](/forms/reference-texts) outside of a form. Call `text()` in the template or in a `computed`, and the text appears when it has arrived. In a form take `displayText`.

## Helpers

### From `@atscript/ui` {#re-exports}

These are exports of [`@atscript/ui`](/api/ui). All others, such as `FormDef`, `FormFieldDef` and `isObjectField`, come from there.

| Export                                                                                                                                                 | Described in                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `setDefaultClientFactory`, `getDefaultClientFactory`, `resetDefaultClientFactory`, `ClientFactory`, `TypedClientFactory`                               | [Clients & the Meta Cache](/api/ui-clients)             |
| `setDefaultOptionalMode`, `getDefaultOptionalMode`, `resolveOptionalMode`, `emptiedValue`, `isFieldRequired`, `TOptionalMode`, `UI_FORM_OPTIONAL_MODE` | [Optional fields](/api/ui-forms#setdefaultoptionalmode) |
| `FormFieldChange`, `FormDiffOptions`, `FormRebaseOptions`                                                                                              | [Changes and patches](/api/ui-forms#form-diff-engine)   |
| `formatIndexedLabelParts`                                                                                                                              | [Labels](/api/ui-forms#formatindexedlabelparts)         |
| `isFieldHidden`, `isFieldDisabled`, `isFieldReadonly`, `hasFieldMeta`, `joinPath`                                                                      | [@atscript/ui](/api/ui)                                 |

## For adapters

Exported for the other packages for Vue, and for a form root that does without [`useAsForm()`](#useasform-options). An app does not need them.

### `useAsState()` {#useasstate-options}

```typescript
function useAsState<TFormData, TContext>(opts: {
  formData: MaybeRef<TFormData>;
  formContext?: MaybeRef<TContext>;
  firstValidation?: MaybeRef<TFormState["firstValidation"] | undefined>;
  /** Checks the whole data at a submit: messages by path, `{}` when all is well. */
  submitValidator?: TFormSubmitValidator;
  /** Default: that of the form around, else that of the app. */
  clientFactory?: ClientFactory;
}): UseAsStateReturn;

type TFormSubmitValidator = () => Record<string, string>;

interface UseAsStateReturn {
  formState: TFormState;
  /** Runs the validator, then the rules of the fields that it does not judge. */
  submit: () => true | TAsFormError[];
  /** Clears errors and writes each `resetValue`. The data itself is yours to reset. */
  reset: () => Promise<void>;
  setErrors: (errors: Record<string, string>) => void;
  clearErrors: () => void;
  clearErrorsAt: (paths: ReadonlySet<string>) => void;
  /** What the fields on the page show, by path. */
  liveErrors: ComputedRef<Record<string, string>>;
  registeredPaths: ComputedRef<Set<string>>;
}
```

The state of the fields below a component: enough for `useAsField()`, not for `<AsField>`.

### Others {#others}

| Export                                                                                   | What it does                                                                                                                                        |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsExternalErrors({ source })`                                                        | Errors from outside, and which of them are hidden: `effective`, `formError`, `isFormDismissed`, `dismissAt`, `dismissBelow`, `dismissForm`, `reset` |
| `TFormState`, `TFormFieldRegistration`, `TFormFieldCallbacks`, `TFormDisplayTextOptions` | What the fields share with their form, and how a field registers                                                                                    |
| `TResolveFieldPropOptions`                                                               | The options of `resolveProp` of `useAsFieldScope()`                                                                                                 |
