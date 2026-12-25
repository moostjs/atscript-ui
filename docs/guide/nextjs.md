---
description: A form in a Next.js app with the app router - compile the types, render the form on the server, save it with a server action.
framework: react
---

# Next.js

A form in a Next.js app with the [app router](https://nextjs.org/docs/app). Next compiles the `.as` types, a client component shows the form, a server component gives it the data, and a server action saves it.

## 1. Install and compile

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/react-form @unocss/reset
npm install -D @atscript/core @atscript/typescript unplugin-atscript
```

```js
// atscript.config.mjs
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "forms",
  plugins: [ts(), uiPlugin()],
};
```

The file ends with `.mjs`, as the `package.json` of a Next.js app has no `"type": "module"`. If you use other annotations, add [their plugins](./installation-react#the-as-compiler).

Next has two bundlers. **Take webpack** if you can: a plugin compiles the types there, and an open page follows a change by itself.

```ts fragment
// next.config.ts
import type { NextConfig } from "next";
import atscript from "unplugin-atscript/webpack";

const config: NextConfig = {
  webpack(webpackConfig) {
    webpackConfig.plugins.push(atscript());
    return webpackConfig;
  },
};

export default config;
```

```json
{
  "scripts": {
    "dev": "asc && next dev --webpack",
    "build": "asc && next build --webpack"
  }
}
```

Without the flag Next takes Turbopack. [`asc`](https://atscript.dev/packages/typescript/cli) writes the types for TypeScript, which `next build` checks.

### With Turbopack

Turbopack does not run the plugin and cannot read an `.as` file. Let `asc` write JavaScript into a folder of its own, with `outDir: "../generated"` in the config and `asc -f dts,js` in the scripts, and import from there: `../../generated/order.as` where the examples below have `../../forms/order.as`.

- **Keep that folder apart from the sources.** Next to them, Turbopack finds the `.as` file first and stops with "Unknown module type".
- **After a change of a type, run `asc` again and reload the page.**

Both ways in detail: [Next.js](https://atscript.dev/packages/typescript/nextjs) in the Atscript docs.

## 2. The layout

The finished stylesheet needs no build step. A client component around the pages holds what the whole app shares:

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
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return <AsLocaleProvider locale="en">{children}</AsLocaleProvider>;
}
```

Name the locale, so that the server and the browser write numbers and dates in the same way.

If your types have functions, `@ui.form.fn.*` or `@ui.form.validate`, also call [`installDynamicResolver()`](/forms/dynamic-fields#install-the-resolver) at the top of `providers.tsx`. A client component runs on both sides, and both need it.

## 3. The form {#the-form}

```atscript
// forms/order.as
@meta.label 'Order'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.date

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string
}
```

```tsx
// app/orders/order-form.tsx
"use client";

import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState, useTransition } from "react";
import { Order } from "../../forms/order.as";
import { saveOrder } from "./actions";

const types = createDefaultTypes();

export function OrderForm({ order }: { order?: Order }) {
  const { def, formData } = useAsFormDef(Order, { data: order, mode: order ? "edit" : "create" });
  const [errors, setErrors] = useState<Record<string, string>>();
  const [saving, startSaving] = useTransition();
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      errors={errors}
      loading={saving}
      onSubmit={(data) => startSaving(async () => setErrors(await saveOrder(data)))}
    />
  );
}
```

```tsx
// app/orders/page.tsx
import { OrderForm } from "./order-form";

export default async function Page() {
  // From your database
  return <OrderForm order={{ due: "2027-01-15", status: "open" }} />;
}
```

A type is code, as it carries its rules. So it cannot be a prop from a server component: import it where you use it, and pass plain data.

## 4. Save with a server action

::: danger A server action is a public endpoint
Anybody can call it with any data, without your form. Check in it who is calling, and check the data again.
:::

The same type has the rules for the check. The action answers with errors by path, and the form shows them at the fields:

```ts
// app/orders/actions.ts
"use server";

import { Order } from "../../forms/order.as";

export async function saveOrder(order: Order): Promise<Record<string, string> | undefined> {
  const validator = Order.validator();
  if (!validator.validate(order, true)) {
    return Object.fromEntries(validator.errors.map(({ path, message }) => [path, message]));
  }
  // Your own check, and then your database
  if (order.due < "2027-01-01") return { due: "We are closed until January" };
}
```

`validate(order, true)` [answers `false`](https://atscript.dev/packages/typescript/validation#return-false-or-throw) for wrong data and does not throw. Keep the answer in state, as in the form above, so that `errors` is a new object only when there is a new answer.

Do not use `<form action={…}>` with `FormData` for these forms. Their data has objects, lists, numbers and dates in it, and `onSubmit` gives it to you as typed.

## What is in the HTML of the server {#in-the-html}

| Component | In the HTML                                                                 | Added in the browser               |
| --------- | --------------------------------------------------------------------------- | ---------------------------------- |
| Form      | the fields with their values, also those that a function in a type computes | times in the time zone of the user |
| Table     | an empty table that is loading, also when your page gives it `rows`         | the columns and the rows           |
| Workflow  | nothing                                                                     | the first step                     |

Before the script has loaded, a user can already type, and the browser fills in what it has saved:

- **What is in the inputs by then goes into the form**, as if typed now. This works in `<AsForm>` and in a `<form {...form.formProps}>` of your own. Only a textarea that had a text gets that text back.
- **A form that is submitted that early saves nothing**, as your `onSubmit` is not there yet. The browser sends it as a POST to the address of the page, so what was typed does not end up in the address.

## Next steps

- [Errors from the Server](/forms/errors): where an error shows
- [What Stays the Same](./react-renders): the objects that a form needs unchanged
- [The address of the page](/workflows/reloads#the-address-of-the-page): workflows that go on after a reload
