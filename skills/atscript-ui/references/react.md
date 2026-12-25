# React 19: rules of rendering, and Next.js

Read this before any React code. Packages, compiler, Vite: [getting-started.md](getting-started.md). Then the task: [forms](../../atscript-ui-forms/references/react.md), [tables](../../atscript-ui-tables/references/react.md), [workflows](../../atscript-ui-wf/references/react.md). Files without `react` in their name hold the facts for both frameworks; where their examples are Vue only, the domain's `react.md` translates props, events and slots.

## Rules of rendering

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **`types`, `components`, `controls`, `cells`, `headers` and every component in them live outside of your component** (or in `useMemo`). A component made while rendering is another one each time: the field remounts and loses the focus.                                                                                                                                                                      |
| R2  | **`def` and `formData` come from `useAsFormDef(type, { data, mode, context })`**, never from `createAsFormDef()` in the body of a component: that starts the form over at each render. `data` is copied, so state of Redux or Immer is fine there. Other content in `data` later replaces what the user typed.                                                                                                  |
| R3  | **Callbacks may be new at each render** (`onSubmit`, `render…`): the last one is called, `useCallback` is not needed. Not so `translate` of `<AsLocaleProvider>`: define it outside. `errors` live in `useState`. `clientFactory`, `sections` and `trackChanges` are read once.                                                                                                                                 |
| R4  | **A handle acts, a state hook shows.** `useAsForm` / `useTable` / `useWfForm` return functions for events and never render your component. While rendering read `useAsFormState(select, form?)`, `useTableState(select, table?)`, `useWfFormState(select, wf?)`; in an event handler `form.getState()`. With the React Compiler a call such as `form.getChanges()` in the body shows its first answer for good. |
| R5  | **`select` returns a value or a new object of values**: `(s) => ({ dirty: s.isDirty, text: s.submitText })`. The component renders when one of them is another. Rows with functions or elements in them need `useMemo`, else "Maximum update depth exceeded"; better, take `onRowClick` and cells of your own.                                                                                                  |
| R6  | **Another record, table or workflow gets another `key`** on the component that calls the hook. A new `url`, `name` or `path` alone does nothing.                                                                                                                                                                                                                                                                |
| R7  | **No refs, no slots.** Make the handle outside (`const form = useAsForm(…)`, `<AsForm form={form} types={types} />`) or take it inside with `useAsFormContext()`, `useTableContext()`, `useWfFormContext()`. Slots of Vue are `render…` props. One handle belongs to one component on the page.                                                                                                                 |
| R8  | **`useTracked(() => …)`** of `@atscript/react-form` follows a function that reads the form, such as `displayText`. Called bare while rendering, its result does not update.                                                                                                                                                                                                                                     |
| R9  | **Never edit in place what you pass in.** A row is known by its identity: `rows.map((row) => (row.id === id ? { ...row, status } : row))`.                                                                                                                                                                                                                                                                      |
| R10 | **A function of yours that throws** in the first render goes to the error boundary. Later the form keeps the last answer and `reportError` gets the error once. Write `names[id]?.title`.                                                                                                                                                                                                                       |
| R11 | **A lookup next to the record goes through `formContext`**, and `render…` props read it from their argument: `({ data, formContext }) => …`. A closure over your state runs once with the new names and the old record.                                                                                                                                                                                         |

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

/** The page: <EditContact key={contact.id} contact={contact} save={…} /> */
export function EditContact({
  contact,
  save,
}: {
  contact: Contact;
  save: (contact: Contact) => void;
}) {
  const { def, formData } = useAsFormDef(Contact, { data: contact, mode: "edit" });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: (data) => save(data) });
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

```atscript
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is required'
    name: string
}
```

## Next.js (app router)

| #   | Rule                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| N1  | Every file that uses a component or hook of the packages starts with `"use client"`. In the HTML of the server a form has its fields and values, a table is empty and loading, a workflow is nothing.                                                                    |
| N2  | A type is code: never a prop from a server component. Import it where it is used and pass plain data.                                                                                                                                                                    |
| N3  | webpack (take it if you can): `import atscript from "unplugin-atscript/webpack"`, `webpack(c) { c.plugins.push(atscript()); return c; }` in `next.config.ts`; scripts `asc && next dev --webpack`, `asc && next build --webpack`. Without the flag Next takes Turbopack. |
| N4  | Turbopack cannot run the plugin: `outDir: "../generated"` in `atscript.config.mjs`, `asc -f dts,js` in the scripts, imports from `generated/….as`. Next to the sources: "Unknown module type". After a change run `asc` and reload.                                      |
| N5  | `app/layout.tsx` imports `@unocss/reset/tailwind.css`, then `@atscript/ui-styles/css/all`.                                                                                                                                                                               |
| N6  | One `"use client"` providers file around the pages holds `<AsLocaleProvider locale="en">` and, at module level, `installDynamicResolver()` if types have functions. Always name the locale, else server and browser write numbers differently.                           |
| N7  | Save with a server action called from `onSubmit`, not `<form action>`. The action is a public endpoint: check who calls, and validate again.                                                                                                                             |
| N8  | What is typed before the script has loaded goes into the form: write nothing for it. A submit that early is a POST that saves nothing.                                                                                                                                   |

```tsx
// app/contacts/contact-form.tsx, rendered by a server component
"use client";

import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState, useTransition } from "react";
import { Contact } from "../../forms/contact.as";
import { saveContact } from "./actions";

const types = createDefaultTypes();

export function ContactForm({ contact }: { contact?: Contact }) {
  const { def, formData } = useAsFormDef(Contact, {
    data: contact,
    mode: contact ? "edit" : "create",
  });
  const [errors, setErrors] = useState<Record<string, string>>();
  const [saving, startSaving] = useTransition();
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      errors={errors}
      loading={saving}
      onSubmit={(data) => startSaving(async () => setErrors(await saveContact(data)))}
    />
  );
}
```

```ts
// app/contacts/actions.ts
"use server";

import { Contact } from "../../forms/contact.as";

export async function saveContact(contact: Contact): Promise<Record<string, string> | undefined> {
  const validator = Contact.validator();
  if (!validator.validate(contact, true)) {
    return Object.fromEntries(validator.errors.map(({ path, message }) => [path, message]));
  }
  // your own check, then your database; return { name: "…" } for an error at a field
}
```

## Imports

By name from the package, or one per file: `@atscript/react-form/as-select`, `@atscript/react-table/as-cell-date`, `@atscript/react-wf/as-wf-form`. Language: [i18n.md](i18n.md).
