---
name: atscript-ui-styles
description: >-
  Style atscript-ui components (Vue and React) with `@atscript/ui-styles` — the
  UnoCSS preset + the `as-*` shortcut tree + baked icons + pre-built CSS bundles
  + `AsResolver` for Vue templates. Use when wiring `asPresetVunor()` into
  `uno.config.ts`; the CSS reset; registering `AsResolver()` from
  `@atscript/ui-styles/vite`; tuning palette / `layerPalette` / `baseRadius` /
  `fingertip` / `typography` / dark mode; sizing tap targets for touch
  (`--v-fingertip-*`, `pointer: coarse`, `as-hit-area`) or writing touch-safe
  hover (`whenHover`); overriding icons via `iconOverrides` or adding them via
  `@unocss/preset-icons`; extending or overriding shortcuts with
  `mergeVunorShortcuts(allShortcuts, defineShortcuts({...}))` or
  `replaceShortcut`; shipping without UnoCSS via
  `@atscript/ui-styles/css/{all,form,table,wf,aooth}`; or reading
  `componentClasses` / `helperAliases` for custom builds. Out of scope: vunor
  itself (use the `vunor` skill).
---

# atscript-ui-styles

## Vue or React

The app's own `package.json` decides (`vue` in the lockfile of a React app comes with `@atscript/react-form` and says nothing):

- `@atscript/react-*` or `react` → **React**: the config files are in [react.md of `atscript-ui`](../atscript-ui/references/react.md) (`content.pipeline.include` for `.tsx`, `.ts` and `.as`, no `AsResolver`, no `unplugin-vue-components`). Everything else here holds: the components of both frameworks have the same `as-*` classes, and the extractor finds imports by name, subpaths, tags and `createDefault…()` calls of `@atscript/react-*` too. A class goes into `className`.
- `@atscript/vue-*` or `vue` → **Vue**: go on here.

## Install

```bash
npx skills add moostjs/atscript-ui      # installs all atscript-ui skills (this one + general + forms + tables + wf)
npx skills add mav-rik/vunor            # design system primitives (palette / scope / layer / surface / c8 / i8 / fingertip)
```

```bash
pnpm add @atscript/ui-styles vunor unocss @unocss/reset @unocss/preset-icons unplugin-vue-components
```

## Quick start (UnoCSS path)

```ts
// uno.config.ts
import { defineConfig } from "unocss";
import { asPresetVunor, allShortcuts } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  presets: asPresetVunor({
    // Full presetVunor() theme is accepted flat. Omitted fields fall back to
    // atscript-ui's baked defaults (`defaultAsVunorOptions`). `palette.colors`
    // and `fingertip` shallow-merge per-key.
    baseRadius: "0.5rem",
    palette: { colors: { primary: "#a855f7" } }, // keeps grey/neutral/error
    // fingertip: { m: "36px" },
    // iconOverrides: { search: '<svg>...</svg>' },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import unocss from "unocss/vite";
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default defineConfig({
  plugins: [vue(), Components({ resolvers: [AsResolver()] }), unocss()],
});
```

```ts
// main.ts
import "@unocss/reset/tailwind.css"; // required, see invariant 10
import "virtual:uno.css";
// ...
```

`AsResolver()` auto-imports Tier-1 primary components. Tier-2 defaults
(`AsInput`, `AsFilterDialog`, `AsConfigDialog`, …) are imported explicitly.

## Quick start (no UnoCSS)

```ts
import "@unocss/reset/tailwind.css"; // required, see invariant 10
import "@atscript/ui-styles/css/all"; // form + table + wf + aooth + common
// or per-package:
// import "@atscript/ui-styles/css/form";
// import "@atscript/ui-styles/css/table";
// import "@atscript/ui-styles/css/wf";
```

