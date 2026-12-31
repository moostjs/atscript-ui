---
description: Set up Atscript UI in a Vue 3 app - packages, the compiler of .as files, Vite, TypeScript, and styles with or without UnoCSS.
framework: vue
counterpart: /guide/installation-react
---

# Installation with Vue

What to set up in a Vue 3 app with Vite: the packages, the compiler of the `.as` files, and the styles. If you start from nothing, take the [Quick Start](./quick-start) first.

## Pick your packages

| You want           | Install                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Forms              | `@atscript/ui` `@atscript/ui-styles` `@atscript/vue-form`                                                                               |
| Tables             | the packages for forms, and `@atscript/vue-table`. For [saved views](/tables/server-presets) `@atscript/moost-ui-presets` on the server |
| Workflows          | the packages for forms, and `@atscript/vue-wf`. On the server `@atscript/moost-wf`                                                      |
| Sign-in components | the packages for forms, and `@atscript/vue-aooth`; `qrcode` for the QR code                                                             |
| Functions in types | `@atscript/ui-fns`, for `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate`                                                       |

Each app also needs the compiler and a CSS reset:

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/vue-form @unocss/reset
npm install -D @atscript/core @atscript/typescript unplugin-atscript
```

You install what your own files import. The packages that these need, such as [`reka-ui`](https://reka-ui.com), `vunor` and `@atscript/db-client`, are peer dependencies: npm and pnpm add them in the right version by themselves. When you import one of them too, add it to your `package.json`: for own filters or links to a table, for example, `@atscript/ui-table`.

All packages of Atscript UI are released together with one version number. Update them together.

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

## The `.as` compiler {#atscript-config}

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
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), vue()],
});
```

`unplugin-atscript` also has entries for webpack, Rollup, Rolldown and esbuild: [Set Up Your Bundler](https://atscript.dev/packages/typescript/build-setup).

## TypeScript

Vite compiles `.as` files as it serves and builds. TypeScript and your editor read files that [`asc`](https://atscript.dev/packages/typescript/cli) writes:

```bash
npx asc
```

It puts an `order.as.d.ts` next to each `order.as`, and one `atscript.d.ts` with the names of all annotations into `rootDir`. Run it when a type changes, and before the type check in CI.

- **Include [`atscript.d.ts`](https://atscript.dev/packages/typescript/configuration#the-atscript-d-ts-file).** The `include` of your `tsconfig` has to cover it, or TypeScript does not know the annotations. Without `skipLibCheck` it then reports `Cannot find name 'AtscriptMetadata'`. With `rootDir: "src"` the file lies in `src`, which the Vite template includes.
- **Use TypeScript 6.** The Vite template has it. A plain `npm install typescript` installs 7, with which Vue's tools do not work: `vue-tsc` does not start, and the build of a component whose props type comes from another file stops with "No fs option provided to `compileScript`".

## Styles without UnoCSS {#without-unocss}

Import the reset and the finished stylesheet once, where the app starts:

```ts
// src/main.ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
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
  // UnoCSS reads your .vue files by default. This adds .ts and .as.
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    palette: { colors: { primary: "#7c3aed" } },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

```ts
// vite.config.ts
import vue from "@vitejs/plugin-vue";
import UnoCSS from "unocss/vite";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), vue(), UnoCSS()],
});
```

```ts
// src/main.ts
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

`asPresetVunor()` returns a list of presets, so pass it as it is. It looks for our components in your files and generates the styles of those that it finds: from a tag such as `<AsForm>`, from an import, or from a call such as `createDefaultTypes()`. You do not add `node_modules` to `content`.

::: warning A form without styles
If inputs show up unstyled, UnoCSS does not read the file that calls `createDefaultTypes()`. Check the `include` above.
:::

A server that renders pages needs the UnoCSS plugin in its build too. All options are in [Theme & Palette](/styling/theme). To find your colors on the screen and take them along as a file, use the [Theme Builder](/styling/theme#theme-builder).

## Tags without imports {#asresolver}

`AsResolver()` finds our components by their tag, so a template can use `<AsForm>` without an import. It works with [`unplugin-vue-components`](https://github.com/unplugin/unplugin-vue-components):

```bash
npm install -D unplugin-vue-components
```

```ts
// vite.config.ts
import { AsResolver } from "@atscript/ui-styles/vite";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import Components from "unplugin-vue-components/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    atscript(),
    vue(),
    Components({ dts: "src/components.d.ts", resolvers: [AsResolver()] }),
  ],
});
```

It resolves the components that you write as tags, such as `<AsForm>`, `<AsTable>` or `<AsWfForm>` ([the list](/api/ui-styles)). Components that you pass in a map, such as `AsInput`, and functions such as `useAsForm` always need an import.

### The types of these tags {#components-d-ts}

The plugin writes the types of the tags into the file that `dts` names. From it TypeScript and your editor know their props. In `src` the `tsconfig` of the Vite template finds it.

- **Write it before the first `npm run build`.** This script of the template checks the types first, and only Vite writes the file. Run `npx vite build` once.
- **Commit the file**, so that the type check in CI has it. The dev server adds the tags of each page that you open, a build writes all.

Without the file every such tag takes any prop, and a function in a template such as `:row-status="(row) => …"` stops the type check: `Parameter 'row' implicitly has an 'any' type` (TS7006).

## Language, numbers and dates

The built-in texts are English, and numbers and dates follow the browser. Name the language of the user in the root component:

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";
import { ref } from "vue";
import OrderPage from "./order-page.vue";

const language = ref("de"); // from your settings
provideAsLocale(() => language.value);
</script>

<template>
  <OrderPage />
</template>
```

Forms and tables follow it, and write numbers and dates as in the [country of the user](./i18n#country). The time zone of a table: [Language and time zone](/tables/cells#cell-locale). Translated texts: [Language & Translations](./i18n).

## Next steps

- [The `.as` File](./the-as-file): the annotations that the components read
- [Forms](/forms/), [Tables](/tables/) and [Workflows](/workflows/)
- [A Server for Tables and Forms](./server)
- [Bundle Size](./bundle-optimization): what of all this reaches the browser, and how to [load each page when it is opened](./bundle-optimization#pages)
