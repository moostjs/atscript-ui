---
outline: deep
---

# Bundle Optimization

atscript-ui ships a lot of UI — form fields, table chrome, four dialogs, workflow forms — but your app should only pay for what it actually renders. The delivery contract is simple: **don't tag it and you don't ship its JS; don't open it and you don't download it; don't use it and its CSS is never generated.** This page explains the mechanics behind that promise and the knobs for trimming further.

## How JS is delivered

### Per-component subpaths

::: vue

Every `@atscript/vue-*` package is published code-split per component, and every public component has its own subpath export:

```typescript
import AsTableRoot from "@atscript/vue-table/as-table-root";
import AsInput from "@atscript/vue-form/as-input";
import AsWfForm from "@atscript/vue-wf/as-wf-form";
```

`AsResolver()` from `@atscript/ui-styles/vite` resolves template tags to exactly these subpaths — tag `<AsTableRoot>` and only `as-table-root`'s chunk graph enters your bundle. Nothing else from the package rides along. See [Installation](/styling/installation) for the resolver setup.

Barrel imports (`import { AsInput } from "@atscript/vue-form"`) are also safe: every package declares `sideEffects` (`false`, or `["**/*.css"]` for the packages that ship styles), so named imports tree-shake on webpack-class bundlers as well as Rollup/Vite. Subpath imports and `AsResolver()` remain the recommended pattern — they don't depend on the bundler's tree-shaking quality at all.

:::

::: react

Every `@atscript/react-*` package is published code-split per component, and every component has its own subpath export:

```tsx
import { AsForm } from "@atscript/react-form/as-form";
import { AsInput } from "@atscript/react-form/as-input";
import { AsTableRoot } from "@atscript/react-table/as-table-root";
import { AsWfForm } from "@atscript/react-wf/as-wf-form";
```

Imports from the package itself (`import { AsInput } from "@atscript/react-form"`) are as good for a production build: the packages declare `sideEffects: false`, so a bundler leaves out what you don't name. The subpaths help where nothing is left out, in a test runner or a dev server that loads whole packages.

### Name only the fields you use

`createDefaultTypes()` names every default field, so all of them are in the bundle. An app with a few kinds of fields can write the map itself:

```tsx
import { AsForm, AsInput, AsNumber, AsObject, useAsFormDef } from "@atscript/react-form";
import type { TAsTypeComponents } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types: TAsTypeComponents = { text: AsInput, number: AsNumber, object: AsObject };

export function ContactForm() {
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} />;
}
```

A field whose type is not in the map shows "No component for type …" in place of its control: keep an entry for every type your forms reach ([the list](/forms/field-types)).

:::

::: vue

### Lazy dialogs in `<AsTableRoot>`

`<AsTableRoot>` splits its dialogs by likelihood of use:

| Dialog               | Loading                                                  | Trigger                                   |
| -------------------- | -------------------------------------------------------- | ----------------------------------------- |
| `AsConfirmDialog`    | static — tiny, core to the `prompt()` / confirm path     | always mounted                            |
| `AsConfigDialog`     | lazy (`defineAsyncComponent` behind a first-open latch)  | first time the config dialog opens        |
| `AsFilterDialog`     | lazy, first-open latch                                   | first time a filter dialog opens          |
| `AsPresetDialog`     | lazy, first-open latch                                   | first time the preset dialog opens        |
| `AsActionFormDialog` | lazy, mounted only when an action declares an input form | table def contains an `@InputForm` action |

A user who never opens the config dialog never downloads its chunk. `AsActionFormDialog` matters most: it wraps `<AsForm>` and pulls in the whole `@atscript/vue-form` runtime, so this lazy boundary is what keeps vue-form out of table-only apps. It is deliberately **not** exported from the `@atscript/vue-table` main entry — eager-loading or overriding goes through the dedicated subpath (`@atscript/vue-table/as-action-form-dialog`).

