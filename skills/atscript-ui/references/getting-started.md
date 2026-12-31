# Install and configure

Vue 3 and React 19 with Vite. Next.js: [react.md](react.md#nextjs-app-router). `<fw>` below is `vue` or `react`.

## Packages

| You want                                               | Install                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Every app                                              | `npm i @atscript/ui @atscript/ui-styles @unocss/reset` and `npm i -D @atscript/core @atscript/typescript unplugin-atscript` |
| Forms                                                  | `@atscript/<fw>-form`                                                                                                       |
| Tables                                                 | `@atscript/<fw>-form` `@atscript/<fw>-table`                                                                                |
| Workflows                                              | `@atscript/<fw>-form` `@atscript/<fw>-wf`; on the server `@atscript/moost-wf`                                               |
| Sign-in fields                                         | `@atscript/<fw>-form` `@atscript/<fw>-aooth`; `qrcode` for `AsQrCode`                                                       |
| `@ui.form.fn.*`, `@ui.table.fn.*`, `@ui.form.validate` | `@atscript/ui-fns`                                                                                                          |
| Saved views of tables on the server                    | `@atscript/moost-ui-presets`                                                                                                |
| Colors, radius, icons of your own                      | `npm i -D unocss vunor`                                                                                                     |

- Install what your own files import. The rest (`reka-ui`, `vunor`, `@atscript/db-client`, …) are peers that npm and pnpm add by themselves. Add one to `package.json` only when you import it.
- All `@atscript/*-form/-table/-wf/-aooth`, `ui*` and `moost-wf` packages have one version number: raise them together.
- Needed, or newer: Atscript 0.2.68 (`@atscript/core`, `@atscript/typescript`, `unplugin-atscript`), Atscript DB 0.1.267 (`@atscript/db*`, `@atscript/moost-db`), Moost 0.7.47, Wooks 0.8.35. **An app with Aooth takes Aooth 0.2.101 or newer together with Atscript DB 0.1.267 or newer**: never raise one alone.
- React: `vue` in the lockfile is right (reactivity of the form state). Don't import, add or remove it. There must be one copy (`npm ls vue`), else fields stop following each other.

## Compiler

```js
// atscript.config.js, next to package.json (.mjs without "type": "module")
import dbPlugin from "@atscript/db/plugin"; // @db.*
import wfPlugin from "@atscript/moost-wf/plugin"; // @wf.*
import ts from "@atscript/typescript";
import uiFnsPlugin from "@atscript/ui-fns/plugin"; // @ui.form.fn.*, @ui.table.fn.*, @ui.form.validate
import uiPlugin from "@atscript/ui/plugin"; // @ui.*

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin(), uiFnsPlugin(), dbPlugin(), wfPlugin()],
};
```

Name only the plugins whose annotations you use, and install their packages. An annotation that no plugin declares is refused. `ts()` always stays: without it nothing is written, with exit code 0.

`npx asc` writes `order.as.d.ts` next to each `order.as` and one `atscript.d.ts` into `rootDir`. Run it after each change of a type and before the type check in CI.

## Vite

```ts
// vite.config.ts: with React `react()` of "@vitejs/plugin-react" in place of `vue()`
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [atscript(), vue()] });
```

`unplugin-atscript` has entries for `webpack`, `rollup`, `rolldown` and `esbuild` too.

Vue only, tags without imports: `npm i -D unplugin-vue-components`, then `Components({ dts: "src/components.d.ts", resolvers: [AsResolver()] })` with `AsResolver` from `@atscript/ui-styles/vite`. It finds `AsForm`, `AsField`, `AsFieldScope`, `AsIterator`, `AsCollapsible`, `AsTableRoot`, `AsTable`, `AsWindowTable`, `AsAnalyticalTable`, `AsKpis`, `AsChart`, `AsFilters`, `AsTableActions`, `AsPresetPicker`, `AsExportButton`, `AsQuickView`, `AsFacts`, `AsStatusBadge`, `AsWfForm`, `AsConsentArray`, `AsPasswordRules`, `AsQrCode`, `AsCopy`, `AsSsoProviders`, `AsPasskey`. Everything else, such as `AsInput` or `useAsForm`, needs an import.

The plugin writes the types of these tags into the file in `dts`. **Keep it in `src`**, where the `tsconfig` of the Vite template finds it (the default is next to `package.json`, outside of `include`), and commit it. `npm run build` of the template checks the types before Vite writes the file, so run `npx vite build` once before.

## Styles and start

```ts
// src/main.ts; React: the same imports in src/main.tsx
import { installDynamicResolver } from "@atscript/ui-fns"; // only with functions in types
import "@unocss/reset/tailwind.css"; // required, first
import "@atscript/ui-styles/css/all"; // finished stylesheet; with UnoCSS: "virtual:uno.css"
import { createApp } from "vue";
import App from "./App.vue";

installDynamicResolver();
createApp(App).mount("#app");
```

UnoCSS set-up (own colors, icons): [atscript-ui-styles](../../atscript-ui-styles/SKILL.md).

## TypeScript

| Rule                                                                                                                                                                                | Else                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `include` of the `tsconfig` covers `atscript.d.ts` (in `rootDir`)                                                                                                                   | annotations have no types; without `skipLibCheck`: `Cannot find name 'AtscriptMetadata'` |
| Vue: TypeScript 6 or 5.9, not 7                                                                                                                                                     | `vue-tsc` does not start; "No fs option provided to `compileScript`"                     |
| React: 6 or 7                                                                                                                                                                       |                                                                                          |
| Server files with decorators (Moost): `experimentalDecorators`, `emitDecoratorMetadata`; `erasableSyntaxOnly: false` for `constructor(private x: X)` (the Vite template has `true`) | no metadata; TS1294                                                                      |

## Language, numbers, dates

Built-in texts are English, numbers and dates follow the browser. Name the locale once, in the root component:

- Vue: `provideAsLocale(() => language.value)` of `@atscript/vue-form`; React: `<AsLocaleProvider locale={language}>` of `@atscript/react-form` around the app.
- It is for forms and tables. The app gives the words, the browser the country: `de` with a browser in `de-CH` writes `1’234.50`. A locale with a country (`en-US`) counts for everybody. `formatLocaleOf(locale)` of `@atscript/ui` gives the locale for `Intl` in your own texts.
- A time zone for tables, or another locale for them alone (taken as it is, without the country of the user): Vue `provideCellLocale(() => ({ timeZone, locale }))` of `@atscript/vue-table`, React `<AsCellLocaleProvider locale timeZone>` of `@atscript/react-table`.

Translations: [i18n.md](i18n.md).

## When it does not work

| Symptom                                                              | Cause                                                                                                                                              |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| "No component for type …" in place of an input                       | `types` is missing, or a map of your own lacks this type: `createDefaultTypes()` has all                                                           |
| Inputs without styles                                                | with UnoCSS: `content.pipeline.include` misses the `.ts` file that calls `createDefaultTypes()`. Else: the stylesheet or the reset is not imported |
| Hidden fields show, computed values stay empty, own rules do not run | `installDynamicResolver()` was not called before the first form                                                                                    |
| A field for a reference is a plain input                             | the other type has no `@db.http.path`                                                                                                              |
| TS7006 in a template, such as `:row-status="(row) => …"`             | `src/components.d.ts` is missing: [Vite](#vite)                                                                                                    |
| TypeScript does not know a new field                                 | run `npx asc`                                                                                                                                      |
| A native database driver breaks a server build                       | `ssr: { external: ["better-sqlite3"] }` in the Vite config                                                                                         |
