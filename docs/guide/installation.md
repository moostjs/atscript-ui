---
outline: deep
framework: vue
counterpart: /guide/installation-react
---

# Installation with Vue

A full reference for wiring atscript-ui into a Vue 3 + Vite project. The [Quick Start](./quick-start) gets you running in ten minutes; this page covers every knob.

## Pick your packages

You only need the packages whose components you actually render.

| Use case                       | Install                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Forms only                     | `@atscript/ui` `@atscript/ui-styles` `@atscript/vue-form`                                            |
| Forms + tables                 | `@atscript/ui` `@atscript/ui-table` `@atscript/ui-styles` `@atscript/vue-form` `@atscript/vue-table` |
| Forms + tables + workflows     | + `@atscript/vue-wf` on the client, `@atscript/moost-wf` on the server                               |
| Server-side preset persistence | + `@atscript/moost-ui-presets` on the server                                                         |
| Dynamic annotations            | + `@atscript/ui-fns` (opt-in: enables `@ui.form.fn.*` and `@ui.form.validate`)                       |

Every flavour also wants `vunor` (the internal shortcuts engine atscript-ui composes against) and `@atscript/db-client`, a table app `@uniqu/core` too, and `unocss`, `@unocss/reset`, `unplugin-atscript`, `unplugin-vue-components`, and `@atscript/typescript` as dev deps:

```bash
pnpm add vunor @atscript/db-client
pnpm add @uniqu/core   # with @atscript/ui-table / @atscript/vue-table
pnpm add -D unocss @unocss/reset unplugin-atscript unplugin-vue-components @atscript/typescript
```

### TypeScript 6

Install TypeScript 6 (`pnpm add -D typescript@6`); 5.9 works too. Vue does not work with TypeScript 7 yet, in
any Vue app: `vue-tsc` does not start, and Vue's compiler cannot read a props type from another file, as in
`defineProps<TAsComponentProps<string>>()` of a [custom component](/forms/custom-components). The build then stops
with "No fs option provided to `compileScript`". Without a version, npm and pnpm install 7.

### Ecosystem versions

The packages peer on the ecosystem release they were built against. The current peer ranges:

| Peer                                                                                                           | Range                |
| -------------------------------------------------------------------------------------------------------------- | -------------------- |
| `@atscript/core`, `@atscript/typescript` (and `unplugin-atscript`)                                             | `^0.2.56`            |
| `@atscript/db`, `@atscript/db-client`, `@atscript/moost-db`                                                    | `^0.1.247`           |
| `@uniqu/core` (`@atscript/ui-table`, `@atscript/ui-core`, `@atscript/vue-table`, `@atscript/moost-ui-presets`) | `^0.6.1`             |
| `moost`, `@moostjs/event-http`, `@moostjs/event-wf` (server packages)                                          | `^0.7.32`            |
| `@wooksjs/event-core`, `@wooksjs/event-wf` (`@atscript/moost-wf`)                                              | `^0.8.25`            |
| `vunor` (`@atscript/ui-styles`)                                                                                | `^0.5.7 \|\| ^0.6.0` |

The packages whose classes and types pass between your app and atscript-ui
are peers, so the app and the packages share one copy: `@atscript/db-client`
(a client, a `ClientFactory`, the meta store; a peer of `@atscript/ui`) and
`@uniqu/core` (the query and filter types of `@atscript/ui-table` and
`@atscript/vue-table`). pnpm and npm 7+ install a missing peer for you.
The internal helpers are ordinary dependencies, installed and upgraded with
the package that needs them:
`@atscript/ui-core` (of every `@atscript/vue-*` package),
`@atscript/ui-fns` (of `@atscript/vue-form` and `@atscript/vue-aooth`) and
`@uniqu/url` (of `@atscript/ui-table`). Keep
`@atscript/ui-fns` in your own dependencies only when you import it
(`installDynamicResolver()`, `@atscript/ui-fns/plugin`), and then on the same
version as `@atscript/vue-form`. `@atscript/vue-form` lists
`@atscript/typescript` as a peer, the package your generated `.as` types come
from.

