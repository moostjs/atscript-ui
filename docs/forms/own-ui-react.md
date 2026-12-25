---
outline: deep
framework: react
counterpart: /forms/own-ui
---

# Your Own UI with React

The components of `@atscript/react-form` are made of its hooks, and the hooks are all public. So you can keep
the form (its data, rules, errors, change tracking) and write the markup yourself: only the frame of the form,
the place of each field, or everything.

| You want                              | Take                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Another component for some fields     | the `types` and `components` maps: [Customization](/forms/customization)                       |
| Another header, footer, submit button | the `render…` props of `<AsForm>`: [Around the fields](/forms/customization#around-the-fields) |
| Your own layout, with our fields      | `<AsFormRoot>` and `<AsField>`: [below](#your-layout-our-fields)                               |
| No component of ours at all           | `<AsFormRoot>` and `useAsField`: [below](#hooks-only)                                          |

## Your layout, our fields

`<AsFormRoot>` renders no markup. It runs the form while it is on the page and hands it to everything inside.
`<AsField>` renders one field with the component of the maps.

```atscript
@meta.label 'Contact'
@ui.form.submit.text 'Save'
export interface ContactCard {
    @meta.label 'First name'
    @meta.required 'First name is required'
    firstName: string

    @meta.label 'Last name'
    lastName: string

    @meta.label 'Email'
    email: string.email

    @meta.label 'Address'
    address: {
        @meta.label 'City'
        city: string

        @meta.label 'Postcode'
        postcode: string
    }

    @meta.label 'Phones'
    @ui.form.label.singular 'phone'
    phones: string[]
}
```

```tsx
import {
  AsField,
  AsFormRoot,
  createDefaultTypes,
  fieldOf,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { ContactCard } from "./contact-card.as";

const types = createDefaultTypes();

export function ContactPage({ save }: { save: (contact: ContactCard) => void }) {
  const { def, formData } = useAsFormDef(ContactCard);
  const form = useAsForm({ def, formData, onSubmit: (data) => save(data) });
  return (
    <AsFormRoot form={form} types={types}>
      <form {...form.formProps}>
        <div className="names">
          <AsField field={fieldOf(def, "firstName")} />
          <AsField field={fieldOf(def, "lastName")} />
        </div>
        <AsField field={fieldOf(def, "email")} />
        <AsField field={fieldOf(def, "address")} />
        <AsField field={fieldOf(def, "phones")} />
        <SubmitButton />
      </form>
    </AsFormRoot>
  );
}

function SubmitButton() {
  const { submitText, submitDisabled, formError, hiddenErrors } = useAsFormState();
  return (
    <>
      {formError && <p role="alert">{formError}</p>}
      {hiddenErrors.map(({ path, label, message }) => (
        <p key={path} role="alert">
          {label}: {message}
        </p>
      ))}
      <button disabled={submitDisabled}>{submitText}</button>
    </>
  );
}
```

- **`fieldOf(def, "firstName")`** finds a field by its name. A name that the type does not have is a type error,
  and at run time an error that lists the ones there are.
- **`form.formProps`** has the submit handler, the ref and the method for your `<form>`. A button without a `type`
  submits it, as in any form.
- **A field you leave out is still validated.** Its error stops the submit, and nobody sees it unless you show
  `useAsFormState().hiddenErrors`: the errors [no field on the page shows](/forms/validation#where-an-error-shows).
  `formError` is the form's own.
- To loop over the fields, use `<AsIterator def={def} />`, or `def.fields` with `<AsField key={field.path} …>`.

### In a grid of your own

A field brings the class of its width along: the full row, or what `@ui.form.grid.colSpan` says. As a direct
child of your own CSS grid it would take the whole row there, so give each field an element of yours:

```tsx fragment
<div className="names">
  <div>
    <AsField field={fieldOf(def, "firstName")} />
  </div>
  <div>
    <AsField field={fieldOf(def, "lastName")} />
  </div>
</div>
```

To place the fields by their annotations instead, take our grid: `<div className="as-form-grid">` with the
fields as its children.

A nested object placed with `<AsField>` shows its title and its fields, without the section that `<AsForm>` puts
around them. For the sections, say that your markup stands for the form's own level:

```tsx fragment
<AsFieldScope levels={1}>
  <AsField field={fieldOf(def, "address")} />
  <AsField field={fieldOf(def, "phones")} />
</AsFieldScope>
```

### One form, one place

A handle of `useAsForm` belongs to one `<AsForm>` or `<AsFormRoot>`, which has to be on the page: a form that is
not there has no fields to validate. For two forms call `useAsForm` twice.

## Hooks only

`useAsField` is `<AsField>` without the component: it returns the props that the component would get. The `types`
map is not needed then.

```tsx
import { useAsField, useAsTextInput, type FormFieldDef } from "@atscript/react-form";

export function TextField({ field }: { field: FormFieldDef<string> }) {
  const { value, onChange, type, autocomplete, onBlur, label, required, error, inputId, errorId } =
    useAsField(field);
  return (
    <p>
      <label htmlFor={inputId}>
        {label}
        {required && " *"}
      </label>
      <input
        {...useAsTextInput(value, onChange, { type, autocomplete }).inputProps}
        type={type}
        autoComplete={autocomplete}
        id={inputId}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <em id={errorId} role="alert">
          {error}
        </em>
      )}
    </p>
  );
}
```

A field is part of the form while the component with its `useAsField` is on the page: it is validated and reset
with the form. It renders alone: typing in one field renders that one.

### Objects

The fields inside an object need to know where they are. `useAsField` of the object returns its `position`, and
`<AsFieldScope>` hands it on:

```tsx
import { AsFieldScope, isObjectField, useAsField, type FormFieldDef } from "@atscript/react-form";
import { TextField } from "./text-field";

export function ObjectFields({ field }: { field: FormFieldDef }) {
  const { title, position } = useAsField(field);
  if (!isObjectField(field)) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      <AsFieldScope position={position}>
        {field.objectDef.fields.map((inner) => (
          <TextField key={inner.path} field={inner as FormFieldDef<string>} />
        ))}
      </AsFieldScope>
    </fieldset>
  );
}
```

`value` of an object, an array, a tuple or a union is not there by default, because the component would render at
every key typed inside. A control that edits the whole value at once (a list of chips) asks for it:
`useAsField(field, { followValue: true })`.

### Arrays

`useAsArray` has the rows and what adds and removes them, within the limits of the type:

```tsx
import { AsFieldScope, useAsArray, useAsField, type FormFieldDef } from "@atscript/react-form";
import { TextField } from "./text-field";

export function Phones({ field }: { field: FormFieldDef }) {
  const { title, error, position } = useAsField(field);
  const { rows, canAdd, canRemove, addItem, addLabel, removeLabel } = useAsArray(field, {
    position,
  });
  return (
    <fieldset>
      <legend>{title}</legend>
      {error && <em role="alert">{error}</em>}
      <AsFieldScope position={position}>
        {rows.map((row) => (
          <div key={row.key}>
            <TextField field={row.field as FormFieldDef<string>} />
            <button type="button" disabled={!canRemove} onClick={row.remove}>
              {removeLabel ?? "Remove"}
            </button>
          </div>
        ))}
      </AsFieldScope>
      <button type="button" disabled={!canAdd} onClick={() => addItem()}>
        {addLabel ?? "Add"}
      </button>
    </fieldset>
  );
}
```

`addLabel` and `removeLabel` come from [annotations](/forms/arrays#button-texts) of the field. Use `row.key` as the key: it stays with its row when another one is removed. `useAsTuple` and `useAsUnion` work
the same way, with the `position` of the field.

### The page

```tsx
import { AsFormRoot, fieldOf, useAsForm, useAsFormDef } from "@atscript/react-form";
import { ContactCard } from "./contact-card.as";
import { ObjectFields } from "./object-fields";
import { Phones } from "./phones";
import { TextField } from "./text-field";

export function ContactPage() {
  const { def, formData } = useAsFormDef(ContactCard);
  const form = useAsForm({ def, formData, onSubmit: (data) => console.log(data) });
  return (
    <AsFormRoot form={form}>
      <form {...form.formProps}>
        <TextField field={fieldOf(def, "firstName")} />
        <TextField field={fieldOf(def, "lastName")} />
        <TextField field={fieldOf(def, "email")} />
        <ObjectFields field={fieldOf(def, "address")} />
        <Phones field={fieldOf(def, "phones")} />
        <button>Save</button>
      </form>
    </AsFormRoot>
  );
}
```

An app has a few such fields, one for each kind it uses. A field of a form that comes from a server is not known
by name: choose the component by `field.type` then.

## Hooks for the hard parts

| For                                                     | Hook                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Numbers and amounts, written as in the user's language  | [`useAsNumberInput`, `useAsDecimalInput`](/api/react-form#inputs)             |
| Dates and times of every stored form                    | [`useAsDate`](/api/react-form#inputs)                                         |
| A dropdown: keys, highlighted option, ARIA              | [`useAsPicker`](/api/react-form#pickers)                                      |
| Chips                                                   | [`useAsTags`](/api/react-form#pickers)                                        |
| A reference with a search on the server                 | [`useAsRefPicker`](/api/react-form#pickers)                                   |
| Whether a label, "Not set" or an unset button shows     | [`useAsFieldShell`](/api/react-form#useasfieldshell-props)                    |
| Sections that open and close                            | [`useAsSection`, `useAsNestedSections`](/api/react-form#useassection-options) |
| Where the focus goes when a row or a control disappears | [Focus](/api/react-form#focus)                                                |

They return props to spread on your elements, and no markup.

## A form from around it

The handle is there in the component that called `useAsForm`: `form.submit()`, `form.reset()`,
`form.setErrors({ email: "Already taken" })`. Inside the form, `useAsFormContext()` returns the same one. What the
form shows is read with `useAsFormState`: [Reading the form while rendering](/guide/react-renders#reading-the-form-while-rendering).

A reset starts the fields over. A component of yours that keeps something of the old data (an open menu, a typed
search) does the same when it has `useAsFormState().mountKey` in its `key`.

## While a request runs

`loading` disables the submit. A page that locks the whole form with `inert` takes the focus away from the user's
field; `useAsBusyFocus` brings it back when the form is free again:

```tsx
import {
  AsFormRoot,
  AsIterator,
  useAsBusyFocus,
  useAsForm,
  type FormDef,
} from "@atscript/react-form";
import type { AsTypeComponents } from "@atscript/react-form";
import { useRef } from "react";

export function LockedForm(props: {
  def: FormDef;
  formData: { value: unknown };
  types: AsTypeComponents;
  saving: boolean;
}) {
  const { def, formData, types, saving } = props;
  const form = useAsForm({ def, formData, loading: saving });
  const root = useRef<HTMLDivElement>(null);
  useAsBusyFocus(root, saving);
  return (
    <AsFormRoot form={form} types={types}>
      <div ref={root} inert={saving}>
        <form {...form.formProps}>
          <AsIterator def={def} />
          <button>Save</button>
        </form>
      </div>
    </AsFormRoot>
  );
}
```

## A dialog of your own

A form in a dialog or a sheet of your own needs two things from the focus: it goes to the first field as the dialog
opens, and back to where it was as it closes. `focusFirstField` and `rememberFocus` do that, without our UI:

```tsx
import {
  AsForm,
  createDefaultTypes,
  focusFirstField,
  rememberFocus,
  type FormDef,
} from "@atscript/react-form";
import { useLayoutEffect, useRef } from "react";

const types = createDefaultTypes();

export function FormSheet(props: { def: FormDef; formData: { value: unknown }; title: string }) {
  const { def, formData, title } = props;
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const giveBack = rememberFocus();
    sheet.current!.focus({ preventScroll: true });
    focusFirstField(sheet.current);
    return giveBack;
  }, []);
  return (
    <div ref={sheet} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <AsForm def={def} formData={formData} types={types} />
    </div>
  );
}
```

- Focus the dialog itself first (`tabIndex={-1}`): `focusFirstField` leaves focus alone that is on something else. The
  dialog keeps it while a picker, as the first field, loads.
- A form that comes later: call `focusFirstField` again once it is rendered. A user who has gone to a button of the
  dialog meanwhile stays there.
- Safari gives a clicked button no focus. Pass it on: `rememberFocus(event.currentTarget)` in the click handler.
- A dialog of a library such as Radix gives the focus back by itself when a button opens it. There, call
  `focusFirstField` in its `onOpenAutoFocus`, after `event.preventDefault()` and focusing the dialog.

A Radix dialog that an entry of a menu opens, such as an action in the menu of a table row, does not find its way back:
the entry is gone by the time the dialog looks for it. Call `rememberFocus` in the handler of the entry, and give the
focus back in `onCloseAutoFocus`:

```tsx fragment
const [open, setOpen] = useState(false);
const giveBack = useRef<() => void>(undefined);

// `onInvoke` of the action
const onInvoke = () => {
  giveBack.current = rememberFocus(); // the menu's button gets the focus back
  setOpen(true);
};

<Dialog.Content
  onCloseAutoFocus={(event) => {
    event.preventDefault();
    giveBack.current?.();
  }}
>
  {/* your form */}
</Dialog.Content>;
```

## See also

- [Custom Field Components](/forms/custom-components-react): the props in detail, and components that hold others.
- [What stays the same between renders](/guide/react-renders).
- [API: `@atscript/react-form`](/api/react-form).