Assigning a component to `controls.configDialog` / `controls.filterDialog` / `controls.presetDialog` / `controls.actionFormDialog` opts that dialog into **eager** mounting — your replacement (or the pre-seeded default) is in the static import graph and ships up front. That's the trade-off of overriding chrome; see [Customization](/tables/customization) for the controls map.

### Cell renderers ride behind `<AsTable>`, not `<AsTableRoot>`

`<AsTableRoot>` is renderless — an app that renders its own list or cards inside its slot ships **no** cell renderers, header chrome, or row-action menus. Those enter the graph through:

- `<AsTable>` / `<AsWindowTable>` — pull in the row-actions cell (`AsRowActions`), the fallback cell (`AsTableCellValue`), and the header cell.
- `createDefaultCellTypes()` — pulls in the typed renderers (`AsCellDate`, `AsCellNumber`, `AsCellArray`, `AsCellJson`, `AsCellUnion`).

:::

::: react

### Dialogs of a table

`<AsTableRoot>` splits its dialogs by likelihood of use:

| Dialog               | Its code is                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| `AsConfirmDialog`    | in the bundle: it is small, and asks before an action                   |
| `AsConfigDialog`     | loaded when it is first opened                                          |
| `AsFilterDialog`     | loaded when it is first opened                                          |
| `AsPresetDialog`     | loaded when it is first opened                                          |
| `AsActionFormDialog` | loaded for a table with an action that has an input form (`@InputForm`) |

A user who never opens the settings never downloads them. A dialog you give in `controls` is in the bundle that imports it. `null` leaves a dialog out, for a table that never opens it: `configDialog: null` in `controls`.