## Vite configuration

The Vite config has four moving pieces:

1. **`unplugin-atscript/vite`** — compiles `.as` files (`.as.d.ts` + `.as.js`).
2. **`unocss/vite`** — runs the atscript-ui UnoCSS preset.
3. **`@vitejs/plugin-vue`** — the usual Vue plugin.
4. **`unplugin-vue-components/vite`** with `AsResolver()` — auto-imports `<AsForm>`, `<AsTable>`, etc.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default defineConfig({
  plugins: [atscript(), UnoCSS(), vue(), Components({ resolvers: [AsResolver()] })],
});
```

::: warning SSR + native deps
If you SSR a moost-db / moost-wf server with native database drivers, mark them external. Example:

```ts
ssr: {
  external: ["@atscript/db", "@atscript/db-sqlite", "better-sqlite3"];
}
```

:::

## UnoCSS configuration

`asPresetVunor()` returns a `Preset[]` you pass straight to `presets:`. **Do not wrap it in a second array** — UnoCSS will flatten silently and you'll get inconsistent class output.

```ts
// uno.config.ts
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: {
    filesystem: ["src/**/*.{vue,ts,tsx}"],
  },
  presets: asPresetVunor({
    // The full vunor presetVunor() theme is accepted flat here. Omitted
    // fields fall back to atscript-ui's baked defaults. See
    // /styling/theme for the full option list.
    baseRadius: "8px",
    palette: { colors: { primary: "#a855f7" } }, // keeps grey/neutral/error defaults
    // fingertip: { m: "36px" },
    // Drop classes for defaults you've swapped out (post-match exclusion)
    excludeComponents: ["as-filter-dialog"],
    // Override one of the baked icons by name
    iconOverrides: {
      search: '<svg viewBox="0 0 24 24"><path d="..." fill="currentColor"/></svg>',
    },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

What the preset does:

- Registers the vunor shortcuts engine atscript-ui depends on internally (scopes, layers, surfaces, `c8-*` clickables, `i8-*` inputs, fingertip-\* heights, spacing tokens `$xxs..$xxl`).
- Registers the `as-*` shortcut tree from `@atscript/ui-styles` (every component's styles live here, not in `.vue` templates).
- Registers a custom extractor that scans your sources for `<AsForm>`-style tags, imports from `@atscript/vue-form` / `vue-table` / `vue-wf` / `vue-aooth`, and `createDefaultTypes()`-style calls, and pulls in the matching pre-computed class lists. **You don't have to add `node_modules` to `content.filesystem`.**
- Bakes in an icon set under the `as` collection (`i-as-search`, `i-as-close`, `i-as-loading`, …).

For theme tuning, per-component safelist control, and pre-built CSS see [Styling](/styling/).

## `AsResolver` — auto-imports

`AsResolver()` from `@atscript/ui-styles/vite` plugs into `unplugin-vue-components` and routes every Tier-1 atscript-ui component to its per-component subpath.

```ts
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

Components({ resolvers: [AsResolver()] });
```

What auto-resolves:

| Auto-imported (Tier 1)                                                                                                                               | NOT auto-imported (Tier 2)                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `<AsForm>` `<AsField>` `<AsIterator>` `<AsTable>` `<AsTableRoot>` `<AsWindowTable>` `<AsTableActions>` `<AsFilters>` `<AsPresetPicker>` `<AsWfForm>` | Default field components (`AsInput`, `AsSelect`, `AsCheckbox`, …), default cells, default dialogs |

Tier-2 defaults are swap targets you compose through `:types` / `:components` prop maps, not template tags — so the resolver intentionally skips them. Composables (`useAsForm`, `useTable`, `useWfForm`) are not components and always need an explicit import. See [Styling: AsResolver](/styling/installation#vite-config-ts) for the full pattern.

## Atscript config

Create `atscript.config.js` (or `.ts`) at the project root so `asc` and `unplugin-atscript` can resolve the right plugins:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [ts(), uiPlugin(), uiFnsPlugin()],
};
```

If you use atscript-db tables or workflow forms, add their plugins (`@atscript/db` and `@atscript/moost-wf` must be installed):

```js
import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()],
};
```

Each plugin teaches the compiler about its annotation namespace (`@ui.*`, `@db.*`, `@wf.*`, `@ui.form.fn.*` and `@ui.table.fn.*`). Skip a plugin and the compiler will reject those annotations as unknown. Keep `ts()` in the list: without it `asc` writes no file, and says nothing about it. The full atscript-config reference is at [atscript.dev/packages/typescript](https://atscript.dev/packages/typescript).

The bundler compiles the files as it serves and builds. For the types, run `npx asc`: it writes a `.as.d.ts`
next to each `.as` file. Keep `"skipLibCheck": true` in the
`tsconfig.json`, as the Vite templates have it: the types of `@atscript/db`, which come with
`@atscript/db-client`, use some of Node.js, which the project of a browser app does not have.

## Dynamic resolver (opt-in)

`@atscript/ui-fns` enables two things on top of static annotations:

- **`@ui.form.fn.*` and `@ui.table.fn.*`** — a function string in place of a fixed value, computed anew as the data changes: "this field is hidden while `kind` is `'guest'`", "this cell is red when the invoice is late". See [Dynamic Fields](/forms/dynamic-fields).
- **`@ui.form.validate`** — cross-field validators expressed as function-strings; run after per-field `@expect.*` checks.

Activate by calling it once at startup — under SSR in both the client and the server entry ([why](/forms/dynamic-fields#install-the-resolver)):

```ts
import { installDynamicResolver } from "@atscript/ui-fns";
installDynamicResolver();
```

::: warning Security
Both features compile annotation strings into runtime functions via `new Function`. Only enable on builds where every `.as` file is trusted (i.e. your own source tree, vetted dependencies). Do not feed user-authored schemas through the dynamic resolver without sandboxing.
:::

Skip it entirely — don't install the package, don't call the function — if you only use static annotations. The static resolver in `@atscript/ui` handles `@meta.*`, `@expect.*`, and literal-valued `@ui.*` without any runtime compilation.

## Locale providers (optional)

The components ship with English texts for their built-in affordances ("Add item", "Clear filters", "Yes" / "No", workflow error messages). Provide the user's locale at the root of your app:

```vue fragment
<!-- App.vue -->
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";
import { provideCellLocale } from "@atscript/vue-table";

// Built-in texts + form number/date formatting
provideAsLocale(() => prefs.value.language);
// Table cells: language + time zone
provideCellLocale(() => ({ language: prefs.value.language, timezone: prefs.value.timezone }));
</script>
```

Translating the texts: [Language & Translations](/guide/i18n). Number, currency and date formatting are covered in [Forms: Locale](/forms/locale).

## Pre-built CSS without UnoCSS

If your app doesn't run UnoCSS at all, import a CSS reset and a pre-baked stylesheet at the entry:

```ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
```

Per-package files (`form.css`, `table.css`, `wf.css`) exist too but **don't combine them** — they overlap on shared shortcuts. Use `all.css` for any multi-package consumer. The pre-built CSS uses the default theme + default icons; for theme tuning or icon overrides, switch back to the UnoCSS path. Full details at [Styling: Pre-built CSS](/styling/prebuilt-css).

## What's next

- [The `.as` file](./the-as-file) — annotation families you'll use here.
- [Forms](/forms/) — components, validation, custom field types.
- [Tables](/tables/) — query function, filtering, sorters, presets.
- [Styling](/styling/) — theme, icons, pre-built CSS, shortcut tree.
