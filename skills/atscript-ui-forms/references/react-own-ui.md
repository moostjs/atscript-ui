A React form without `<AsForm>`: your layout with our fields, or no component of ours at all. The form (data, rules, errors, change tracking, actions) stays. Start from [react.md](react.md).

| You want                              | Take                                                            |
| ------------------------------------- | --------------------------------------------------------------- |
| Another control for some fields       | `types` / `components` ([react.md](react.md#a-field-component)) |
| Another header, footer, submit button | the `render…` props of `<AsForm>`                               |
| Your layout, our fields               | `<AsFormRoot>` + `<AsField field={fieldOf(def, "email")} />`    |
| Only your markup                      | `<AsFormRoot>` + `useAsField` (no `types` needed)               |

## Your layout, our fields

```atscript
// contact-card.as
@meta.label 'Contact'
export interface ContactCard {
    @meta.label 'First name'
    @meta.required 'First name is required'
    firstName: string

    @meta.label 'Email'
    email: string.email

    @meta.label 'Address'
    address: {
        @meta.label 'City'
        city: string
    }

    @meta.label 'Phones'
    @ui.array.add.label 'New phone'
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
  const form = useAsForm({ def, formData, onSubmit: save });
  return (
    <AsFormRoot form={form} types={types}>
      <form {...form.formProps}>
        <AsField field={fieldOf(def, "firstName")} />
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

| In your own CSS grid                                                                                              | Do                                                                             |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A field keeps its width class (full row, or `@ui.form.grid.colSpan`), so as a direct child it takes the whole row | An element of yours around each: `<div><AsField …/></div>`                     |
| The widths of the annotations are what you want                                                                   | `<div className="as-form-grid">` as the parent, `<AsField>` as direct children |
| `<AsField>` of a nested object shows title + fields, no section around it (in `<AsForm>` it has one)              | `<AsFieldScope levels={1}>` around the fields                                  |

## Only your markup

```tsx
import {
  AsFieldScope,
  AsFormRoot,
  fieldOf,
  isObjectField,
  useAsArray,
  useAsField,
  useAsForm,
  useAsFormDef,
  useAsTextInput,
  type FormFieldDef,
} from "@atscript/react-form";
import { ContactCard } from "./contact-card.as";

function TextField({ field }: { field: FormFieldDef<string> }) {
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

function ObjectFields({ field }: { field: FormFieldDef }) {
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

function Rows({ field }: { field: FormFieldDef }) {
  const { title, position } = useAsField(field);
  const { rows, canAdd, canRemove, addItem, addLabel, removeLabel } = useAsArray(field, {
    position,
  });
  return (
    <fieldset>
      <legend>{title}</legend>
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

export function OwnContactForm() {
  const { def, formData } = useAsFormDef(ContactCard);
  const form = useAsForm({ def, formData, onSubmit: (data) => console.log(data) });
  return (
    <AsFormRoot form={form}>
      <form {...form.formProps}>
        <TextField field={fieldOf(def, "firstName")} />
        <TextField field={fieldOf(def, "email")} />
        <ObjectFields field={fieldOf(def, "address")} />
        <Rows field={fieldOf(def, "phones")} />
        <button>Save</button>
      </form>
    </AsFormRoot>
  );
}
```

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`useAsField` once per field, in a component of its own.** The field is part of the form while that component is on the page; it renders alone when typed in.                                                                                                                                                         |
| 2   | **`<AsFieldScope position={position}>` around the inner fields** of an object, array, tuple or union rendered with `useAsField`; without it they read and write at the wrong path. `useAsArray` / `useAsTuple` / `useAsUnion` get `{ position }` too. Inside a component that `<AsField>` rendered, neither is needed. |
| 3   | **A field you leave out is still validated** and stops the submit unseen: `onError` has all errors, `useAsFormState((s) => s.hiddenErrors)` those no field on the page shows (left out, hidden, an unknown path of `setErrors`): show them.                                                                            |
| 4   | **`value` of an object, array, tuple or union is absent** unless `useAsField(field, { followValue: true })`.                                                                                                                                                                                                           |
| 5   | **`fieldOf(def, "address.city")`** only for an object without a section of its own; else `fieldOf(def, "address")` and its `objectDef.fields`. An unknown name throws, and is a type error for a compiled type. Loop: `def.fields` with `key={field.path}`.                                                            |
| 6   | Rows: `key={row.key}`, never the index. Union rows: `variants` + `addItem(1)`.                                                                                                                                                                                                                                         |
| 7   | A reset starts fields over; your own state in the form (open menu, typed search) needs `useAsFormState((s) => s.mountKey)` in its `key`.                                                                                                                                                                               |
| 8   | A page locked with `inert` during a request: `useAsBusyFocus(ref, saving)` gives the focus back.                                                                                                                                                                                                                       |

## Hooks for the hard parts

| For                                       | Hook                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Numbers, amounts, dates                   | `useAsNumberInput`, `useAsDecimalInput` (one input), `useAsDecimal` (two), `useAsDate`                                                                                                                                                                                                                                                                                                                      |
| A list below an input: keys, ARIA         | `useAsPicker` + `<AsPickerPopup>`; options from a search: `pending` (Enter picks none of the old ones), `onEnter`                                                                                                                                                                                                                                                                                           |
| Chips                                     | `useAsTags`; `pressKeepingFocus` for the ×                                                                                                                                                                                                                                                                                                                                                                  |
| A foreign key with search                 | `useAsRefPicker(props)`; without a list below an input `useAsValueHelp`: commit with `selectItem(row)`, it writes the fills                                                                                                                                                                                                                                                                                 |
| Tuple / union                             | `useAsTuple` → `positions`; `useAsUnion` → `variants`, `currentIndex`, `changeVariant`, `innerField`                                                                                                                                                                                                                                                                                                        |
| Optional object on / off                  | `useAsOptionalField(field)`                                                                                                                                                                                                                                                                                                                                                                                 |
| Sections                                  | `<AsCollapsible>` or `useAsSection`; `useAsNestedSections()`; `useAsDescendantErrorCounts()`                                                                                                                                                                                                                                                                                                                |
| Label, "Not set", unset button            | `useAsFieldShell(props)`                                                                                                                                                                                                                                                                                                                                                                                    |
| Own dialog or sheet around a form         | In a layout effect: `const giveBack = rememberFocus(); sheet.focus(); focusFirstField(sheet); return giveBack`. The sheet has `tabIndex={-1}`; focus that is elsewhere is left alone. A Radix dialog opened from a menu entry (row action): call `rememberFocus()` in the entry's handler, and what it returns in `onCloseAutoFocus` after `event.preventDefault()`; Radix alone leaves the focus on `body` |
| Focus after a row goes or a section opens | `removeRowKeepingFocus`, `useAsFocusFirstAfter`, `useAsOptionalAddFlow`                                                                                                                                                                                                                                                                                                                                     |

A container of `@ui.form.component` (tabs, side navigation) renders `<AsIterator def={tab.objectDef} pathPrefix={tab.path} levels={1} />` per object: `pathPrefix` = where these fields are, `levels` = how many sections your markup stands for.

## See also

https://ui.atscript.dev/forms/own-ui-react.
