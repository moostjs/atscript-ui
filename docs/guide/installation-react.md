---
description: Set up Atscript UI in a React 19 app - packages, the compiler of .as files, Vite, TypeScript, and styles with or without UnoCSS.
framework: react
counterpart: /guide/installation
---

# Installation with React

What to set up in a React 19 app with Vite: the packages, the compiler of the `.as` files, and the styles. If you start from nothing, take the [Quick Start](./quick-start) first. The setup for Next.js is on [its own page](./nextjs).

## Pick your packages

| You want           | Install                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Forms              | `@atscript/ui` `@atscript/ui-styles` `@atscript/react-form`                                                                               |
| Tables             | the packages for forms, and `@atscript/react-table`. For [saved views](/tables/server-presets) `@atscript/moost-ui-presets` on the server |
| Workflows          | the packages for forms, and `@atscript/react-wf`. On the server `@atscript/moost-wf`                                                      |
| Sign-in components | the packages for forms, and `@atscript/react-aooth`; `qrcode` for the QR code                                                             |
| Functions in types | `@atscript/ui-fns`, for `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate`                                                         |

Each app also needs the compiler and a CSS reset:

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/react-form @unocss/reset
npm install -D @atscript/core @atscript/typescript unplugin-atscript
```

You install what your own files import. The packages that these need, such as `vunor` and `@atscript/db-client`, are peer dependencies: npm and pnpm add them in the right version by themselves. When you import one of them too, add it to your `package.json`.

All packages of Atscript UI are released together with one version number. Update them together: the `@atscript/react-*` packages need the very same version of each other.

::: info Why `vue` is in the lockfile
The React packages use the reactivity of the package `vue` to keep the state of a form or table. There is no Vue component or template in your page, and nothing to install or configure.

There has to be one copy of it, which is what a package manager installs. If an app has two, fields stop following each other. `npm ls vue` or `pnpm why vue` shows them.
:::

## Versions {#versions}

A server for tables, forms and workflows needs these versions, and `npm install` takes them by itself in a new app:

| Packages                                                                                                   | Version          |
| ---------------------------------------------------------------------------------------------------------- | ---------------- |
| Atscript: `@atscript/core`, `@atscript/typescript`, `unplugin-atscript`                                    | 0.2.68 or newer  |
| [Atscript DB](https://db.atscript.dev/guide/setup): `@atscript/db`, `@atscript/db-*`, `@atscript/moost-db` | 0.1.267 or newer |
| [Moost](https://moost.org/webapp/): `moost`, `@moostjs/*`                                                  | 0.7.47 or newer  |
| [Wooks](https://wooks.moost.org/webapp/): `@wooksjs/*`                                                     | 0.8.35 or newer  |
| [Aooth](https://aooth.moost.org/guide/what), if you use it: `@aooth/*`                                     | 0.2.101 or newer |

**With Aooth, raise all of them together:** Aooth 0.2.101 comes with the versions above.

## The `.as` compiler {#the-as-compiler}

`atscript.config.js` lies next to `package.json`:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin()],
};
```

A plugin declares annotations, and the compiler refuses those that no plugin declares. Add the ones you use (all other options of this file: [Configuration](https://atscript.dev/packages/typescript/configuration)):

| Annotations                                            | Plugin                      | Package              |
| ------------------------------------------------------ | --------------------------- | -------------------- |
| `@ui.*`                                                | `@atscript/ui/plugin`       | `@atscript/ui`       |
| `@ui.form.fn.*`, `@ui.table.fn.*`, `@ui.form.validate` | `@atscript/ui-fns/plugin`   | `@atscript/ui-fns`   |
| `@db.*`                                                | `@atscript/db/plugin`       | `@atscript/db`       |
| `@wf.*`                                                | `@atscript/moost-wf/plugin` | `@atscript/moost-wf` |

`ts()` always stays in the list. Without it the compiler writes nothing, and does not fail either.

The functions of the second row also need a call when the app starts, in the browser and on a server that renders pages: [Install the resolver](/forms/dynamic-fields#install-the-resolver).

## Vite

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), react()],
});
```

`unplugin-atscript` also has entries for webpack, Rollup, Rolldown and esbuild: [Set Up Your Bundler](https://atscript.dev/packages/typescript/build-setup).

## TypeScript

Vite compiles `.as` files as it serves and builds. TypeScript and your editor read files that [`asc`](https://atscript.dev/packages/typescript/cli) writes:

```bash
npx asc
```

It puts an `order.as.d.ts` next to each `order.as`, and one `atscript.d.ts` with the names of all annotations into `rootDir`. Run it when a type changes, and before the type check in CI.

**Include [`atscript.d.ts`](https://atscript.dev/packages/typescript/configuration#the-atscript-d-ts-file).** The `include` of your `tsconfig` has to cover it, or TypeScript does not know the annotations. Without `skipLibCheck` it then reports `Cannot find name 'AtscriptMetadata'`. With `rootDir: "src"` the file lies in `src`, which the Vite template includes.

TypeScript 6 and 7 both work.

## Styles without UnoCSS {#without-unocss}

Import the reset and the finished stylesheet once, where the app starts:

```tsx
// src/main.tsx
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
```

It has the default colors and icons, and there is nothing to build. Sizes, dark mode and Tailwind: [Pre-built CSS](/styling/prebuilt-css).

## Styles with UnoCSS {#unocss}

Take [UnoCSS](https://unocss.dev) when you want your own colors, radius or icons.

```bash
npm install -D unocss vunor
```

`vunor` is the [design system](https://vunor.atscript.dev/guide/what-is-vunor) behind the styles. Three files change:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  // UnoCSS reads your .tsx files by default. This adds .ts and .as.
  content: { pipeline: { include: [/\.(tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    palette: { colors: { primary: "#7c3aed" } },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), react(), UnoCSS()],
});
```

```tsx
// src/main.tsx
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
```

`asPresetVunor()` returns a list of presets, so pass it as it is. It looks for our components in your files and generates the styles of those that it finds: from a tag such as `<AsForm>`, from an import, or from a call such as `createDefaultTypes()`. You do not add `node_modules` to `content`.

::: warning A form without styles
If inputs show up unstyled, UnoCSS does not read the file that calls `createDefaultTypes()`. Check the `include` above.
:::

A server that renders pages needs the UnoCSS plugin in its build too. All options are in [Theme & Palette](/styling/theme). To find your colors on the screen and take them along as a file, use the [Theme Builder](/styling/theme#theme-builder).

## Language, numbers and dates

The built-in texts are English, and numbers and dates follow the browser. Name the language of the user around the app:

```tsx
import { AsLocaleProvider } from "@atscript/react-form";
import type { ReactNode } from "react";

export function Localized({ language, children }: { language: string; children: ReactNode }) {
  return <AsLocaleProvider locale={language}>{children}</AsLocaleProvider>;
}
```

Forms and tables follow it, and write numbers and dates as in the [country of the user](./i18n#country). The time zone of a table: [Language and time zone](/tables/cells#cell-locale). Translated texts: [Language & Translations](./i18n).

## Next steps

- [The `.as` File](./the-as-file): the annotations that the components read
- [What Stays the Same](./react-renders): the one rule to know before the second form
- [Forms](/forms/), [Tables](/tables/) and [Workflows](/workflows/)
- [A Server for Tables and Forms](./server)
- [Bundle Size](./bundle-optimization): what of all this reaches the browser, and how to [load each page when it is opened](./bundle-optimization#pages)
