---
description: One finished stylesheet for all forms and tables, without UnoCSS - how to import it, the CSS reset it needs, Tailwind, dark mode, and what is not in it.
---

# Pre-built CSS

One import gives all forms, tables and workflows their default look. You need no [UnoCSS](https://unocss.dev) and no config.

It fits when the default look is fine for you, or when your app has its own CSS and you want no second tool. The colors, the radius and the icons are fixed in it. To change them, take the [setup with UnoCSS](/guide/installation#unocss): the components stay the same. The [font of numbers](#numbers) you can change here too.

## Import it

```bash
npm install @atscript/ui-styles @unocss/reset
```

::: vue

```ts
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
import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
```

:::

Without a bundler, copy both files from `node_modules` and link them, the reset first. They are `@unocss/reset/tailwind.css` and `@atscript/ui-styles/dist/css/all.css`.

## The reset

The styles need a CSS reset. Without one, the lines between the sections of a form are missing, and buttons have the black border of the browser. [`@unocss/reset`](https://unocss.dev/guide/style-reset) has only CSS files in it and does not need UnoCSS.

**Tailwind 3** brings a reset, so you need no second one. **Tailwind 4** brings one too, but gives borders the color of the text. Set ours in your stylesheet:

```css
@layer base {
  *,
  ::before,
  ::after {
    border-color: var(--un-default-border-color);
  }
}
```

## The files

| Import                          | For                                 | Size, gzipped |
| ------------------------------- | ----------------------------------- | ------------- |
| `@atscript/ui-styles/css/all`   | everything                          | about 60 KB   |
| `@atscript/ui-styles/css/form`  | an app with forms only              | about 15 KB   |
| `@atscript/ui-styles/css/table` | an app with tables only             | about 55 KB   |
| `@atscript/ui-styles/css/wf`    | an app with workflows only          | about 15 KB   |
| `@atscript/ui-styles/css/aooth` | an app with sign-in components only | about 15 KB   |

::: warning Take one file, not two
Each file is complete and has the common rules in it. For forms and tables together, take `all`.
:::

UnoCSS leaves out the components that your app does not name. For a table with filters that is about a quarter less. The main reason to take it is the theme, not the size.

## What the files hold

They have the classes that our components use, and nothing else. For your own markup, write plain CSS. These need UnoCSS:

- the classes on [Styles for Your Own Markup](/styling/own-markup), such as `as-page-header`, `as-fpill` and `c8-progress`
- [classes of Vunor](https://vunor.atscript.dev/reference/classes) and utilities of UnoCSS, such as `c8-filled` or `px-$m`
- icons that our components do not show

## The font of numbers {#numbers}

The components take the font of your page. For numbers and amounts, one variable sets another one, such as a font where all characters are equally wide:

```css
/* src/app.css, imported where the app starts */
:root {
  --as-digits-font: ui-monospace, Menlo, Consolas, monospace;
}
```

It reaches [all numbers](/styling/shortcuts#numbers): tables, totals, key figures, charts and number fields.

## Dark mode

The rules for dark are in the files. Set the class `dark` on `<html>`, or on any element around the components:

```html
<html class="dark"></html>
```

The class darkens our components, not your page. Set the background and the text of the page yourself, and `color-scheme` for what the browser draws, such as scrollbars and plain inputs:

```css
/* src/app.css, imported where the app starts */
.dark {
  color-scheme: dark;
}

.dark body {
  background: #1a1b1c;
  color: white;
}
```

A button that switches it, and the choice of the system: [Dark mode](/styling/theme#dark-mode).

## Next steps

- [Touch Screens](/styling/touch): larger controls with one CSS rule
- [Installation](/guide/installation#unocss): the setup with UnoCSS
- [Replace Parts of a Table](/tables/customization), and [of a form](/forms/customization)
