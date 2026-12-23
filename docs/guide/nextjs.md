---
outline: deep
framework: react
---

# Next.js

A form in a Next.js app with the app router: the `.as` types are compiled before Next starts, the form is
a client component, and a server component hands it the data.

## Install

```bash
pnpm add @atscript/ui @atscript/ui-styles @atscript/react-form @atscript/db-client
pnpm add -D @atscript/core @atscript/typescript
```

`atscript.config.js` is the same as in any app: [The `.as` compiler](./installation-react#the-as-compiler).

## Compile the types first

Next has no loader for `.as` files, neither with Turbopack nor with webpack. Let `asc` write JavaScript and
types next to them, before `next` runs:

```json
{
  "scripts": {
    "as": "asc -f js && asc -f dts",
    "dev": "pnpm as && next dev",
    "build": "pnpm as && next build"
  }
}
```

Import the written file, `contact.as.js`: its types come from `contact.as.d.ts`. The other pages here write
`./contact.as`, which is for apps where the bundler compiles the types.

After a change of a `.as` file, run `pnpm as` again: Next notices the new files by itself. Both are output,
so you can leave them out of git.

## The layout

The pre-built stylesheet needs no build step. A client component around the pages holds what is there once
for the whole app:

```tsx
// app/layout.tsx
import "@atscript/ui-styles/css/all";
import type { ReactNode } from "react";
import { Providers } from "./providers";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

```tsx
// app/providers.tsx
"use client";

import { AsLocaleProvider } from "@atscript/react-form";
import { installDynamicResolver } from "@atscript/ui-fns";
import type { ReactNode } from "react";

// For `@ui.form.fn.*` and `@ui.form.validate`. Leave it out without them.
installDynamicResolver();

export function Providers({ children }: { children: ReactNode }) {
  return <AsLocaleProvider locale="en">{children}</AsLocaleProvider>;
}
```

Name the locale: the server and the browser then write numbers and dates the same way. `installDynamicResolver`
belongs in a client component because that one runs on both sides: the server renders the form with its
computed labels and values, and the browser goes on with the same.

## The form

A form is a client component. A type is code (it carries its rules), so import it there; a server component
passes plain data only.

```atscript
@meta.label 'Contact'
@ui.form.submit.text 'Send'
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is required'
    name: string

    @meta.label 'Message'
    @ui.type 'textarea'
    message: string
}
```

```tsx
// app/contact/contact-form.tsx
"use client";

import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState, useTransition } from "react";
import { Contact } from "../../forms/contact.as.js";
import { saveContact } from "./actions";

const types = createDefaultTypes();

export function ContactForm({ contact }: { contact?: Contact }) {
  const { def, formData } = useAsFormDef(Contact, {
    value: contact,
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

```tsx
// app/contact/page.tsx
import { ContactForm } from "./contact-form";

export default async function Page() {
  return <ContactForm contact={{ name: "Ada", message: "Hello" }} />;
}
```

The server sends the page with the form and its values in it; the browser hydrates it.

## Saving with a server action

`onSubmit` gets data that passed the rules of the type. A server action takes it, and can answer with
errors by path, which the form shows at its fields:

```ts
// app/contact/actions.ts
"use server";

import type { Contact } from "../../forms/contact.as.js";

export async function saveContact(contact: Contact): Promise<Record<string, string> | undefined> {
  const taken = contact.name === "Ada"; // your check, and your database
  return taken ? { name: "Already taken" } : undefined;
}
```

A server action is a public endpoint: check the data there again. Keep the answer in state, as above, so
that `errors` is a new object only when there is a new answer.

`<form action={…}>` with `FormData` is not the way for these forms: their data has objects, lists, numbers
and dates in it, and it reaches you typed in `onSubmit`.

## See also

- [Validation](/forms/validation): errors of a server in detail.
- [Your UI texts in another language](./i18n#server-rendering), rendered on the server.
- [Routers](/workflows/client#the-address-of-the-page) for workflows that go on after a reload.