Loading such a chunk can fail, when the network is gone or a new release has removed the old files: see [When a request fails](/tables/own-ui-react#when-a-request-fails).

### Cells come with `<AsTable>`

`<AsTableRoot>` renders no markup, so an app with a list or cards of its own inside has **no** cells, headers or menus of ours in its bundle. They come with:

- `<AsTable>` / `<AsWindowTable>` — the header cell, the cell with a row's actions (`AsRowActions`) and the one that shows a text (`AsTableCellValue`).
- `createDefaultCellTypes()` — the cells by type (`AsCellDate`, `AsCellNumber`, `AsCellArray`, `AsCellJson`, `AsCellUnion`). An app that uses a few of them can write the map itself, as with the fields above.

:::

## How CSS is emitted (UnoCSS path)

The UnoCSS path is the optimization path: the preset registers an extractor (`createAsExtractor`, wired automatically by `asPresetVunor()`) that scans **your** source and safelists only the classes of components you actually use. The pre-built CSS bundles are the compatibility path — per-branch granularity (`css/form`, `css/table`, …), lazy chrome always included, no per-component trimming. See [Pre-built CSS](/styling/prebuilt-css); the rest of this section applies to the UnoCSS path only.

### The four match channels

A component's classes enter the safelist when your source matches any of:

::: vue

| Channel        | Example                                                                         |
| -------------- | ------------------------------------------------------------------------------- |
| Subpath import | `import AsTableRoot from "@atscript/vue-table/as-table-root"`                   |
| Barrel import  | `import { AsFilterDialog } from "@atscript/vue-table"`                          |
| Template tag   | `<AsTableRoot>` or `<as-table-root>`                                            |
| Helper call    | `createDefaultTypes()` / `createDefaultControls()` / `createDefaultCellTypes()` |

:::

::: react

| Channel        | Example                                                 |
| -------------- | ------------------------------------------------------- |
| Subpath import | `import { AsForm } from "@atscript/react-form/as-form"` |
| Import by name | `import { AsForm } from "@atscript/react-form"`         |
| Tag            | `<AsForm>`                                              |
| Helper call    | `createDefaultTypes()`, `createDefaultCellTypes()`      |

:::

No match in any channel → the component's classes never reach the generated stylesheet.

### Companions: CSS is eager where JS is lazy

::: vue

The generated class maps split a component's footprint in two: `componentClasses[name]` holds only the component's **own** classes; `componentCompanions[name]` lists the tracked components it renders or lazy-mounts. The extractor expands companions recursively — so matching `<AsTableRoot>` safelists the classes of all its companions, including the lazily loaded dialogs and the cell / header / filter chrome.

This asymmetry is deliberate: a lazy JS chunk arrives at runtime, long after the CSS build finished, so its classes must be in the stylesheet up front or the dialog would render unstyled on first open. The cost is dead CSS in apps that never open those dialogs — which is exactly what `excludeComponents` is for.

:::

::: react

A component is safelisted together with the ones it renders: matching `<AsWfForm>` also brings the classes of the form inside it, and `<AsTableRoot>` those of its dialogs. An array of the type can pull a whole set of fields into the page at run time, long after the CSS was built, so what a component _may_ render counts. The cost is CSS for fields no form of yours has and dialogs no table of yours opens, which is what `excludeComponents` is for.

:::

### `excludeComponents`

Pass kebab-case component names to `asPresetVunor()` (or `createAsExtractor()` directly) to veto components from the safelist. Each companion is vetoed independently, including through expansion chains:

:::: vue

```typescript
// uno.config.ts — app mounts <AsTableRoot> but never opens the built-in dialogs
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  presets: asPresetVunor({
    excludeComponents: [
      "as-config-dialog",
      "as-filter-dialog",
      "as-preset-dialog",
      "as-action-form-dialog",
    ],
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

Excluding a component also prunes everything reachable **only** through it — in a `<AsTableRoot>`-only app, excluding `as-filter-dialog` also drops the value-help window-table chrome that nothing else pulls in. A companion that's still reachable through another kept component stays in.

::: warning Exclusion is build-wide and absolute
`excludeComponents` wins over every match channel: tagging `<AsFilterDialog>` directly or importing it elsewhere in the app still emits nothing while it's excluded. Only exclude components that **no** screen in the app renders — otherwise that screen renders unstyled.
:::

::::

:::: react

```typescript
// uno.config.ts — no form of the app has an array, a union or a tuple
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  presets: asPresetVunor({
    excludeComponents: ["as-array", "as-union", "as-tuple"],
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

What is reachable **only** through an excluded component goes too. What another one still renders stays.

::: warning Exclusion is build-wide and absolute
`excludeComponents` wins over every match: a component that is imported or tagged somewhere still gets no styles while it is excluded. Exclude only what **no** screen of the app renders.
:::

::::

### Mount only the shortcut branches you use

The shortcut tree is also split per branch: `commonShortcuts`, `formShortcuts`, `tableShortcuts`, `wfShortcuts`, `aoothShortcuts` — with `allShortcuts` as the merge. A forms-only app can register a narrower tree:

```typescript
import { commonShortcuts, formShortcuts, mergeVunorShortcuts } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([commonShortcuts, formShortcuts]))],
});
```

With the extractor in place this is belt-and-braces — unmatched shortcuts don't generate CSS anyway — but it bounds what _can_ be emitted and speeds up shortcut resolution.

## Recipes

### A list or cards of your own in `<AsTableRoot>`

You use `<AsTableRoot>` for the query, the filters and the pages, but render your own list. The JS is already minimal. For the CSS, exclude the dialogs and the parts of a table you don't render:

```typescript
asPresetVunor({
  excludeComponents: [
    // dialogs you never open
    "as-config-dialog",
    "as-filter-dialog",
    "as-preset-dialog",
    "as-action-form-dialog",
    // cell / header / row chrome you don't render
    "as-table-header-cell",
    "as-table-cell-value",
    "as-row-actions",
    "as-column-menu",
    "as-filter-field",
    "as-filter-input",
    "as-cell-array",
    "as-cell-date",
    "as-cell-json",
    "as-cell-number",
    "as-cell-union",
  ],
});
```

Keep `as-confirm-dialog` if you use `prompt()` or actions with a question: it's always mounted.

### Forms-only app

Don't import a table package anywhere, and nothing of a table enters the JS.

Mount `commonShortcuts` + `formShortcuts` instead of `allShortcuts` (snippet above). No `excludeComponents` needed — the extractor never matches table components in the first place. On the no-UnoCSS path the equivalent is the `css/form` bundle — see [Pre-built CSS](/styling/prebuilt-css).

### Custom cells while keeping `<AsTable>`

You render `<AsTable>` with your own cell components in `types` and never call `createDefaultCellTypes()`. **JS is automatic:** the cells by type only enter the bundle through that helper. `AsTableCellValue` and `AsRowActions` still ride along. **CSS is not automatic:** `as-table-root` brings the classes of all cells, so exclude them — your editor completes the names:

```typescript
asPresetVunor({
  excludeComponents: [
    "as-cell-array",
    "as-cell-date",
    "as-cell-json",
    "as-cell-number",
    "as-cell-union",
  ],
});
```

Add `as-table-cell-value` / `as-row-actions` to the list only if you've replaced those too — by default they still render.

### `<AsWfForm>` with a narrower `types`

Matching `as-wf-form` safelists the classes of every default field component as companions. A narrower `types` map takes effect at run time, after the stylesheet was built, so the CSS can't follow it: exclude the default fields no form in the app renders.

```typescript
asPresetVunor({
  excludeComponents: [
    "as-array",
    "as-date",
    "as-datetime",
    "as-decimal",
    "as-multi-select",
    "as-ref",
    "as-select",
    "as-time",
    "as-tuple",
    "as-union",
  ],
});
```

Keep every field component some form still reaches through its type — a field of an excluded type renders unstyled.

::: vue

### Replaced a default — shed its styles

You swapped the filter dialog for your own via `controls.filterDialog` (see [Customization](/tables/customization)). Your component now mounts eagerly and carries its own styles; the default's classes are dead weight:

```typescript
asPresetVunor({
  excludeComponents: ["as-filter-dialog"],
});
```

The same applies to any replaced default component — `as-input` after swapping the form text field, `as-row-actions` after a design-system row menu, and so on.

:::

::: react

### Replaced a default — shed its styles

A component that you replaced everywhere, `as-input` after swapping the text field for the one of your design system, still has its styles in the stylesheet when you call `createDefaultTypes()`. Exclude it:

```typescript
asPresetVunor({
  excludeComponents: ["as-input"],
});
```

:::

## DOs and DON'Ts

::: vue

- **DO** import via subpaths or tag via `AsResolver()` — **DON'T** deep-import `@atscript/vue-table/as-action-form-dialog` eagerly at the app entry "just in case"; it re-bundles the entire `@atscript/vue-form` runtime into table-only screens.
- **DO** let the dialogs lazy-load — **DON'T** seed `controls.X` with the default dialog component unless you deliberately want eager loading.
- **DO** pass only your actual overrides in `:controls` — **DON'T** pass `createDefaultControls()` wholesale; it statically imports the dialogs and flips them to eager. Every dispatch site falls back to its built-in internally.

:::

- **DO** pass `excludeComponents` for replaced or never-used chrome — **DON'T** expect the pre-built CSS bundles to trim per component; they only split per branch.
- **DO** verify an exclusion app-wide before adding it — **DON'T** exclude a component any screen still renders; exclusion overrides direct matches and that screen will render unstyled.
- **DO** mount only the shortcut branches your app uses — **DON'T** hand-maintain a manual `safelist` for `as-*` classes; the extractor already covers every supported usage channel.

## See also

- [Styling — Installation](/styling/installation) — the UnoCSS setup this page builds on.
- [Pre-built CSS](/styling/prebuilt-css) — the no-UnoCSS path and its trade-offs.

- [Tables — Customization](/tables/customization) — the `controls` map.

- [API — @atscript/ui-styles](/api/ui-styles) — `asPresetVunor`, `createAsExtractor`, the class/companion maps, shortcut groups.
