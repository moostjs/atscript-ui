---
outline: deep
framework: react
counterpart: /guide/installation
---

# Installation with React

Everything to set up in a React 19 app: the packages, Vite, the styles, and the `.as` compiler. The
[Quick Start](./quick-start) goes through the same steps with a first form at the end. For Next.js see
[Next.js](./nextjs).

## Pick your packages

| Use case               | Install                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| Forms                  | `@atscript/ui` `@atscript/ui-styles` `@atscript/react-form`                                      |
| Tables                 | + `@atscript/react-table`, and `@atscript/moost-ui-presets` on the server for saved views        |
| Workflows              | + `@atscript/react-wf` on the client, `@atscript/moost-wf` on the server                         |
| Sign-in and sign-up UI | + `@atscript/react-aooth`, and `qrcode` for `AsQrCode`                                           |
| Dynamic annotations    | + `@atscript/ui-fns` (opt-in: enables `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate`) |

With each of them come `@atscript/db-client` (its types are shared between your app and the forms), the
compiler of the `.as` files, and what builds the styles:

```bash
pnpm add @atscript/ui @atscript/ui-styles @atscript/react-form @atscript/db-client
pnpm add -D @atscript/core @atscript/typescript unplugin-atscript unocss @unocss/reset vunor
```

The `@atscript/react-*` packages need the very same version of each other: update them together.

An app with the [pre-built stylesheet](#without-unocss) needs neither `unocss` nor `vunor`.

The React packages need **React 19**, and work with TypeScript 6 and 7. `@atscript/db-client` and `@atscript/typescript` are peers as well: your
app and the forms share one copy of each. pnpm and npm install a missing peer for you.

::: info `vue` is in the lockfile
`@atscript/react-form` depends on the package `vue`. It uses its reactivity to keep the state of a form:
which field reads what, and so which field renders again. There is no Vue component, template or app in
your page, and you have nothing to install or configure: no plugin, no import. In the bundle it is about
8 KB (gzipped).

There has to be one copy of it, which is what a package manager installs. If an app has two (`pnpm why vue`
shows them), fields stop following each other.
:::

## Vite

Two plugins next to the one of React: one compiles `.as` files, one makes the styles.

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), UnoCSS(), react()],
});
```

`unplugin-atscript` also has entries for webpack, Rollup, Rolldown and esbuild. The setup for
Next.js is a page of its own: [Next.js](./nextjs).

## The `.as` compiler

`atscript.config.js` at the root of the project lists the plugins whose annotations you use. The compiler
refuses an annotation that no plugin declares.

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  plugins: [ts(), uiPlugin()],
};
```

| Annotations                                            | Plugin                      | Package              |
| ------------------------------------------------------ | --------------------------- | -------------------- |
| `@ui.*`                                                | `@atscript/ui/plugin`       | `@atscript/ui`       |
| `@ui.form.fn.*`, `@ui.table.fn.*`, `@ui.form.validate` | `@atscript/ui-fns/plugin`   | `@atscript/ui-fns`   |
| `@db.*`                                                | `@atscript/db/plugin`       | `@atscript/db`       |
| `@wf.*`                                                | `@atscript/moost-wf/plugin` | `@atscript/moost-wf` |

The dynamic annotations need a call at the start of the app too:
[Install the resolver](/forms/dynamic-fields#install-the-resolver).

Vite compiles the files as it serves and builds. For the types, run `npx asc`: it writes a `.as.d.ts` next
to each `.as` file, which is where TypeScript finds the type of `import { Contact } from "./contact.as"`.
Run it again when a type changes, and before `tsc` in CI. Keep `"skipLibCheck": true` in the
`tsconfig.json`, as the Vite templates have it: the types of `@atscript/db`, which come with
`@atscript/db-client`, use some of Node.js, which the project of a browser app does not have.

## UnoCSS

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { filesystem: ["src/**/*.{ts,tsx}"] },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

`asPresetVunor()` returns a list of presets: pass it as it is, not in another array. It finds the
components in your sources (an import from `@atscript/react-form`, a tag such as `<AsForm>`, a call of
`createDefaultTypes()`) and generates the styles of these alone. You don't add `node_modules` to `content`.

Import the result once, where the app starts:

```tsx
// src/main.tsx
import { createRoot } from "react-dom/client";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { App } from "./app";

createRoot(document.getElementById("root")!).render(<App />);
```

Colors, spacing, icons and fonts: [Styling](/styling/).

## Without UnoCSS

The package has a finished stylesheet, with the default colors and icons. It replaces the `uno.config.ts`,
the plugin and `virtual:uno.css`; the reset stays:

```ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
```

There is one per package too, and they don't combine: [Pre-built CSS](/styling/prebuilt-css).

## Imports

Every component has a name in its package, and a file of its own:

```tsx
import { AsForm, AsInput } from "@atscript/react-form";
import { AsSelect } from "@atscript/react-form/as-select";
```

Bundlers leave out what you don't use in both cases. The second one is for a bundler or a test runner that
loads the whole package otherwise.

## Language, numbers and dates

The built-in texts ("Add item", "Not set") are English, and numbers and dates follow the browser. Name the
language of the user around the app:

```tsx
import { AsLocaleProvider } from "@atscript/react-form";
import type { ReactNode } from "react";

export function Localized({ language, children }: { language: string; children: ReactNode }) {
  return <AsLocaleProvider locale={language}>{children}</AsLocaleProvider>;
}
```

The language and the time zone of the cells in a table are the browser's too, unless you put an
[`<AsCellLocaleProvider>`](/tables/cells#cell-locale) around the tables.

Translated texts: [Language & Translations](./i18n).

## What's next

- [The `.as` file](./the-as-file): the annotations you will use.
- [What has to stay the same between renders](./react-renders): the one rule to know before the second form.
- [Forms](/forms/), [Tables](/tables/) and [Workflows](/workflows/).
