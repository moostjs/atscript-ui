# Theme & Palette

`asPresetVunor()` accepts vunor's full `presetVunor` theme directly at the top level. Tuning a single brand color regenerates the entire `layer-*`, `surface-*`, `c8-*`, and `current-*` ladder — and every `as-*` shortcut that consumes them picks up the change automatically.

## Options

`asPresetVunor()`'s input is vunor's `presetVunor()` option type plus two atscript-specific extras (`excludeComponents`, `iconOverrides`). Every vunor field — `baseRadius`, `palette`, `fingertip`, `typography`, `animation`, … — is flat at the top level:

```typescript
interface AsPresetVunorOptions extends /* vunor's presetVunor options */ {
  excludeComponents?: AsComponentName[];
  iconOverrides?: Record<string, string>;
}
```

Omitted fields fall back to atscript-ui's baked defaults. Two of them merge per-key so you can override one entry without redeclaring the whole map:

- **`palette.colors`** — `{ primary: "#ff0000" }` keeps `grey` / `neutral` / `error` defaults.
- **`fingertip`** — `{ m: "36px" }` keeps the other four sizes.

Every other field (`baseRadius`, `palette.lightest`, `typography`, `animation`, …) replaces the default wholesale — provide the full shape if you set it. The baked defaults are exported as `defaultAsVunorOptions` if you want to read or spread them.

