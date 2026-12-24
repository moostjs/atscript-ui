Forms with `@atscript/react-form` (React 19). Install, Next.js and the rules of rendering (R1–R8) come first: [react.md of `atscript-ui`](../../atscript-ui/references/react.md). Your own markup: [react-own-ui.md](react-own-ui.md).

## What the other references are to you

Annotations, validation, optional fields, dynamic expressions, value help and change tracking work the same. Read there: the tables and rules of [forms.md](forms.md) (validation, optional fields, emptied inputs), [structural-fields.md](structural-fields.md), [dynamic-fields.md](dynamic-fields.md), [actions-refs.md](actions-refs.md), [form-change-tracking.md](form-change-tracking.md). Translate their Vue names:

| There                                                                                      | Here                                                                                                           |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `:form-data`, `:first-validation`, `track-changes`, …                                      | the same prop in camelCase                                                                                     |
| `@submit`, `@error`, `@action`, `@change`                                                  | `onSubmit(data)`, `onError(errors)`, `onAction(name, data)`, `onChange(type, path, value, data)`               |
| template ref of `<AsForm>` (`AsFormExposed`)                                               | the handle of `useAsForm`: `submit()`, `reset()`, `revert()`, `setErrors()`, `getPatch()`, `rebase()`, …       |
| `useAsFormPatch()`                                                                         | the handle in events, `useAsFormState((s) => s.isDirty)` while rendering                                       |
| slots `form.header` / `.before` / `.after` / `.error` / `.submit` / `.footer` / `.loading` | `renderHeader`, `renderBefore`, `renderAfter`, `renderError`, `renderSubmit`, `renderFooter`, `renderLoading`  |
| `props.model.value`                                                                        | `value` + `onChange(value)`                                                                                    |
| the type `TAs…` (`TAsComponentProps`, `TAsTypeComponents`, `TAsCollapsibleProps`)          | `As…` (`AsComponentProps`, `AsTypeComponents`, `AsCollapsibleProps`)                                           |
| `props.class`                                                                              | `className`                                                                                                    |
| **`useAsField({ rules, … })`** (a value of your own)                                       | **`useAsCustomField`**. `useAsField(field)` is something else: `<AsField>` as a hook                           |
| `useAsData()`                                                                              | `useAsSibling(name)`, `useAsValueAt(path)` → `[value, setValue]`                                               |
| slots of `AsFieldShell`: default, `header`, `after-input`, `status`                        | `children`, `renderHeader`, `afterInput`, `renderStatus`                                                       |
| slots of `AsCollapsible`: `title-extras`, `badges`, `actions`, `body`, `empty`             | `titleExtras`, `badges`, `actions`, `children`, `empty`                                                        |
| `provideAsNestedSectionsStore()`                                                           | `sections={store}`, `store = createAsNestedSectionsStore()` made once; read with `useAsNestedSections(store?)` |
| `useAsUnion(props)`, `useAsTuple(field)`, `useAsArray(field)`                              | the same names, other results: [react-own-ui.md](react-own-ui.md)                                              |

## Quick start

```atscript
// contact.as
@meta.label 'Contact'
@ui.form.submit.text 'Send'
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is required'
    name: string

    @meta.label 'Email'
    email?: string.email
}
```

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes(); // outside, once

