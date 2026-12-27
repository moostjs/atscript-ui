# Change the style of a part, and style your own markup

An `as-*` class is a UnoCSS **shortcut**: a name with a map of states, and utility classes under each. Needs the [set-up with UnoCSS](../SKILL.md#unocss). Colors and sizes for all: [theming.md](theming.md). Other markup: the component maps of `atscript-ui-forms` / `atscript-ui-tables`. Plain CSS (`.as-form-title { … }`) works for a single detail, but does not follow theme and dark mode.

## Overriding a built-in shortcut

```ts
// uno.config.ts
import {
  allShortcuts,
  asPresetVunor,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { replaceShortcut, vunorShortcuts, whenHover } from "vunor/theme";

const changes = defineShortcuts({
  // a lighter title above each form
  "as-form-title": { "": "!font-400" },
  // no star at required fields
  "as-default-field": { "[&.required_.as-field-label]:after:": "" },
  // another hover
  "as-filter-field": { [whenHover]: "!border-current-hl" },
  // the hover of a button that can be disabled
  "as-field-remove-btn": { [`${whenHover}not-disabled:`]: "!bg-current-hl/20" },
  // the loading overlay, made anew
  "as-overlay-icon": replaceShortcut("i-as-loading text-[2em]"),
  // a name of your own
  "order-card": "layer-1 border-1 rounded-r2 p-$m flex flex-col gap-$s",
});

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, changes]))], // yours last
});
```

| #   | Rule                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Merging is by key.** `""` holds the classes that always apply; other keys are states or parts inside. Write only the key that you change, exactly as it is written there.                             |
| 2   | **Your value decides what happens to ours under that key:** classes → added; `""` → ours are removed; `replaceShortcut("…")` of `vunor/theme` → removed, yours in place.                                |
| 3   | **Removing reaches all keys nested in that key.** On the key `""` it removes the whole style with all its states.                                                                                       |
| 4   | **An added class has to win: write `!`.** Yours and ours are on the same element, and UnoCSS decides the order. Font weights are written by number, so a plain `font-400` always loses to a `font-600`. |
| 5   | **Hover has its own keys**: ours apply only where a mouse can hover. Use the same key as we do. A plain `"hover:"` loses on a computer without `!`, and sticks after a tap on a phone.                  |
| 6   | **A comma list goes into `:is(…)`**: `"[&_:is(input,textarea)]:"`. `"[&_input,textarea]:"` styles every textarea of the app.                                                                            |
| 7   | `vunorShortcuts`, `replaceShortcut`, `whenHover`, `whenHoverIdle`, `whenCanHover` come from `vunor/theme`; `defineShortcuts`, `mergeVunorShortcuts` from `@atscript/ui-styles`.                         |

**Find the name** in the developer tools: it is the class of the element. Its keys: `console.log(allShortcuts["as-default-field"])` in a Node script or the config.

| Name                                                       | Part                                                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `as-form-title`, `as-collapsible-title`                    | title of a form, of a section                                                                        |
| `as-default-field`                                         | a field with its input, star, focus ring and bar of a changed field (`[&:is([data-dirty])]:before:`) |
| `as-field-label`, `as-field-description`, `as-error-slot`  | label, help text, error of a field                                                                   |
| `as-submit-btn`, `as-array-add-btn`, `as-field-remove-btn` | buttons of a form                                                                                    |
| `as-description`                                           | all help texts; `as-form-description` and others are built on it, so a change reaches them           |
| `as-close-btn`, `as-overlay`, `as-kbd`                     | × of dialogs, loading overlay, a key                                                                 |
| `as-table`, `as-th-…`, `as-td-…`, `as-cell-…`              | table, head, cells                                                                                   |
| `as-filter-…`, `as-config-…`, `as-preset-…`, `as-window-…` | filters, settings, saved views, window table                                                         |
| `as-wf-form-…`, `as-wf-finish-…`                           | workflow error, wait, end                                                                            |

## Sizes set with CSS

Set them on any element around the component:

| Variable              | Default | Effect                                                                     |
| --------------------- | ------- | -------------------------------------------------------------------------- |
| `--as-dropdown-max-w` | `64em`  | greatest width of the dropdown of a filter; never leaves the screen        |
| `--as-inset`          | `0px`   | how far the lines between sections reach out, to the edge of a padded card |
| `--v-fingertip…`      |         | heights: [theming.md](theming.md#tap-targets-on-touch-screens)             |

## The font of numbers

All numbers and amounts (cells, totals, key figures, charts, number fields, counts) are built on one shortcut, `as-digits`: the font of the page, digits of one width.

- **Another font**, with UnoCSS or the pre-built stylesheet: `:root { --as-digits-font: ui-monospace, Menlo, Consolas, monospace; }`.
- **More than the font** (UnoCSS only): `"as-digits": "font-mono tracking-tight"` in the map of changes. Bold totals stay bold; `!font-400` makes them light too.
- Numbers in own markup: class `as-digits`. Never set the font per cell or per component.

## Own markup

With UnoCSS only. These follow the theme and dark mode; colors, pixels and `grey-200` of your own do not.

| For                            | Classes                                                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| color of a part and all inside | `scope-primary`, `scope-error`, `scope-good`, `scope-warn`, `scope-neutral`; then `text-current-hl`, `bg-current-hl/10`, `border-current-hl` |
| background                     | `layer-0` … `layer-3`, `surface-50`, `surface-100`                                                                                           |
| buttons                        | `btn` with a scope and `c8-filled`, `c8-flat`, `c8-outlined`, `c8-light` or `c8-chrome`. No `text-*` on `c8-filled`: change the scope        |
| border                         | `border-1` alone: the color comes from the background                                                                                        |
| gaps                           | `p-$m`, `gap-$s`: `$xxs` `$xs` `$s` `$m` `$l` `$xl` `$xxl`                                                                                   |
| height, text                   | `h-fingertip-m`, `text-body`, `text-callout`, `text-body-l`                                                                                  |
| radius, shadow, focus          | `rounded-base`, `shadow-popup`, `focus-visible:` with `outline i8-apply-outline current-outline-hl`                                          |

Ready parts: `as-status-badge` with a scope (`<span class="as-status-badge scope-good">paid</span>`; with an icon it is the component `<AsStatusBadge status="good">` of the tables); above a table `as-page-header`, `as-page-header-title`, `as-page-header-actions`, `as-page-toolbar`, `as-page-search`; a filter as a pill `as-fpill`, `as-fpill-label`, `as-fpill-chip`.

A button that fills up, for an action that starts by itself (the timer is yours, both spans are needed, default `4s`):

```html
<button
  type="button"
  class="btn c8-filled scope-primary c8-progress"
  style="--progress-duration: 4000ms"
>
  <span class="c8-progress-fill"></span>
  <span class="c8-progress-label">Confirm</span>
</button>
```

## A stylesheet made by a script

`createAsBaseUnoConfig(options)` gives `{ presets, shortcuts }` without the search for components; name the classes yourself: `safelist: getComponentClasses(["as-form", "as-input"])`, `getHelperClasses("createDefaultTypes")`. An app does not need them.