| Option              | Type                                    | Default        | Effect                                                                                                                                       |
| ------------------- | --------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseRadius`        | `string`                                | `"4px"`        | Drives `rounded-base` and vunor's `r0..r4` ladder used across forms, table cells, dialogs, and chips.                                        |
| `palette`           | vunor `TVunorPaletteOptions`            | see below      | Brand palette — `colors.primary`, `colors.grey`, `colors.error`, plus `lightest` / `darkest` / `layersDepth`. `colors` is per-key merged.    |
| `fingertip`         | `{ xs/s/m/l/xl?: string }`              | see below      | Touch-target ladder driving `h-fingertip-*` / `size-fingertip-*`. Per-key merged. See [Tap targets](#tap-targets-on-touch-screens).          |
| `typography`        | vunor typography map                    | vunor defaults | Override individual entries in the typography ladder (`body`, `callout`, `h1`, …). Wholesale replacement of the whole map.                   |
| `animation`         | `{ durations / animation / keyframes }` | vunor defaults | Animation tokens. Wholesale replacement.                                                                                                     |
| `excludeComponents` | `AsComponentName[]`                     | `[]`           | Kebab-case component names to drop from the safelist. Use when you swap a default for your own implementation and want to shed unused rules. |
| `iconOverrides`     | `Record<string, string>`                | `{}`           | Replace baked icons with custom SVG strings or Iconify IDs. See [Icons](/styling/icons).                                                     |

## Baked-in defaults

For reference (so you can see what changes when you override). Source: `defaultAsVunorOptions` in `@atscript/ui-styles`.

```typescript
const defaultAsVunorOptions = {
  baseRadius: "4px",
  fingertip: { xs: "1.5em", s: "2.15em", m: "2.6em", l: "2.9em", xl: "3.25em" },
  palette: {
    colors: {
      primary: "#2563eb", // blue accent
      grey: "#64748b", // slate neutrals
      neutral: "#475569", // slate (darker)
      error: "#dc2626", // red-600
    },
    lightest: 0.97,
    darkest: 0.22,
    layersDepth: 0.08,
  },
};
```

## Brand palette swap

The cleanest place to set brand colors is `asPresetVunor()` itself — no hand-composed preset list required:

```typescript
// uno.config.ts
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { filesystem: ["src/**/*.{vue,ts,tsx}"] },
  presets: asPresetVunor({
    baseRadius: "8px",
    palette: {
      colors: {
        primary: "#a855f7", // your brand
        grey: "#71717a",
        neutral: "#52525b",
        error: "#ef4444",
        good: "#22c55e",
        warn: "#eab308",
      },
      lightest: 0.98,
      darkest: 0.18,
      layersDepth: 0.06,
    },
    fingertip: {
      xs: "18px",
      s: "26px",
      m: "32px",
      l: "38px",
      xl: "44px",
    },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

You don't need to provide every key — anything omitted keeps the baked default. The smallest possible brand swap:

```typescript
presets: asPresetVunor({
  palette: { colors: { primary: "#a855f7" } },
}),
```

`grey`, `neutral`, and `error` keep their defaults; `lightest` / `darkest` / `layersDepth` keep theirs; `fingertip` and `baseRadius` keep theirs.

## Brand color propagation

The point of the palette story is that **a single brand color set in one place repaints every form and table.** Vunor's palette generator derives the full lightness ladder from your `primary`:

- `scope-primary` — the active scope. Every `as-*` shortcut that uses `scope-primary` (filter dialogs, focus rings, primary submit buttons) follows.
- `layer-0`, `layer-1`, `layer-2` — surface fill stacked by depth. Form inputs, table cells, dialog backdrops use these.
- `current-*` — text/border/outline color of the active scope. Drives `text-current/70`, `border-current/30`, `current-outline-hl`, etc.
- `c8-filled`, `c8-flat`, `c8-outlined`, `c8-light`, `c8-chrome` — the five button chromiums. Primary submit buttons, dialog actions, action menus all consume one of these.

You don't have to memorize the cascade. Set `palette.colors.primary` and inspect any form's submit button or any table's filter dialog — the brand color is there.

### Tinted surfaces

Dialogs, menus, the table header and input fills paint `layer-*` and `surface-*`, and vunor derives those from the scope's colour through `palette.layerPalette`, not straight from `palette.colors`. The layers keep a fifth of the colour's saturation by default (`layerPalette.desaturate: 0.2`). To tint the surfaces, give `neutral` / `grey` your hue and let the layers keep more of it:

```typescript
presets: asPresetVunor({
  palette: {
    colors: { primary: "#7c3aed", neutral: "#5b4b8a", grey: "#6e6a86" },
    layerPalette: { desaturate: 0.5, saturate: { dark: 0, light: 0 } },
  },
}),
```

`desaturate` runs from `0` (grey layers) to `1` (the full saturation of the colour).

## Border radius

`baseRadius` drives the `r0..r4` ladder:

- `r0` — sharpest (e.g. dense data rows, `as-kbd` keyboard hint).
- `r1` — small buttons, pills, chips.
- `r2` — default for inputs, table cells, error banners.
- `r3` — dialogs, popup cards.
- `r4` — modal containers, prominent surfaces.

If you set `baseRadius: "0"`, every container goes sharp. If you set `baseRadius: "12px"`, the ladder scales up proportionally. The default is `4px`.

## Tap targets on touch screens

atscript-ui's inputs, buttons, menu items and table controls take their size from vunor's fingertip steps (`fingertip.xs` / `s` / `m`, the [defaults above](#baked-in-defaults)). Each step is a runtime variable on `:root` that defaults to that size, so one rule in your CSS raises them to 44 px on a touch screen and leaves a mouse layout as it is:

```css
@media (pointer: coarse) {
  html:root {
    --v-fingertip: 44px; /* vunor's own buttons and inputs (`h-fingertip`) */
    --v-fingertip-half: 22px;
    --v-fingertip-xs: 44px;
    --v-fingertip-s: 44px;
    --v-fingertip-m: 44px;
  }
}
```

Write `html:root`, not `:root`: vunor sets the same variables on `:root` (in the UnoCSS preflight and in the pre-built CSS), and with equal weight the stylesheet that loads last wins, so a plain `:root` rule loaded before them would do nothing. `--v-fingertip` and `-s` / `-m` are the sizes of buttons and inputs; atscript-ui's recipe also raises `--v-fingertip-xs`, because its small icon buttons, hit areas and table-row minimums are tap targets too.

What follows the variables:

- **Grows to the size:** dialog and toolbar buttons, form inputs, selects, the decimal / number / adornment shells, the multi-select and reference anchors, filter fields and their chip ×, dialog × buttons, row-action buttons, column and action menu items, the preset menu's items, the options of a reference or multi-select list and of a union-variant menu, the table-settings tabs, the filter dropdown's footer buttons, the filter dialog's "Add condition" and quick-date buttons, and multi-select chips.
- **Grows within its header row** (a field's label row, a section's heading): an array's Clear button and the union variant picker. The row grows with them, so they never cover the input below.
- **Keeps its look, gets a hit area of the size:** the table's row and header checkboxes, the column header button, a reference field's × and a field's remove / unset × (the unset × of a technical optional field). A transparent `::after` (the `as-hit-area` shortcut) takes the taps around the control, centred on it. A table row is at least the `xs` step tall, so the cell does not clip that area, and a reference input's text stops before the ×'s area. A field's remove / unset × in its label row or a checkbox field's row has the field above only a row gap away: there its area rises at most `1em` above it, so that field's input keeps its taps, and ends about `0.5em` under it, where the field's next row starts. The input row (`as-field-input-row`) also stacks above that area, so a tap on the input's edge reaches the input.
- **Coarse pointer only:** the decimal half of a decimal field (at least the `xs` step wide), a multi-select chip's × and the multi-select's clear × (the `xs` step square), and the bare text links — a field's action link and the filter dialog's "Clear all" (at least the `xs` step tall). On a fine pointer they are smaller than the step, and a hit area would reach over a neighbour.

Gotchas:

- The `fingertip` preset option changes the sizes everywhere, on every pointer.
- Set the variables, not per-shortcut `[@media(pointer:coarse)]:` overrides — one rule covers the controls added in later releases too.
- The row height of `<AsWindowTable>` (`row-height`, 32 px by default) and of a virtual `<AsTable>` (`virtual-row-height`) is set on the row and wins over that minimum: on a touch screen pass 44 or more, or a checkbox's hit area is cut to the row.

## Dark mode

`@atscript/ui-styles` ships dark-aware shortcuts. UnoCSS's default `dark:` variant is configured by `presetWind`-style presets vunor brings in; the active strategy is `class` mode — toggle a `dark` class on `<html>` (or the closest ancestor) and the entire tree switches.

```html
<html class="dark">
  ...
</html>
```

Vunor's `layer-*` / `surface-*` / `c8-*` primitives already include `dark:` rules internally, so most `as-*` shortcuts don't need to spell them out. Where a shortcut does need explicit dark handling (e.g. an input's explicit text color or a hand-painted scrollbar), it uses paired `text-scope-dark-0 dark:text-scope-light-0` / `dark:` variant keys — see the decimal input and the window-table scrollbar shortcuts in the [shortcut reference](/api/ui-styles#shortcuts).

To wire up a toggle, drive the class yourself:

::: vue

```vue fragment
<script setup lang="ts">
import { useDark, useToggle } from "@vueuse/core";

const isDark = useDark();
const toggleDark = useToggle(isDark);
</script>

<template>
  <button @click="toggleDark()">
    <span :class="isDark ? 'i-as-sun' : 'i-as-moon'" />
  </button>
</template>
```

:::

::: react

```tsx
import { useEffect, useState } from "react";

export function DarkToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <button type="button" aria-label="Dark mode" onClick={() => setDark(!dark)}>
      <span className={dark ? "i-as-sun" : "i-as-moon"} />
    </button>
  );
}
```

:::

## Reference: full config

```typescript
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { filesystem: ["src/**/*.{vue,ts,tsx}"] },
  presets: asPresetVunor({
    baseRadius: "8px",
    iconOverrides: {
      search:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="..."/></svg>',
    },
    excludeComponents: ["as-filter-dialog", "as-config-dialog"],
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

For deeper palette/typography tweaks (advanced palette config — `mainPalette`, `layerPalette`, `surfaces`), pass them as `palette` keys to `asPresetVunor` directly. The full vunor option shape is documented in the [vunor](https://github.com/mav-rik/vunor) docs.

## Next steps

- [Icons](/styling/icons) — bake-in defaults, overrides, and adding brand glyphs.
- [The as-\* Shortcut System](/styling/shortcuts) — how the shortcut tree is organized and how to extend it.
