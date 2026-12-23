---
outline: deep
framework: react
---

# Next.js

A form in a Next.js app with the app router: Next compiles the `.as` types, the form is a client component,
and a server component hands it the data.

## Install

```bash
pnpm add @atscript/ui @atscript/ui-fns @atscript/ui-styles @atscript/react-form @atscript/db-client @atscript/typescript
pnpm add -D @atscript/core unplugin-atscript @unocss/reset
```

`@atscript/ui-fns` is for `@ui.form.fn.*` and `@ui.form.validate`: leave it out without them.

The config of the compiler is the same as in any app: [The `.as` compiler](./installation-react#the-as-compiler).
Name it `atscript.config.mjs`: a Next.js app has no `"type": "module"`, and Node warns about a `.js` file with
`import` in it.

## Compile the types

| Bundler                | How                                                              | After a change of a `.as` file        |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------- |
| webpack (`--webpack`)  | a plugin compiles `.as` files as Next meets them                 | The open page follows by itself       |
| Turbopack, the default | `asc` writes JavaScript to a folder of its own, before Next runs | Run `asc` again, then reload the page |

**We recommend webpack**: you import the `.as` file itself, as on the other pages here, and nothing has to be
run again while you work. Take the other way when your app has to stay on Turbopack.

### With webpack

```js
// next.config.mjs
import atscript from "unplugin-atscript/webpack";

export default {
  webpack(config) {
    config.plugins.push(atscript());
    return config;
  },
};
```

```json
{
  "scripts": {
    "dev": "asc && next dev --webpack",
    "build": "asc && next build --webpack"
  }
}
```

An app with a `next.config.ts` adds the same `webpack` function there. Without the flag Next takes Turbopack.

`asc` writes the types that TypeScript reads, a `.as.d.ts` next to each
`.as` file: `next build` checks them, and so does your editor.

### With Turbopack

The plugin does not run in Turbopack, and Turbopack cannot read a `.as` file. `asc` writes both the JavaScript
and the types, and the app imports these:

```js
// atscript.config.mjs
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "forms",
  outDir: "../generated", // from `rootDir`
  plugins: [ts(), uiPlugin()],
};
```

```json
{
  "scripts": {
    "as": "asc -f dts,js",
    "dev": "pnpm as && next dev",
    "build": "pnpm as && next build"
  }
}
```

- **Import from `generated`:** `../../generated/contact.as` where the examples below have
  `../../forms/contact.as`.
- **Keep the folder apart from the sources.** Next to them, Turbopack finds the `.as` file first and stops with
  "Unknown module type".
- **After a change, run `pnpm as` and reload the page.** A form that is open keeps the type it was loaded with.

More about both ways: [Next.js in the Atscript docs](https://atscript.dev/packages/typescript/build-setup#next-js).

## The layout

The pre-built stylesheet needs no build step. A client component around the pages holds what is there once
for the whole app:

```tsx
// app/layout.tsx
import "@unocss/reset/tailwind.css";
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

A form is a client component. A type is code (it carries its rules), so it cannot be a prop from a server
component: import it where you use it, on either side, and pass plain data.

```atscript
// forms/contact.as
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
import { Contact } from "../../forms/contact.as";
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

The browser hydrates what the server sends:

| Component | In the server's HTML                                                       | In the browser           |
| --------- | -------------------------------------------------------------------------- | ------------------------ |
| Form      | The fields with their values, and what `@ui.form.fn.*` gives               | Times in the user's zone |
| Table     | An empty table that is loading, also when it gets its `rows` from the page | The columns and the rows |
| Workflow  | Nothing                                                                    | The first step           |

Until the script has run, the user can type, and the browser fills in what it has saved:

- **What is in the inputs by then becomes the form's**, as if it was typed now. It works in `<AsForm>` and in a
  `<form {...form.formProps}>` of your own, for your own inputs too. Only a textarea that had a text gets that
  text back: React does it.
- **A form submitted that early** is sent by the browser as a POST to the address of the page, so what was typed
  is not in the address. Nothing is saved: your `onSubmit` was not there yet.

## Saving with a server action

`onSubmit` gets data that passed the rules of the type. A server action takes it, and can answer with
errors by path, which the form shows at its fields:

```ts
// app/contact/actions.ts
"use server";

import { Contact } from "../../forms/contact.as";

export async function saveContact(contact: Contact): Promise<Record<string, string> | undefined> {
  const validator = Contact.validator();
  if (!validator.validate(contact, true)) {
    return Object.fromEntries(validator.errors.map(({ path, message }) => [path, message]));
  }
  const taken = contact.name === "Ada"; // your check, and your database
  return taken ? { name: "Already taken" } : undefined;
}
```

A server action is a public endpoint, so it checks the data again, by the rules of the same type. Keep the
answer in state, as above, so that `errors` is a new object only when there is a new answer.

`<form action={…}>` with `FormData` is not the way for these forms: their data has objects, lists, numbers
and dates in it, and it reaches you typed in `onSubmit`.

## See also

- [Validation](/forms/validation): errors of a server in detail.
- [Your UI texts in another language](./i18n#server-rendering), rendered on the server.
- [Routers](/workflows/client#the-address-of-the-page) for workflows that go on after a reload.
