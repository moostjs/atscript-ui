# Theme, dark mode, touch sizes

Options of `asPresetVunor()` in `uno.config.ts` ([set-up](../SKILL.md#unocss)). The pre-built stylesheet has fixed colors; [dark mode](#dark-mode) and [touch sizes](#tap-targets-on-touch-screens) work there too.

```ts fragment
asPresetVunor({
  baseRadius: "8px",
  palette: { colors: { primary: "#7c3aed", error: "#e11d48" } },
});
```

One color for each role; all shades, focus rings and the dark theme are made from it.

| `palette.colors`            | Default   | Where it shows                                                                             |
| --------------------------- | --------- | ------------------------------------------------------------------------------------------ |
| `primary`                   | `#2563eb` | submit buttons, focus rings, links, selected rows; a trace in inputs, menus, table headers |
| `neutral`                   | `#475569` | background of dialogs, text in them                                                        |
| `grey`                      | `#64748b` | borders                                                                                    |
| `error`                     | `#dc2626` | errors, mark of a required field                                                           |
| `good`, `warn`, `secondary` | of Vunor  | your own markup                                                                            |

| Option                                         | Default                                                              | Effect                                                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `baseRadius`                                   | `"4px"`                                                              | `rounded-base` = `rounded-r1`; `r0` about half, `r2` ×1.5, `r3` ×2 (dialogs), `r4` ×2.5. `"0px"` is sharp |
| `fingertip`                                    | `{ xs: "1.5em", s: "2.15em", m: "2.6em", l: "2.9em", xl: "3.25em" }` | heights of inputs, buttons, menu items, on every screen                                                   |
| `palette.lightest`, `.darkest`, `.layersDepth` | `0.97`, `0.22`, `0.08`                                               | ends of the shades, distance between layers                                                               |
| `iconOverrides`, `icons`                       | none, `true`                                                         | [icons.md](icons.md)                                                                                      |
| `excludeComponents`                            | none                                                                 | components without styles                                                                                 |

`palette.colors` and `fingertip` are merged by name. Every other option, such as `typography`, replaces the default as a whole: spread `defaultAsVunorOptions` of `@atscript/ui-styles` if you need the rest.

## Tinted surfaces

Dialogs, menus and inputs keep only a fifth of a color, so another `primary` hardly tints them. Raise that share and give `neutral` the hue:

```ts fragment
asPresetVunor({
  palette: {
    colors: { primary: "#7c3aed", neutral: "#5b4b8a", grey: "#6e6a86" },
    layerPalette: { desaturate: 0.5 }, // 0 grey … 1 full color, default 0.2
  },
});
```

## Dark mode

Everything inside an element with the class `dark` is dark: `document.documentElement.classList.toggle("dark")`. The system setting is not followed by itself: set the class from `matchMedia("(prefers-color-scheme: dark)")` in a script in the `<head>`, before the page paints. Icons for the button: `i-as-sun`, `i-as-moon`. There is no second palette to write.

The class darkens the components, **not the page**: set its background, its text and `color-scheme` (scrollbars, plain inputs) too, in a stylesheet of the app:

```css
.dark {
  color-scheme: dark;
}

/* with the pre-built stylesheet; with UnoCSS write <body class="layer-0"> in index.html instead */
.dark body {
  background: #1a1b1c;
  color: white;
}
```

## Tap targets on touch screens

One rule makes the controls 44 px high on touch screens and leaves the others:

```css
@media (pointer: coarse) {
  html:root {
    --v-fingertip: 44px;
    --v-fingertip-half: 22px;
    --v-fingertip-xs: 44px;
    --v-fingertip-s: 44px;
    --v-fingertip-m: 44px;
  }
}
```

- **`html:root`, not `:root`**: the stylesheet sets the same variables on `:root`, and may load later.
- Set all five: `-xs` is for small icon buttons and table rows.
- **Fixed row heights win over the rule**: give `<AsWindowTable>` (`row-height` / `rowHeight`, default 32) and a virtual `<AsTable>` (`virtual-row-height` / `virtualRowHeight`) 44 or more on touch screens. Ask `matchMedia("(pointer: coarse)")` in the browser only.
- The settings of a table follow `-s`: the grip and the buttons "Move up" and "Move down" of a row, which always show on a touch screen.
- Checkboxes of a table, column heads and the × of a field look the same and get an invisible area around them (`::after`): put no `::after` of your own on these.
