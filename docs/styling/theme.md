---
description: Set the colors, the radius and the size of controls for all forms and tables in one place, try them out in the Theme Builder, tint the surfaces, and turn on dark mode.
---

# Theme & Palette

The options of `asPresetVunor()` in `uno.config.ts` set the look of all components at once. This page needs the [setup](/guide/installation#unocss) with [UnoCSS](https://unocss.dev). The [pre-built stylesheet](/styling/prebuilt-css) has fixed colors, and only [dark mode](#dark-mode) works there too.

Don't know your colors yet? In the [Theme Builder](#theme-builder) you try them out on the screen, in light and dark, and take the result along as a file.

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

::: picture
![A dialog "Postpone the order" with an empty date, the message "When is it due?" in red, a select, and the buttons Cancel and Postpone.](/pictures/style-colors.webp)

The four colors, with their defaults.

1. **`neutral`**: the dialog and its text.
2. **`error`**: the message, and the mark of a required field.
3. **`grey`**: the borders.
4. **`primary`**: the button.

:::

A color that you leave out keeps its default. There are [three more roles](https://vunor.atscript.dev/guide/colors), `good`, `warn` and `secondary`. Our components show them in few places, such as the message at the end of a workflow, and you can use them in your own markup.

## Try it in the Theme Builder {#theme-builder}

The styles are built on Vunor, and its [**Theme Builder**](https://vunor.atscript.dev/theme-builder) shows buttons, fields and a small app that change with every color, size and corner you choose, in light and dark. It warns you when text on a button is hard to read, and gives you the finished theme as a JSON file.

1. [**Open it with the defaults of Atscript UI**](https://vunor.atscript.dev/theme-builder#theme=eyJiYXNlUmFkaXVzIjoiNHB4IiwiZmluZ2VydGlwIjp7InhzIjoiMS41ZW0iLCJzIjoiMi4xNWVtIiwibSI6IjIuNmVtIiwibCI6IjIuOWVtIiwieGwiOiIzLjI1ZW0ifSwicGFsZXR0ZSI6eyJjb2xvcnMiOnsicHJpbWFyeSI6IiMyNTYzZWIiLCJncmV5IjoiIzY0NzQ4YiIsIm5ldXRyYWwiOiIjNDc1NTY5IiwiZXJyb3IiOiIjZGMyNjI2In0sImxpZ2h0ZXN0IjowLjk3LCJkYXJrZXN0IjowLjIyLCJsYXllcnNEZXB0aCI6MC4wOH19). You start from the default look of your forms. `primary` is called "Main" there, and `neutral` "Page".
2. Change what you like. Then press "Get the theme", download `vunor.theme.json`, and save it next to `uno.config.ts`.
3. Give it to `asPresetVunor()`:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";
import theme from "./vunor.theme.json" with { type: "json" };

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor(theme),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

- **Keep these two names.** The builder shows `presetVunor(theme)` and `vunorShortcuts()`, for an app with Vunor alone. With them our components have no styles.
- **Without a file**, take the tab "TypeScript" and copy what stands inside `presetVunor(…)` into `asPresetVunor(…)`.
- **Our own options** go next to the theme: `asPresetVunor({ ...theme, iconOverrides })`.
- **Restart the dev server** when the file has changed. It is not watched.

::: warning Start with the link above
The file only has what differs from the defaults of **Vunor**, and what is not in it keeps the default of **Atscript UI**. If you open the builder without the link, press "Reset" or take one of its ready themes, it shows the corners, heights and greys of Vunor, and your app keeps ours.
:::

## Options

All [options of Vunor](https://vunor.atscript.dev/reference/options) work here. These are used most:

| Option              | Default                                                              | What it changes                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `palette.colors`    | above                                                                | the colors                                                                                                                                                                |
| `baseRadius`        | `"4px"`                                                              | [how round](https://vunor.atscript.dev/guide/spacing#rounding) inputs, buttons, menus and dialogs are. `"0px"` makes them sharp                                           |
| `fingertip`         | `{ xs: "1.5em", s: "2.15em", m: "2.6em", l: "2.9em", xl: "3.25em" }` | the [height](https://vunor.atscript.dev/guide/spacing#control-height) of inputs, buttons and menu items, on every screen. For touch only: [Touch Screens](/styling/touch) |
| `iconOverrides`     | none                                                                 | [icons](/styling/icons) that you replace or add                                                                                                                           |
| `icons`             | `true`                                                               | `false` leaves our icons out, for [a preset of your own](/styling/icons#own-preset)                                                                                       |
| `excludeComponents` | none                                                                 | [components without styles](/guide/bundle-optimization#excludecomponents)                                                                                                 |

::: warning What you give replaces the default, with two exceptions
`palette.colors` and `fingertip` are merged by name, so you can give one color or one size. Every other option replaces the default as a whole. `defaultAsVunorOptions` of `@atscript/ui-styles` has the defaults, if you want to spread them.
:::

## Tinted surfaces

Backgrounds are [layers](https://vunor.atscript.dev/guide/layers) of Vunor, and nearly grey. They keep a fifth of a color: dialogs that of `neutral`; inputs, menus and table headers that of `primary`. You see it most in dark mode. To tint them more, raise that share, and give `neutral` the hue of your brand:

```ts fragment
asPresetVunor({
  palette: {
    colors: { primary: "#7c3aed", neutral: "#5b4b8a", grey: "#6e6a86" },
    layerPalette: { desaturate: 0.5 },
  },
});
```

`desaturate` goes from `0`, plain grey, to `1`, the full color. The default is `0.2`. There are [more options for layers](https://vunor.atscript.dev/reference/options#palette-layerpalette), such as a light page that is not quite white.

## Dark mode

All components inside an element with the class `dark` are dark. Usually that element is `<html>`:

```html
<html class="dark"></html>
```

You set the class yourself. A button that switches it needs one line:

```ts
document.documentElement.classList.toggle("dark");
```

### The page itself {#dark-page}

The class changes only what takes its colors from the theme. The background and the text of your page do not yet. Put a [layer](https://vunor.atscript.dev/guide/layers) on the `<body>`: it is white in light mode and nearly black in dark mode:

```html
<!-- index.html -->
<body class="layer-0"></body>
```

And tell the browser, so that its own parts, such as scrollbars and plain inputs, are dark too:

```css
/* src/app.css, imported where the app starts */
.dark {
  color-scheme: dark;
}
```

Without UnoCSS there is no `layer-0`: take [these lines](/styling/prebuilt-css#dark-mode).

### Follow the system {#follow-the-system}

To follow the system, and to remember the choice without a flash when the page loads, take the script in [Dark Mode](https://vunor.atscript.dev/guide/dark-mode#follow-the-system-or-a-switch) of Vunor. The icons `i-as-sun` and `i-as-moon` are there for the button.

The colors for dark are made from the same palette, so there is no second one to write.

## Next steps

- [Change the Style of a Part](/styling/shortcuts), when the colors are right and one detail is not
- [Icons](/styling/icons)
- [Theme](https://vunor.atscript.dev/guide/theme-settings) in the Vunor docs: text sizes, spacing, and what each setting reaches
