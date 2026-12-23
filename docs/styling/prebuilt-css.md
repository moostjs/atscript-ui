# Pre-built CSS

For apps that don't run UnoCSS, `@atscript/ui-styles` ships pre-baked stylesheets. Import one after a [CSS reset](#the-reset), and `<AsForm>` / `<AsTable>` / `<AsWfForm>` paint correctly. No build step on your side, no UnoCSS in your dep tree.

## When to use it

- You're embedding atscript-ui into an existing app that already uses Tailwind / Bootstrap / handwritten CSS / another design system, and you don't want UnoCSS fighting with it.
- You're shipping a quick prototype or admin tool where you don't care about brand-color customization.
- You're not using a bundler at all (CDN-style integration).

If none of the above apply, go with the [UnoCSS path](/styling/installation) — it gives you theming, dynamic icon overrides, and an automatic safelist.

## Trade-offs

The pre-built bundles are sealed at our publish time. You give up:

- **Theming.** `baseRadius`, palette overrides, `iconOverrides`, and `excludeComponents` all happen at preset registration time. The pre-built CSS is generated against the library's default theme — your brand color can't propagate.
- **Auto-safelist.** The bundle ships every class for every default component, whether you use it or not. Bundle is larger by design.
- **Classes for your own markup.** Only what our components use is in the files — see [What the files hold](#what-the-files-hold).
- **Per-component splitting.** You can split by package (`form` / `table` / `wf` / `aooth`) but not by component.

In return: zero build-time integration. You can paste the stylesheet `<link>` into a static HTML page and it just works.

## Subpath imports

The package exposes five CSS subpaths:

| Subpath                         | Contents                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `@atscript/ui-styles/css/all`   | The classes of all our components — pick this if you use more than one package. |
| `@atscript/ui-styles/css/form`  | The classes of the form components.                                             |
| `@atscript/ui-styles/css/table` | The classes of the table components.                                            |
| `@atscript/ui-styles/css/wf`    | The classes of the workflow components.                                         |
| `@atscript/ui-styles/css/aooth` | The classes of the Aooth components.                                            |

The per-package bundles are **independently complete** — each one ships its own copy of the shared rules so it stands alone. That means they overlap on shared rules: **don't combine `form.css` + `table.css`** in the same app, use `all.css` instead.

## What the files hold

The files have the classes our components use, and the CSS variables behind them. A class that only your own markup names is not in them:

| Class                                                                   | What it is for                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `c8-progress`, `c8-progress-fill`, `c8-progress-label`                  | A [button that fills up](/styling/shortcuts#progress-button-—-c8-progress). |
| `as-status-badge`                                                       | A coloured pill in a [table cell](/tables/custom-cells).                    |
| `as-page-*`                                                             | The header, toolbar and search box of a page around a table.                |
| `as-fpill`, `as-fpill-*`                                                | A filter drawn as a pill.                                                   |
| Vunor classes and UnoCSS utilities (`c8-filled`, `scope-good`, `px-$m`) | Everything else in your templates.                                          |

They need the [UnoCSS setup](/styling/installation), which reads your templates and writes the CSS of the classes it finds there. With the pre-built files, write plain CSS for your own markup.

## Vite / webpack / Rollup

Import a CSS reset and the stylesheet once, at your app entry:

::: vue

```typescript
// src/main.ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";

import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

:::

::: react

```tsx
// src/main.tsx
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { createRoot } from "react-dom/client";
import { App } from "./app";

createRoot(document.getElementById("root")!).render(<App />);
```

:::

### The reset

The styles build on a CSS reset. Without one the lines between the sections of a form are missing, and buttons have the black border of the browser. `@unocss/reset` is a package with nothing but CSS files, and needs no UnoCSS:

```bash
pnpm add @unocss/reset
```

An app with Tailwind 3 has a reset already (Preflight). The one of Tailwind 4 gives borders the color of the text; set ours in your stylesheet:

```css
@layer base {
  *,
  ::before,
  ::after {
    border-color: var(--un-default-border-color);
  }
}
```

### One package only

For finer-grained loading, e.g. a forms-only product:

```typescript
import "@atscript/ui-styles/css/form";
```

## HTML `<link>`

For non-bundled setups, copy the stylesheet and the reset (`@unocss/reset/tailwind.css`) from `node_modules` into your `public/` dir (or serve it from a CDN) and link them:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="/reset.css" />
    <link rel="stylesheet" href="/atscript-ui.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/main.js"></script>
  </body>
</html>
```

::: vue

A minimal Vue mount looks identical to the UnoCSS path — the only thing that changes is the CSS source:

```typescript
// main.ts
import { createApp, h } from "vue";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { User } from "./types/user.as";

const { def, formData } = createAsFormDef(User);

const types = createDefaultTypes();

createApp({ render: () => h(AsForm, { def, formData, types }) }).mount("#app");
```

:::

## Colors

The colors are fixed in the pre-built files: there are no variables to set for another palette. For the colors of your brand, build the styles with UnoCSS, where they are options of the preset — see [Theme & Palette](/styling/theme).

## Dark mode

The pre-built CSS includes the dark-mode rules of every class it has. Add a `.dark` class to `<html>` (or any ancestor of the components) and the tree switches:

```html
<html class="dark">
  ...
</html>
```

Wire the toggle however your app does state. The shortcut tree already includes the `dark:` variants — no extra config required.

## Bundle size

Rough numbers for the published bundles (post-gzip, varies by version):

- `css/all` — ~37 KB.
- `css/form` — ~12 KB.
- `css/table` — ~34 KB.
- `css/wf` — ~13 KB.
- `css/aooth` — ~14 KB.

Compare this against an equivalent UnoCSS-generated bundle, which typically lands around 12–18 KB because the extractor strips unused classes. The pre-built path costs you bundle size for the convenience of skipping the build.

## Next steps

- [Installation](/styling/installation) — the UnoCSS path, recommended when you want theming.
- [Theme & Palette](/styling/theme) — what theming buys you over the pre-built bundle.
