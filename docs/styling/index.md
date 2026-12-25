---
description: Two ways to style Atscript UI - a finished stylesheet, or UnoCSS with your own colors, icons and shapes - and which page changes what.
---

# Styling

Forms, tables and workflows come with one common look, in light and dark. The components have class names such as `as-form` or `as-field-label`, the same in Vue and React, and the package `@atscript/ui-styles` has the CSS for them.

## Two ways

|                        | [Finished stylesheet](/styling/prebuilt-css)        | [UnoCSS](https://unocss.dev)                             |
| ---------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| Set up                 | one import                                          | [a plugin and a config file](/guide/installation#unocss) |
| Your colors and radius | no                                                  | yes                                                      |
| Your icons             | no                                                  | yes                                                      |
| Take it when           | the default look is fine, or you want no more tools | the app has a design of its own                          |

Both give the same look, and you can change from one to the other later: the components stay as they are.

## Your brand color

With UnoCSS, one line changes all buttons, links, focus rings and selected rows:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    palette: { colors: { primary: "#7c3aed" } },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

::: tip Find your theme on the screen
In the [**Theme Builder**](https://vunor.atscript.dev/theme-builder) you change colors, corners and sizes, see them at once on buttons, fields and a small app, in light and dark, and take the result along as a file. [How it gets into your config](/styling/theme#theme-builder)
:::

The styles are built on [Vunor](https://vunor.atscript.dev/guide/what-is-vunor), a theme for UnoCSS. You can use [its classes](/styling/own-markup) in your own pages too.

Fonts are yours: the components take the font of the page around them.

## What each page covers

- [Theme & Palette](/styling/theme): colors, radius, sizes, the Theme Builder and dark mode
- [Touch Screens](/styling/touch): controls that are large enough for a finger
- [Change the Style of a Part](/styling/shortcuts): the title of a form, the mark of a required field, a hover
- [Styles for Your Own Markup](/styling/own-markup): match your own parts to ours
- [Icons](/styling/icons): replace one, or add your own
- [Pre-built CSS](/styling/prebuilt-css): the finished stylesheet

For other markup than ours, see what you can replace [in a form](/forms/customization) and [in a table](/tables/customization).
