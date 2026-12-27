---
description: The styles of Atscript UI - the UnoCSS preset with its options, the maps of all as-* styles, the icons, the resolver for Vue tags, and the finished CSS files.
outline: [2, 3]
---

# @atscript/ui-styles

The look of all components for forms, tables and workflows, in Vue and React: a preset for [UnoCSS](https://unocss.dev), or [finished CSS files](#pre-built-css-subpaths) without it.

```bash
npm install @atscript/ui-styles
```

The [setup](/guide/installation#unocss) in short:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

Import from it in config files only. `/vite` has the [resolver for Vue](#asresolver), and `/css/…` the finished files.

## The preset

### `asPresetVunor()` {#aspresetvunor}

```typescript
function asPresetVunor(options?: AsPresetVunorOptions): Preset[];
```

The presets for `uno.config.ts`: the [theme of Vunor](https://vunor.atscript.dev/guide/theme-settings), our icons, and what finds the components that you use. **The styles themselves are not in it:** they come with `allShortcuts`, as above.

#### `AsPresetVunorOptions`

| Option              | Default   | Meaning                                                                                                                                           |
| ------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `palette`           | see below | `palette.colors` is merged by name, so one color is enough. Everything else in `palette` replaces the default of the same name                    |
| `fingertip`         | see below | The heights of controls, merged by name                                                                                                           |
| `baseRadius`        | `"4px"`   | How round the corners are                                                                                                                         |
| `iconOverrides`     | none      | SVGs as text, by name without `i-as-`. A name of ours is replaced, a new name is added                                                            |
| `icons`             | `true`    | `false` leaves our icons out, for a [`presetIcons()` of your own](/styling/icons#own-preset). `iconOverrides` then has no effect                  |
| `excludeComponents` | none      | [Components without styles](/guide/bundle-optimization#excludecomponents), such as `"as-config-dialog"`. The type `AsComponentName` has all names |

All other [options of Vunor](https://vunor.atscript.dev/reference/options) are taken too. Their type is `AsVunorPresetOptions`. A theme of the [Theme Builder](https://vunor.atscript.dev/theme-builder) goes in as it is: [how to](/styling/theme#theme-builder). Guide: [Theme & Palette](/styling/theme).

### `defaultAsVunorOptions` {#defaultasvunoroptions}

```ts
const defaultAsVunorOptions = {
  baseRadius: "4px",
  fingertip: { xs: "1.5em", s: "2.15em", m: "2.6em", l: "2.9em", xl: "3.25em" },
  palette: {
    colors: { primary: "#2563eb", grey: "#64748b", neutral: "#475569", error: "#dc2626" },
    lightest: 0.97,
    darkest: 0.22,
    layersDepth: 0.08,
  },
};
```

The defaults, to spread them where an option replaces a whole object.

### `createAsBaseUnoConfig()` {#createasbaseunoconfig}

```typescript
function createAsBaseUnoConfig(options?: AsBaseUnoConfigOptions): {
  presets: Preset<object>[];
  shortcuts: Record<string, string>[];
};
```

Presets and shortcuts in one object, without the search for components. Take it to build a stylesheet by a script, where you name the classes yourself: `safelist: getComponentClasses(["as-form", "as-input"])`. `AsBaseUnoConfigOptions` are the options of Vunor.

## The styles {#shortcuts}

A style is a [**shortcut**](https://vunor.atscript.dev/guide/shortcuts): a name such as `as-form-title`, with the utility classes behind it. How to change one: [Change the Style of a Part](/styling/shortcuts).

```typescript
/** All of them, for `uno.config.ts`. */
const allShortcuts: TVunorShortcut;

const commonShortcuts: TVunorShortcut;
const formShortcuts: TVunorShortcut;
const tableShortcuts: TVunorShortcut;
const wfShortcuts: TVunorShortcut;
const aoothShortcuts: TVunorShortcut;
```

`allShortcuts` is the other five in one map. To see all names, or what is behind one:

```ts
import { allShortcuts } from "@atscript/ui-styles";

console.log(Object.keys(allShortcuts));
console.log(allShortcuts["as-form-title"]);
```

### For your own markup {#own-markup}

These are made for your pages, and need UnoCSS. The [finished stylesheet](/styling/prebuilt-css) has only those that our components use too, such as `as-segment`, `as-segment-btn`, `as-segment-select`, `as-segment-select-wrap`, `as-card`, `as-no-card` and `as-status-badge`. Guide: [Styles for Your Own Markup](/styling/own-markup).

- **Page above a table:** `as-page-header`, `as-page-header-titles`, `as-page-header-eyebrow`, `as-page-header-title-row`, `as-page-header-title`, `as-page-header-sub`, `as-page-header-actions`, `as-page-title-toggle`, `as-page-toolbar`, `as-page-toolbar-right`, `as-page-toolbar-btn`, `as-page-toolbar-island`, `as-page-toolbar-island-btn`, `as-page-search`, `as-page-search-icon`, `as-page-search-input`, `as-page-filters-row`, `as-page-pill`, `as-page-pill-strong`, `as-page-selection-summary`, `as-page-selection-count`, `as-page-clear`, `as-page-charts` for two charts side by side, and `as-page-select`, the same as `as-segment-select`
- **A filter as a pill:** `as-fpill`, `as-fpill-active`, `as-fpill-label`, `as-fpill-label-active`, `as-fpill-body`, `as-fpill-chips`, `as-fpill-chip`, `as-fpill-chip-remove`, `as-fpill-input`, `as-fpill-vh`
- **A few buttons as one switch:** `as-segment` around `as-segment-btn`, marked by `aria-pressed="true"`. [Example](/tables/charts#tools). `as-segment-select` is a `<select>` of the same height, for more choices; in a `<span class="as-segment-select-wrap">`, with `<span class="as-select-caret i-as-chevron-down" aria-hidden="true">` behind it, it has our arrow
- **A frame:** `as-card`, as our charts have it. `as-no-card`, on it or around it, [takes it away](/tables/charts#card)
- **Numbers:** `as-digits`, [the look of all numbers](/styling/shortcuts#numbers)
- **Small parts:** `as-status-badge` with `as-status-icon` ([`<AsStatusBadge>`](/api/vue-table#asstatusbadge)), `as-tag-chip`, `as-spacer`, `as-kbd`, `as-description`, `as-sr-only`, `as-overlay`, `as-overlay-icon`, `as-close-btn`, `as-dialog-close`, `as-hit-area`, `c8-progress`, `c8-progress-fill`, `c8-progress-label`

### By component {#by-component}

Each component has a map of its own, which is in the big ones already. The names in it begin alike:

| Export                                                                                                                                                                                                  | Names                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `asFormShortcuts`, `asFormGridShortcuts`                                                                                                                                                                | `as-form-…`, `as-form-grid`, `as-grid-item`                                                                                         |
| `asFieldShortcuts`                                                                                                                                                                                      | `as-field-…`, `as-default-field`, `as-error-slot`, `as-select-wrap`, `as-select-caret`, `as-optional-clear`                         |
| `asDecimalNumberShortcuts`                                                                                                                                                                              | `as-decimal-…`, `as-number-…`, `as-exact-number`, `as-prefix-…`, `as-suffix-…`, `as-input-shell`                                    |
| `asCheckboxRadioShortcuts`                                                                                                                                                                              | `as-checkbox-…`, `as-radio-group`                                                                                                   |
| `asMultiSelectShortcuts`, `asRefShortcuts`                                                                                                                                                              | `as-multi-select-…`, `as-ref-…`                                                                                                     |
| `asObjectShortcuts`, `asCollapsibleShortcuts`, `asArrayShortcuts`                                                                                                                                       | `as-object-…`, `as-collapsible-…`, `as-array-…`                                                                                     |
| `asDropdownShortcuts`, `asNoDataShortcuts`                                                                                                                                                              | `as-dropdown-…`, `as-variant-trigger`, `as-no-data-…`                                                                               |
| `asActionShortcuts`                                                                                                                                                                                     | `as-action-field`, `as-action-text`, `as-action-left`, `as-action-center`, `as-action-right`, `as-submit-btn`, `as-paragraph-field` |
| `asTableShortcuts`                                                                                                                                                                                      | `as-table-…`, `as-th-…`, `as-td-…`, `as-vh-…`, `as-virtual-row`, `as-cell-number`, `as-tag-chip`, `as-spacer`                       |
| `asCellShortcuts`                                                                                                                                                                                       | `as-cell-…`                                                                                                                         |
| `asStatusShortcuts`                                                                                                                                                                                     | `as-status-badge`, `as-status-icon`, `as-cell-status`                                                                               |
| `asQuickViewShortcuts`                                                                                                                                                                                  | `as-quick-view…`, `as-facts…`, `as-cell-ref…`                                                                                       |
| `asWindowTableShortcuts`, `asWindowScrollbarShortcuts`, `asWindowSkeletonShortcuts`                                                                                                                     | `as-window-…`                                                                                                                       |
| `asOfflineNoteShortcuts`                                                                                                                                                                                | `as-offline-note`, `as-window-table-above`                                                                                          |
| `asExportButtonShortcuts`, `asExportDialogShortcuts`                                                                                                                                                    | `as-export-button-…`, `as-export-dialog-…`                                                                                          |
| `asAnalyticalTableShortcuts`, `asKpisShortcuts`, `asChartShortcuts`                                                                                                                                     | `as-analytical-table-…`, `as-kpis-…`, `as-kpi-…`, `as-chart-…`                                                                      |
| `asGroupingShortcuts`, `asChosenListShortcuts`, `asAddListShortcuts`, `asStepperShortcuts`, `asNameBubbleShortcuts`                                                                                     | `as-grouping-…`, `as-group-rows-dialog-…`, `as-chosen-list-…`, `as-add-list-…`, `as-stepper-…`, `as-name-bubble`                    |
| `asFiltersShortcuts`, `asFilterFieldShortcuts`, `asResidualFilterShortcuts`, `asFilterDialogShortcuts`                                                                                                  | `as-filters-…`, `as-filter-field-…`, `as-residual-filter-…`, `as-filter-dialog-…`, and the other `as-filter-…`                      |
| `asConfigDialogShortcuts`, `asConfigTabShortcuts`, `asOrderableListShortcuts`, `asSorterShortcuts`                                                                                                      | `as-config-dialog-…`, `as-config-tab-…`, `as-config-tabs-list`, `as-config-field-…`, `as-orderable-list-…`, `as-sorter-…`           |
| `asPresetPickerShortcuts`, `asPresetDialogShortcuts`                                                                                                                                                    | `as-preset-picker-…`, `as-preset-dialog-…`                                                                                          |
| `asColumnMenuShortcuts`, `asRowActionsShortcuts`, `asTableActionsShortcuts`, `asSelectionBannerShortcuts`                                                                                               | `as-column-menu-…`, `as-row-actions-…`, `as-table-actions-…`, `as-selection-banner-…`                                               |
| `asConfirmDialogShortcuts`, `asActionFormShortcuts`                                                                                                                                                     | `as-confirm-dialog-…`, `as-action-form-…`                                                                                           |
| `asRefPickerShortcuts`, `asValueHelpDialogShortcuts`                                                                                                                                                    | `as-ref-picker-…`, `as-value-help-dialog-…`                                                                                         |
| `asPageShortcuts`, `asFpillShortcuts`                                                                                                                                                                   | `as-page-…`, `as-fpill-…`                                                                                                           |
| `asWfFormShortcuts`, `asWfFormLoadingShortcuts`                                                                                                                                                         | `as-wf-form-error`, `as-wf-form-loading`                                                                                            |
| `asWfFinishShortcuts`, `asWfFinishMessageShortcuts`, `asWfFinishCountdownShortcuts`, `asWfFinishActionsShortcuts`, `asWfFinishPrimaryShortcuts`, `asWfFinishOptionShortcuts`, `asWfFinishSkipShortcuts` | `as-wf-finish-…`                                                                                                                    |
| `asConsentArrayShortcuts`, `asPasswordRulesShortcuts`, `asQrCodeShortcuts`, `asCopyShortcuts`, `asSsoProvidersShortcuts`, `asPasskeyShortcuts`                                                          | `as-consent-array-…`, `as-password-rules-…`, `as-qr-code-…`, `as-copy-…`, `as-sso-provider-…`, `as-sso-providers-…`                 |

### `defineShortcuts()`, `mergeVunorShortcuts()`, `toUnoShortcut()` {#defineshortcuts}

```typescript
/** Your map as it is, with the right type. */
function defineShortcuts(sc: TVunorShortcut): TVunorShortcut;
/** Several maps in one. The last one wins. */
function mergeVunorShortcuts(sc: TVunorShortcut[]): TVunorShortcut;
/** One style as the text for UnoCSS: `{ "": "p-1", "hover:": "p-2" }` gives `"p-1 hover:p-2"`. */
function toUnoShortcut(obj: TVunorShortcut): string;
```

Exported again from `vunor/theme`, with the type `TVunorShortcut`: a map of names, each with its states. The other functions, such as `vunorShortcuts()`, `replaceShortcut()` and `whenHover`, [come from `vunor/theme`](https://vunor.atscript.dev/reference/shortcuts#functions). How maps are merged: [Change and Merge Shortcuts](https://vunor.atscript.dev/guide/custom-styles#how-it-merges).

## Icons

### `bakedIcons` {#bakedicons}

```typescript
const bakedIcons: Record<string, string>;
```

All built-in icons as SVG texts, by name. The class is `i-as-` with the name:

`arrow-down`, `arrow-up`, `chart`, `check`, `check-circle`, `check-square`, `chevron-double-down`, `chevron-double-left`, `chevron-double-right`, `chevron-double-up`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `clock`, `close`, `collapse-all`, `columns`, `copy`, `ellipsis`, `expand-all`, `eye`, `eye-off`, `eye-slash`, `field-empty`, `field-fill`, `filter`, `filter-ops`, `grip`, `grouping`, `info`, `loading`, `menu`, `moon`, `pin`, `pin-filled`, `plus`, `refresh`, `rows`, `search`, `settings`, `sort`, `sort-asc`, `sorters`, `star`, `star-filled`, `status-error`, `status-good`, `status-info`, `status-neutral`, `status-warning`, `sun`, `trash`, `value-help`, `warning`

`eye` and `eye-off` are drawn as people: they stand for a view that others can see. Guide: [Icons](/styling/icons).

### `createIconsLoader()` {#createiconsloader}

```typescript
function createIconsLoader(options?: IconsLoaderOptions): CustomIconLoader;
```

A collection for [`presetIcons()`](https://unocss.dev/presets/icons) that reads SVG files from a folder, and loads icons by the names of [Iconify](https://iconify.design), such as `ph:truck`. It needs Node.js: use it in `uno.config.ts`, never in the browser.

```ts fragment
const shop = createIconsLoader({ iconsDir: "icons", aliases: { truck: "ph:truck" } });

// i-shop-truck, and i-shop-logo from the file icons/logo.svg
const presets = [
  ...asPresetVunor({ icons: false }),
  presetIcons({ collections: { as: (name) => bakedIcons[name], shop } }),
];
```

#### `IconsLoaderOptions`

| Option            | Default                        | Meaning                                                                                                                                                 |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aliases`         | `{}`                           | Your name → a name of Iconify with a colon, or of a file in the folder                                                                                  |
| `iconsDir`        | `".icons"`                     | The folder with your SVG files. Loaded icons are kept there too, so that the next build does not need the network                                       |
| `enableCache`     | `true`                         | `false` does not write loaded icons into the folder                                                                                                     |
| `iconifyApiUrl`   | `"https://api.iconify.design"` | Where icons are loaded from                                                                                                                             |
| `processLocalSvg` | see the meaning                | Changes the SVG of a file. By default a fixed size is removed, and every color becomes that of the text, unless the file begins with `<!-- colored -->` |
| `logger`          | failures only, on the console  | `console` tells of each icon, `false` of nothing. The type is `IconsLoaderLogger`                                                                       |

Take our own icons from [`bakedIcons`](#bakedicons), as above. `defaultAsIconAliases` has their names at Iconify: with this map as `aliases`, the build loads them from the network.

## Tags in Vue templates {#vite-subpath-asresolver}

### `AsResolver()` {#asresolver}

```typescript
import { AsResolver } from "@atscript/ui-styles/vite";

function AsResolver(): ComponentResolverObject;
```

Only for Vue: lets [`unplugin-vue-components`](https://github.com/unplugin/unplugin-vue-components) import our tags. The set-up is in [Installation](/guide/installation#asresolver), with what the [file in `dts`](/guide/installation#components-d-ts) is for.

```ts
// vite.config.ts
import { AsResolver } from "@atscript/ui-styles/vite";
import vue from "@vitejs/plugin-vue";
import Components from "unplugin-vue-components/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue(), Components({ dts: "src/components.d.ts", resolvers: [AsResolver()] })],
});
```

It finds these tags:

| Package               | Tags                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@atscript/vue-form`  | `AsForm`, `AsField`, `AsFieldScope`, `AsIterator`, `AsCollapsible`                                                                                                                                |
| `@atscript/vue-table` | `AsTableRoot`, `AsTable`, `AsWindowTable`, `AsAnalyticalTable`, `AsKpis`, `AsChart`, `AsFilters`, `AsTableActions`, `AsPresetPicker`, `AsExportButton`, `AsQuickView`, `AsFacts`, `AsStatusBadge` |
| `@atscript/vue-wf`    | `AsWfForm`                                                                                                                                                                                        |
| `@atscript/vue-aooth` | `AsConsentArray`, `AsPasswordRules`, `AsQrCode`, `AsCopy`, `AsSsoProviders`, `AsPasskey`                                                                                                          |

Import everything else yourself: the components that you put into `types` or `controls`, such as `AsInput`, and all functions.

## Finished CSS files {#pre-built-css-subpaths}

```ts
import "@atscript/ui-styles/css/all"; // everything; also as "@atscript/ui-styles/css"
import "@atscript/ui-styles/css/form"; // or one of these
import "@atscript/ui-styles/css/table";
import "@atscript/ui-styles/css/wf";
import "@atscript/ui-styles/css/aooth";
```

Take one of them, not two, and import a [CSS reset](/styling/prebuilt-css#the-reset) before it. They have no theme: colors, radius and icons are fixed. The classes for your own markup are not in them. Guide: [Pre-built CSS](/styling/prebuilt-css).

## Classes of a component {#component-class-maps}

For a stylesheet that you build by a script. An app does not need them: the preset finds the components by itself.

```typescript
/** All classes of some components, and of those that they show. Those in `exclude` are left out. */
function getComponentClasses(names: readonly string[], exclude?: ReadonlySet<string>): string[];
/** The same for `createDefaultTypes`, `createDefaultCellTypes` and `createDefaultControls`. */
function getHelperClasses(...helpers: string[]): string[];

/** A component → its own classes. */
const componentClasses: Record<string, readonly string[]>;
/** A component → the other ones that it shows, such as the dialogs of a table. */
const componentCompanions: Readonly<
  Partial<Record<AsComponentName, readonly AsComponentName[]>>
>;
/** A component → its package. */
const componentPackages: Record<string, "form" | "table" | "wf" | "aooth">;
/** A function such as `createDefaultTypes` → the components in its result. */
const helperAliases: Record<string, readonly AsComponentName[]>;

/** Finds the components in your files. `asPresetVunor()` has it. */
function createAsExtractor(opts?: AsExtractorOptions): Extractor;
```

`AsComponentName` is the type of all names of components, written with dashes: `"as-form"`. `AsExtractorOptions` has one option, the `excludeComponents` of the preset.
