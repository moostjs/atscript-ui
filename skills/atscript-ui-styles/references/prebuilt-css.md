Ship `@atscript/vue-*` components into an app that doesn't run UnoCSS — Tailwind / CSS-Modules / Sass projects, pure HTML demos, server-side rendered static pages.

## Contents

- [When to use](#when-to-use)
- [Subpaths](#subpaths)
- [The reset](#the-reset)
- [What the files hold](#what-the-files-hold)
- [Side-effect import](#side-effect-import)
- [Trade-offs vs UnoCSS path](#trade-offs-vs-unocss-path)
- [Plain HTML mount](#plain-html-mount)
- [Recipe — Vite with pre-built CSS only](#recipe--vite-with-pre-built-css-only)

## When to use

| Scenario                                                              | Pre-built CSS? | UnoCSS path? |
| --------------------------------------------------------------------- | -------------- | ------------ |
| New Vue 3 app, brand palette tuning required                          | no             | yes          |
| Existing Tailwind project, want to drop `@atscript/vue-form` in       | yes            | no           |
| Existing CSS-Modules / Sass project, no Tailwind / no UnoCSS          | yes            | no           |
| Storybook / pure HTML demo                                            | yes            | no           |
| You need `iconOverrides`, `excludeComponents`, or `palette` overrides | no             | yes          |

The pre-built path ships the default vunor palette baked into the CSS file. There is no variable to set for another palette: brand colors need the UnoCSS path.

## Subpaths

```typescript
import "@atscript/ui-styles/css"; // alias for /all
import "@atscript/ui-styles/css/all"; // form + table + wf + aooth + common
import "@atscript/ui-styles/css/form"; // form + common
import "@atscript/ui-styles/css/table"; // table + common
import "@atscript/ui-styles/css/wf"; // wf + common
import "@atscript/ui-styles/css/aooth"; // aooth + common
```

| Subpath      | Gzipped | Use                       |
| ------------ | ------- | ------------------------- |
| `/css/all`   | ~37 KB  | more than one package     |
| `/css/table` | ~34 KB  | tables only               |
| `/css/aooth` | ~14 KB  | the Aooth components only |
| `/css/wf`    | ~13 KB  | workflow forms only       |
| `/css/form`  | ~12 KB  | forms only                |

Import ONE: the files share rules and don't combine.

## The reset

Import a CSS reset first, `@unocss/reset/tailwind.css` (`pnpm add @unocss/reset`: CSS files only, no UnoCSS). Without one the lines between sections are missing and buttons get the browser's black border. Tailwind 3's Preflight does. Tailwind 4's colors borders like the text; add:

```css
@layer base {
  *,
  ::before,
  ::after {
    border-color: var(--un-default-border-color);
  }
}
```

## What the files hold

Only the classes our components render. A class that only the app's own markup names is missing and paints nothing:

- `c8-progress`, `c8-progress-fill`, `c8-progress-label`
- `as-status-badge`
- `as-page-*`
- `as-fpill`, `as-fpill-*`
- vunor classes and UnoCSS utilities (`c8-filled`, `scope-good`, `px-$m`)

These need the UnoCSS setup (`asPresetVunor()` + `allShortcuts`), which compiles what it finds in the app's templates. On the pre-built path write plain CSS for own markup.

## Side-effect import

The `/css/*` subpaths export NO JavaScript symbols. They're CSS files; importing them executes them as a side effect (the bundler injects the CSS into the output, the dev server serves them as part of the HMR graph):

```typescript
// main.ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";

import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

Order matters: import the CSS BEFORE component modules so the styles attach to the document before the first paint.

## Trade-offs vs UnoCSS path

| Aspect                                  | Pre-built CSS                                                         | UnoCSS path                                                 |
| --------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------- |
| Bundle size                             | Full safelist baked in — larger                                       | Extractor + safelist-prune — smaller, scales with usage     |
| Palette tuning                          | Not available                                                         | Build-time — pass `palette` to `asPresetVunor()`            |
| `iconOverrides`                         | Not available                                                         | Build-time — pass `iconOverrides`                           |
| `excludeComponents`                     | Not available                                                         | Build-time — drop unused defaults from safelist             |
| Adding new icons                        | Not via this package (use a separate `<style>` block or your own CSS) | Compose `@unocss/preset-icons` under a different prefix     |
| Own markup (`c8-progress`, …)           | Not included — [What the files hold](#what-the-files-hold)            | Compiled from the app's templates                           |
| Adding new shortcuts                    | Not via this package (write plain CSS by hand)                        | `mergeVunorShortcuts(allShortcuts, defineShortcuts({...}))` |
| Dark mode                               | A `.dark` class on `<html>` or any ancestor of the components         | The same                                                    |
| The framework + atscript still required | Yes                                                                   | Yes                                                         |

Pre-built CSS only replaces the build-time UnoCSS dependency.

## Plain HTML mount

The components need their framework and the `@atscript/*` runtime regardless of how you load the CSS. Minimal example:

```html
<!DOCTYPE html>
<html>
  <head>
    <title>atscript-ui static demo</title>
    <link rel="stylesheet" href="/node_modules/@unocss/reset/tailwind.css" />
    <link rel="stylesheet" href="/node_modules/@atscript/ui-styles/dist/css/all.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/main.ts"></script>
  </body>
</html>
```

```typescript
// main.ts
import { createApp, h } from "vue";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { MyType } from "./types/my-type.as";

const { def, formData } = createAsFormDef(MyType);

const types = createDefaultTypes();

createApp({ render: () => h(AsForm, { def, formData, types }) }).mount("#app");
```

You still bring atscript runtime + a Vite/Rollup/esbuild step to compile the `.vue` SFCs and resolve `@atscript/*`. The pre-built CSS path only removes the UnoCSS build dependency.

## Recipe — Vite with pre-built CSS only

```typescript
// vite.config.ts
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
});
```

```typescript
// main.ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all"; // CSS side-effect — before the components

import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

No `unocss/vite` plugin, no `unplugin-vue-components`, no `AsResolver()`. You import `<AsForm>`, `<AsTable>`, etc. explicitly:

```vue
<script setup lang="ts">
import { AsForm } from "@atscript/vue-form";
import { AsTable } from "@atscript/vue-table";
</script>
```

This is the simplest possible setup. Bundle size is fixed at the size of the `/css/*` file you imported (no extractor pruning), but you avoid the entire UnoCSS pipeline.
