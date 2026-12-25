---
description: Set the colors, the radius and the size of controls for all forms and tables in one place, tint the surfaces, and turn on dark mode.
---

# Theme & Palette

The options of `asPresetVunor()` in `uno.config.ts` set the look of all components at once. This page needs the [setup with UnoCSS](/guide/installation#unocss). The [pre-built stylesheet](/styling/prebuilt-css) has fixed colors, and only [dark mode](#dark-mode) works there too.

## Set your colors {#brand-palette-swap}

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    baseRadius: "8px",
    palette: {
      colors: {
        primary: "#7c3aed",
        error: "#e11d48",
      },
    },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

You give one color for each role, and the lighter and darker shades are [made from it](https://vunor.atscript.dev/guide/theme-settings#shades):

| Color     | Default   | Where you see it                                                                                    |
| --------- | --------- | --------------------------------------------------------------------------------------------------- |
| `primary` | `#2563eb` | submit buttons, focus rings, links, selected rows; a trace of it in inputs, menus and table headers |
| `neutral` | `#475569` | the background of dialogs, and the text in them                                                     |
| `grey`    | `#64748b` | borders                                                                                             |
| `error`   | `#dc2626` | errors, and the mark of a required field                                                            |

A color that you leave out keeps its default. [More roles](https://vunor.atscript.dev/guide/colors), such as `good` and `warn`, are there for your own markup.

## Options

All options of [Vunor](https://vunor.atscript.dev/guide/theme-settings) work here. These are used most:

| Option              | Default                                                              | What it changes                                                                                                |
| ------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `palette.colors`    | above                                                                | the colors                                                                                                     |
| `baseRadius`        | `"4px"`                                                              | how round inputs, buttons, menus and dialogs are. `"0px"` makes them sharp                                     |
| `fingertip`         | `{ xs: "1.5em", s: "2.15em", m: "2.6em", l: "2.9em", xl: "3.25em" }` | the height of inputs, buttons and menu items, on every screen. For touch only: [Touch Screens](/styling/touch) |
| `iconOverrides`     | none                                                                 | [icons](/styling/icons) that you replace or add                                                                |
| `icons`             | `true`                                                               | `false` leaves our icons out, for [a preset of your own](/styling/icons#own-preset)                            |
| `excludeComponents` | none                                                                 | [components without styles](/guide/bundle-optimization#excludecomponents)                                      |

::: warning What you give replaces the default, with two exceptions
`palette.colors` and `fingertip` are merged by name, so you can give one color or one size. Every other option replaces the default as a whole. `defaultAsVunorOptions` of `@atscript/ui-styles` has the defaults, if you want to spread them.
:::

## Tinted surfaces

Backgrounds are nearly grey. They keep a fifth of a color: dialogs that of `neutral`; inputs, menus and table headers that of `primary`. You see it most in dark mode. To tint them more, raise that share, and give `neutral` the hue of your brand:

```ts fragment
asPresetVunor({
  palette: {
    colors: { primary: "#7c3aed", neutral: "#5b4b8a", grey: "#6e6a86" },
    layerPalette: { desaturate: 0.5 },
  },
});
```

`desaturate` goes from `0`, plain grey, to `1`, the full color. The default is `0.2`.

## Dark mode

Everything inside an element with the class `dark` is dark. Usually that is the whole page:

```html
<html class="dark"></html>
```

You set the class yourself. A button that switches it needs one line:

```ts
document.documentElement.classList.toggle("dark");
```

To follow the system, and to remember the choice without a flash when the page loads, take the script in [Dark Mode](https://vunor.atscript.dev/guide/dark-mode#follow-the-system-or-a-switch) of Vunor. The icons `i-as-sun` and `i-as-moon` are there for the button.

The colors for dark are made from the same palette, so there is no second one to write.

## Next steps

- [Change the Style of a Part](/styling/shortcuts), when the colors are right and one detail is not
- [Icons](/styling/icons)
- [Theme](https://vunor.atscript.dev/guide/theme-settings) in the Vunor docs: text sizes, spacing, and how the shades are made