export function ContactForm({ save }: { save: (contact: Contact) => void }) {
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
}
```

`onSubmit` gets the unwrapped, validated data. `formData` is `{ value }`, edited in place: it is not React state, so never copy it into state or read `formData.value` while rendering; read `useAsFormState((s) => s.data)`.

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Stored record: `useAsFormDef(type, { data: row, mode: "edit" })`.** The form gets a copy; `data` is compared by content (a new object with the same content changes nothing) and may arrive later: render the form at once, with `loading: !row`.                                                                                                                                                                                                                                                              |
| 2   | **Other `data` later replaces what the user typed.** Keep the first loaded row in state and fold newer ones in with `form.rebaseOnto(fresh)`. Another record: `key={id}`.                                                                                                                                                                                                                                                                                                                                        |
| 3   | **`errors` is state** (`useState`): a new object shows its errors again. By path, `__form` for the banner.                                                                                                                                                                                                                                                                                                                                                                                                       |
| 4   | **Read once:** `clientFactory`, `sections`, `trackChanges`. Without `trackChanges` nothing fails: `isDirty` stays `false`, `getPatch()` is `{}`.                                                                                                                                                                                                                                                                                                                                                                 |
| 5   | **`onChange` of `<AsForm>` fires when a change is finished** (input left, row added or removed, variant switched), not per key. For each key: `useAsFormState((s) => s.data)`.                                                                                                                                                                                                                                                                                                                                   |
| 6   | **`<AsForm>` renders the `<form>`.** Don't put it in one. Other attributes (`id`, `className`) go to it. A button elsewhere: `hideSubmit`, `<AsForm id="edit">` and `<button form="edit">`. With `type="button"` + `form.submit()` Enter in a field does nothing.                                                                                                                                                                                                                                                |
| 7   | **Save while the user may type: `sent = form.getState().data` BEFORE the request, `form.rebase(sent)` after it.** Never `.then(form.rebase)` (passes the answer), never the data of `onSubmit` (normalized). `form.rebase()` alone only when nothing could be typed (`loading`).                                                                                                                                                                                                                                 |
| 8   | **`renderSubmit={() => null}` renders nothing**, unlike an empty slot in Vue; `hideSubmit` says it shorter.                                                                                                                                                                                                                                                                                                                                                                                                      |
| 9   | **Rows of a query library (TanStack Query, SWR) with `trackChanges`: the first row is `data` (`const [first] = useState(row)`), each later one goes to `form.rebaseOnto(row)` in `useLayoutEffect`** (in `useEffect` the form may already have computed values from the old row and the new context, which then count as edits). A refetched row as `data` of a form with edits replaces them and keeps the old baseline: dirty after the save, then a 409. After the save `form.rebase(sent)`, then invalidate. |
| 10  | **A lookup next to the data goes through the form.** The form gets new `data` right after the render that brings it, so a render prop or a component of yours may see the new lookup with the last data once. When the lookup has the current record only, read it from the form (`state.formContext`), not from a closure or a React context, or give the form `key={record.id}`.                                                                                                                               |
| 11  | **A function that throws (`@ui.form.fn.*`, a rule, a selector) reaches an error boundary in the first render of its component only.** On the page the last text stays, typing goes on, and the error goes to `reportError` (`window.onerror`), once per component; it recovers by itself. A `reset()` starts the fields over: a first render. Your own components and render props always reach the boundary.                                                                                                    |

## Edit page: patch, `$cas`, conflicts

```atscript
// ticket.as
@meta.label 'Ticket'
@db.table 'tickets'
export interface Ticket {
    @meta.id
    @ui.form.hidden
    id: number

    @meta.label 'Subject'
    @meta.required 'Subject is required'
    subject: string

    @db.column.version
    version: number.int
}
```

```tsx
import {
  ClientError,
  TransportError,
  VersionMismatchError,
  type Client,
  type PatchOf,
} from "@atscript/db-client";
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  useAsFormState,
} from "@atscript/react-form";
import { useEffect, useRef, useState } from "react";
import { Ticket } from "./ticket.as";

const types = createDefaultTypes();

/** Render it with `key={id}`. `client`: made once, `new Client<typeof Ticket>("/api/tickets")`. */
export function EditTicket({ id, client }: { id: number; client: Client<typeof Ticket> }) {
  const [row, setRow] = useState<Ticket>();
  const [errors, setErrors] = useState<Record<string, string>>();
  const { def, formData } = useAsFormDef(Ticket, { data: row, mode: "edit" });
  const form = useAsForm({
    def,
    formData,
    errors,
    trackChanges: true,
    loading: !row,
    onSubmit: save,
  });
  const isDirty = useAsFormState((state) => state.isDirty, form);
  const saving = useRef(false);

  useEffect(() => {
    let current = true;
    client.one(id).then(
      (found) => current && (found ? setRow(found) : setErrors({ __form: "No such ticket" })),
      (error) => current && show(error), // the form stays locked by `loading`
    );
    return () => {
      current = false;
    };
  }, [client, id]);

  async function save() {
    const patch = form.getPatch<PatchOf<typeof Ticket>>(); // changed fields only, `$cas` with a version column
    if (saving.current || Object.keys(patch).length === 0) return;
    const sent = form.getState().data;
    saving.current = true;
    setErrors(undefined);
    try {
      await client.update({ id, ...patch });
      form.rebase(sent); // what was typed meanwhile stays an edit
      const fresh = await client.one(id);
      if (fresh) form.rebaseOnto(fresh); // the new version
    } catch (error) {
      if (error instanceof VersionMismatchError) await takeIn().catch(show);
      else show(error);
    } finally {
      saving.current = false;
    }
  }

  /** Fresh values below the user's edits; the next save carries the new version. */
  async function takeIn() {
    const fresh = await client.one(id);
    if (fresh) form.rebaseOnto(fresh, { conflict: "ours" });
    setErrors({
      __form: fresh
        ? "Somebody else changed this ticket. Check and save again."
        : "Somebody has deleted this ticket.",
    });
  }

  /** On the fields, else in the banner. Never rethrow: nobody would see it. */
  function show(error: unknown) {
    const entries = error instanceof ClientError ? error.errors : [];
    const message =
      error instanceof TransportError ? "No answer. Try again." : (error as Error).message;
    setErrors(
      entries.length
        ? Object.fromEntries(entries.map((e) => [e.path || "__form", e.message]))
        : { __form: message },
    );
  }

  return (
    <>
      <AsForm id="ticket" form={form} types={types} hideSubmit />
      {/* `form`: the submit button of that form, so Enter in a field saves too. */}
      <button form="ticket" disabled={!isDirty}>
        Save
      </button>
      <button type="button" disabled={!isDirty} onClick={() => form.revert()}>
        Undo
      </button>
    </>
  );
}
```

A type served by `/meta`: `createFormDef(deserializeServedType(meta.type), { mode: "edit", metaFields: meta.fields })` (`@atscript/ui`) once per load, kept in state with `{ value: row }`.

## A field component

For a field type `types={{ ...createDefaultTypes(), text: MyInput }}`; for single fields `@ui.form.component 'slug'` + `components={{ slug: SlugInput }}` (maps outside of the component).

```tsx
import { AsFieldShell, useAsTextInput, type AsComponentProps } from "@atscript/react-form";

