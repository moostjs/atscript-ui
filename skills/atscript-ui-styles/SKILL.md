---
name: atscript-ui-styles
description: >-
  Look of Atscript UI forms, tables and workflows (Vue and React) with
  `@atscript/ui-styles`: the pre-built stylesheets
  `@atscript/ui-styles/css/{all,form,table,wf,aooth}` and the CSS reset, or
  UnoCSS with `asPresetVunor()` + `allShortcuts` in `uno.config.ts`. Use for
  brand colors, `palette`, `baseRadius`, `fingertip`, dark mode, touch sizes
  (`--v-fingertip-*`, `pointer: coarse`), icons (`i-as-*`, `iconOverrides`,
  `bakedIcons`, `presetIcons`, `createIconsLoader`), changing an `as-*` class
  (`mergeVunorShortcuts`, `defineShortcuts`, `replaceShortcut`, `whenHover`),
  styles for own markup (`as-status-badge`, `as-page-*`, `c8-progress`),
  inputs that show up unstyled, `content.pipeline.include`, Tailwind next to
  Atscript UI, `AsResolver`. Out of scope: other markup or components (use
  `atscript-ui-forms` / `atscript-ui-tables`), Vunor itself (use `vunor`).
---

# atscript-ui-styles

The components have the same `as-*` classes in Vue and React. Two ways to give them a look; both look the same, and changing later touches no component:

|                                          | Pre-built stylesheet | UnoCSS            |
| ---------------------------------------- | -------------------- | ----------------- |
| Set up                                   | one import           | plugin and config |
| Own colors, radius, icons, single styles | no                   | yes               |
| Dark mode, touch sizes                   | yes                  | yes               |

## Pre-built stylesheet

```ts
// where the app starts, in this order
import "@unocss/reset/tailwind.css"; // npm i @unocss/reset: CSS only, no UnoCSS
import "@atscript/ui-styles/css/all";
```

Details, Tailwind, smaller files: [prebuilt-css.md](references/prebuilt-css.md).

## UnoCSS

```bash
npm install @atscript/ui-styles @unocss/reset
npm install -D unocss vunor
```

```ts
// uno.config.ts, the same for Vue and React
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  // UnoCSS reads no .ts files by default; .as for icons named in types
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    palette: { colors: { primary: "#7c3aed" } },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

In `vite.config.ts` add `UnoCSS()` of `unocss/vite` to the plugins, and import `virtual:uno.css` in place of the stylesheet:

```ts
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
```

A server build that renders pages needs the plugin too.

## Rules

| #   | Rule                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`content.pipeline.include` covers every file that names components**, the `.ts` file with `createDefaultTypes()` too. Without it inputs have no styles. `content.filesystem` does not help: its files go through the same filter. Not needed: `node_modules`. |
| 2   | **`presets` alone gives no styles**: they come with `shortcuts: [vunorShortcuts(allShortcuts)]`. `asPresetVunor()` returns a list; pass it as it is, or spread it next to other presets.                                                                        |
| 3   | **A CSS reset comes before the styles, both ways.** Without it lines between sections are missing and buttons have the black border of the browser.                                                                                                             |
| 4   | **Only one icon preset in a config.** `asPresetVunor()` has one: a second `presetIcons()` generates nothing. See [icons.md](references/icons.md).                                                                                                               |
| 5   | **`palette.colors` and `fingertip` merge by name; every other option replaces its default.**                                                                                                                                                                    |
| 6   | **Change a style by its key, last in the merge, with `!` where it has to win**: [shortcuts.md](references/shortcuts.md).                                                                                                                                        |
| 7   | Dark mode is the class `dark` on `<html>` or any element around the components. You set it yourself.                                                                                                                                                            |
| 8   | Import from `@atscript/ui-styles` in config files only, never in the browser.                                                                                                                                                                                   |
| 9   | Fonts are yours: the components take the font of the page.                                                                                                                                                                                                      |
| 10  | Own markup gets classes of the page (`class` / `className`), with UnoCSS in the look of ours: [shortcuts.md](references/shortcuts.md#own-markup).                                                                                                               |

## Task → file

| Task                                                                                                           | Read                                                                               |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Brand color, radius, tinted surfaces, dark mode, sizes for touch                                               | [theming.md](references/theming.md)                                                |
| Replace or add an icon, a whole collection, an icon in an `.as` file                                           | [icons.md](references/icons.md)                                                    |
| Another title weight, no star at required fields, another hover; badges, page header, buttons in the same look | [shortcuts.md](references/shortcuts.md)                                            |
| No UnoCSS, Tailwind, size of the files                                                                         | [prebuilt-css.md](references/prebuilt-css.md)                                      |
| Less CSS: `excludeComponents`                                                                                  | [bundle-optimization.md](../atscript-ui/references/bundle-optimization.md)         |
| Vue tags without imports: `AsResolver()`                                                                       | [getting-started.md](../atscript-ui/references/getting-started.md#vite)            |
| The bar at the side of a changed field                                                                         | [form-change-tracking.md](../atscript-ui-forms/references/form-change-tracking.md) |

Docs: https://ui.atscript.dev/styling/. Theme engine: https://vunor.atscript.dev, skill `vunor` (`npx skills add mav-rik/vunor`).