Pre-built CSS has the default vunor palette baked in — no runtime palette
tuning, and no variable to set for another palette.
It has only the classes our components use: `c8-progress*`, `as-status-badge`,
`as-page*`, `as-fpill*` and utilities in own markup need the UnoCSS setup.

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Components emit only `as-*` class names.** Two recommended customization paths: (a) tune vunor primitives (palette / scope / layer / surface / c8 / i8 / fingertip / spacing / typography) so all `as-*` shortcuts re-derive; (b) extend the shortcut tree via `mergeVunorShortcuts`. Direct CSS overrides of `as-*` rules also work, but they don't inherit palette / dark-mode tinting — pick what fits your project.                                                                                                                                                                                                                                                                                                                                                         |
| 2   | **`asPresetVunor()` already injects `allShortcuts`.** Spread individual shortcut groups (`formShortcuts`, `tableShortcuts`, `wfShortcuts`, `aoothShortcuts`, `commonShortcuts`) only when building a subset preset.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 3   | **`AsResolver()` is Tier-1 only.** Auto-imports root components used in templates (`AsForm`, `AsField`, `AsIterator`, `AsTableRoot`, `AsTable`, `AsWindowTable`, `AsFilters`, `AsPresetPicker`, `AsTableActions`, `AsWfForm`). Tier-2 defaults (`AsInput`, `AsFilterDialog`, …) are imported explicitly; composables are never handled by `unplugin-vue-components`.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4   | **One icon of your own: `iconOverrides`.** A known name replaces the icon, a new name adds one: `iconOverrides: { brand: "<svg…>" }` = `i-as-brand`. Values are SVG strings, not Iconify ids. A whole collection or another prefix: rule 8. See [icons.md](references/icons.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | **For override SVGs to inherit color/sizing, use `currentColor` and let `width`/`height` default to `1em`.** Icons inherit text color via vunor's `scope-*` / `layer-*` system through `currentColor`; a hardcoded `fill="#000"` will stay black across dark mode + `scope-error`. Likewise, pinned pixel `width`/`height` lock the icon to that size — `as-*` shortcuts size via `em`, so the em default tracks surrounding text.                                                                                                                                                                                                                                                                                                                                                |
| 6   | **Pre-built CSS skips theme tuning.** `@atscript/ui-styles/css/*` ships the default vunor palette baked in. Use `asPresetVunor()` if you want to change the palette, base radius, fingertip ladder, or icon set at build time.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 7   | **Class extractor is build-time, not runtime.** `createAsExtractor()` walks library subpath imports / tag names / helper calls in your source and pre-seeds the safelist. The pre-computed class map (`componentClasses`, `helperAliases`) is generated at our publish time — you don't run it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 8   | **Never two `presetIcons()` in one config: the second one generates nothing.** Order of choice: `iconOverrides` → `icons: false` with one `presetIcons()` of your own that also registers the `as` collection. `createIconsLoader(opts)` IS exported but is Node-only (reads/writes `.icons/` + an on-disk Iconify cache) — never import it from browser code. There is no `asIconsPreset` export; the baked collection is registered inside `asPresetVunor()`.                                                                                                                                                                                                                                                                                                                   |
| 9   | **Hover is touch-safe; touch sizes come from CSS variables.** Every `as-*` hover sits in `@media (hover: hover)` — repaint it under the exact key the shortcut uses — `[whenHover]`, `` `${whenHover}not-disabled:` `` or a `whenCanHover` selector key (from `vunor/theme`; read it with `Object.keys(allShortcuts[name])`). Any other key is a separate rule: a plain `"hover:"` loses on a mouse unless `!` and sticks on touch; a different gated key weighs less and loses unless `!` (table in [shortcuts.md](references/shortcuts.md#invariant-table--the-override-gotchas)). One `@media (pointer: coarse)` rule setting `--v-fingertip`, `-half`, `-xs`, `-s`, `-m` raises the controls to 44 px — see [theming.md](references/theming.md#tap-targets-on-touch-screens). |
| 10  | **Import a CSS reset before the styles, on both paths**: `@unocss/reset/tailwind.css`. Without one the lines between sections are missing and buttons get the browser's black border. Tailwind 3's Preflight does; Tailwind 4's colors borders like the text → add `@layer base { *, ::before, ::after { border-color: var(--un-default-border-color) } }`.                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Key imports

```ts
// Preset + extractor
import { asPresetVunor, createAsBaseUnoConfig, createAsExtractor } from "@atscript/ui-styles";
import type {
  AsPresetVunorOptions,
  AsBaseUnoConfigOptions,
  AsExtractorOptions,
} from "@atscript/ui-styles";

// Shortcuts
import {
  commonShortcuts,
  formShortcuts,
  tableShortcuts,
  wfShortcuts,
  aoothShortcuts,
  allShortcuts,
} from "@atscript/ui-styles";

// Class / helper maps (generated, mostly for advanced build setups)
import {
  componentClasses,
  componentPackages,
  getComponentClasses,
  getHelperClasses,
  helperAliases,
} from "@atscript/ui-styles";

// Baked icon map (read-only)
import { bakedIcons } from "@atscript/ui-styles";

// vunor re-exports — author your own shortcuts without a second import
import { defineShortcuts, mergeVunorShortcuts, toUnoShortcut } from "@atscript/ui-styles";
import type { TVunorShortcut } from "@atscript/ui-styles";

// Vite subpath
import { AsResolver } from "@atscript/ui-styles/vite";

// Pre-built CSS (no JS exports, side-effect import only)
// "@atscript/ui-styles/css/all"   "@atscript/ui-styles/css/form"
// "@atscript/ui-styles/css/table" "@atscript/ui-styles/css/wf"   "@atscript/ui-styles/css/aooth"
```

## References — load only what's needed

| Domain              | File                                                                       | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First contact       | [getting-started.md](references/getting-started.md)                        | Install matrix, full `uno.config.ts` + `vite.config.ts` (`asPresetVunor`, `AsResolver`), Tier-1 vs Tier-2 auto-import boundary, virtual `uno.css` entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Theming             | [theming.md](references/theming.md)                                        | Full vunor theme accepted flat at `asPresetVunor` top level: `palette.colors`, `lightest`, `darkest`, `layersDepth`, `baseRadius`, `fingertip`, `typography`. Baked defaults exported as `defaultAsVunorOptions`. Dark mode, scope tints, layer / surface tones, deriving brand colors.                                                                                                                                                                                                                                                                                                                                                      |
| Icons               | [icons.md](references/icons.md)                                            | Default semantic alias set (what ships out of the box), `iconOverrides` shape + the `currentColor` / `1em` rules, adding new icons via `@unocss/preset-icons` (separate prefix), `bakedIcons` constant; running a SINGLE `presetIcons` instance (`asPresetVunor({ icons: false })` + `bakedIcons` / `createIconsLoader` + `defaultAsIconAliases`)                                                                                                                                                                                                                                                                                            |
| Shortcut tree       | [shortcuts.md](references/shortcuts.md)                                    | `as-*` naming convention (variant suffix), four shortcut groups (form / table / wf / common), **overriding a built-in `as-*` shortcut** (per-key merge: classes append, `""` clears a variant, `replaceShortcut` swaps it; write only the one variant key, `!`-important + font numeric order, `""` to drop a pseudo-element), extending with `mergeVunorShortcuts` + `defineShortcuts`, composing from vunor primitives for inherited theming, `excludeComponents` to drop unused classes; tunable custom properties (`--as-dropdown-max-w`, `--as-inset`); the `data-dirty` change-tracking hooks (`as-default-field`, `as-collapsible-*`) |
| Pre-built CSS       | [prebuilt-css.md](references/prebuilt-css.md)                              | The subpaths (`/css/{all,form,table,wf,aooth}`), the reset, trade-offs vs UnoCSS path, HTML and Vite usage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Bundle optimization | [bundle-optimization.md](../atscript-ui/references/bundle-optimization.md) | When asked about JS/CSS bundle size: extractor match channels, `componentCompanions` expansion, `excludeComponents` semantics, per-branch shortcut mounting, prebuilt-CSS granularity (SSOT lives in the root `atscript-ui` skill)                                                                                                                                                                                                                                                                                                                                                                                                           |

## See also

Reference docs: https://ui.atscript.dev/styling/. Source: https://github.com/moostjs/atscript-ui.