export function SlugInput(props: AsComponentProps<string>) {
  return (
    <AsFieldShell {...props}>
      <input
        {...useAsTextInput(props.value, props.onChange, props).inputProps}
        id={props.inputId}
        onBlur={props.onBlur}
        placeholder={props.placeholder}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
        aria-describedby={props.ariaDescribedBy}
      />
    </AsFieldShell>
  );
}
```

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `<AsFieldShell {...props}>` brings label, hint, error, remove and unset buttons. Without it put `className` AND `style` on your root, else the field loses its place in the grid.                                                                                                                                                                                                                                                   |
| C2  | Write new objects and arrays: `onChange([...tags, tag])`. `value` is a copy; changing it in place does nothing.                                                                                                                                                                                                                                                                                                                     |
| C3  | Emptied by the user → `onChange(props.emptiedValue)`, not `""` or `null` of your own.                                                                                                                                                                                                                                                                                                                                               |
| C4  | `onBlur()` once, when the focus leaves the whole control: `<div {...useAsGroupUse(onBlur).groupProps}>` around several buttons. Without it the form never hears of a finished change (`onChange`, validation "on-blur").                                                                                                                                                                                                            |
| C5  | Numbers, amounts, dates: `useAsNumberInput(props).inputProps`, `useAsDecimalInput(props).inputProps` (two inputs: `useAsDecimal(props)`), `useAsDate({ ...props, kind: "date" }).inputProps`. Not `type="number"` with `Number(…)`: decimals are strings, so `@expect.min` / `.max` do not compile on them. Which `.as` type gives which field and what each hook writes back: [forms.md](forms.md#atscript-primitive--field-type). |
| C5a | Password, one-time code: `useAsTextInput(value, onChange, props)` with the field's `props` as the third argument, never `<input value>`: React copies `value` into the HTML. `inputProps` has a `ref`; for one of your own call both.                                                                                                                                                                                               |
| C5b | Own number input: `onFocus={selectOnFocus}` (from `@atscript/react-form`): the value is selected on focus and stays so at the first click, so the next key replaces it; after a key or that click, a click places the cursor. `useAsNumberInput`, `useAsDecimalInput` and `useAsDecimal` do it already.                                                                                                                             |
| C6  | Read-only text: `useTracked(props.displayText)`, only where it shows (it may ask the server).                                                                                                                                                                                                                                                                                                                                       |
| C7  | A component for an object, array, tuple or union gets no `value` updates it needs: set `MyTabs.readsValue = false` and render the children with `<AsIterator>` / `<AsField>`. Read `field` while rendering, never keep it in state: it changes with the language.                                                                                                                                                                   |
| C8  | A value outside of the type (captcha, terms): `useAsCustomField({ path, value, onChange, rules, resetValue })` in a component inside the form → `{ error, onBlur }`. It is not in the data of `onSubmit`.                                                                                                                                                                                                                           |
| C9  | `className` of `@ui.form.classes` and `style` arrive ready. For annotations you read yourself: `classOf(value)`, `styleOf(value)`, `cx(…)`.                                                                                                                                                                                                                                                                                         |

## Aooth fields

`@atscript/react-aooth`: `AsConsentArray`, `AsPasswordRules`, `AsQrCode`, `AsCopy`, `AsSsoProviders` as in [aooth-components.md](aooth-components.md); register them in `components`, their lists come from `formContext` through `@ui.form.fn.attr` (needs `installDynamicResolver()`). Own markup: `useAsConsentArray`, `useAsSsoProviders`, `useAsQrCode`, `useAsCopy`, `consentRule`, `evaluatePasswordPolicies`.

## See also

A server to copy: https://ui.atscript.dev/guide/server. Docs: https://ui.atscript.dev/api/react-form, https://ui.atscript.dev/forms/custom-components-react.
