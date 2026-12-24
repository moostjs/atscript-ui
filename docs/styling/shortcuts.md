# The as-\* Shortcut System

Every visual rule of our components lives in a single shortcut tree shipped by `@atscript/ui-styles` ([reference](/api/ui-styles#shortcuts)). Components emit `as-*` class names; the shortcuts turn those into vunor-primitive compositions. Once you know the tree, theming and per-state tweaks happen in one place instead of scattered across your stylesheet.

## Naming convention

Two rules cover the entire tree:

1. **`as-<concept>`** is the base shortcut. Single source of truth for that concept's visual signature.
2. **`as-<case>-<concept>`** is a case-specific variant that extends the base.

For example, descriptive helper text:

```typescript
// common shortcuts
"as-description": "text-callout text-current/65 m-0",
```

```typescript
// form shortcuts
"as-field-description": "as-description -mt-[0.2em]",
```

```typescript
// form shortcuts
"as-form-description": "as-description",
```

Consumers can repaint every description in the UI by overriding `as-description` alone — and every variant inherits the change. Same idea for `as-overlay` / `as-form-overlay` / `as-table-query-overlay`, `as-close-btn` / `as-dialog-close`, `as-cell-*` row in tables.

## Shortcut groups

Shortcuts are split into five logical groups. They merge into `allShortcuts` (what `asPresetVunor` registers by default), but you can mount them individually if you only use one package.

| Export            | What it covers                                                                                                                                                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `commonShortcuts` | Cross-package primitives: `as-description`, `as-overlay`, `as-kbd`, `as-close-btn`, `as-dialog-close`, `as-sr-only`, `as-hit-area`.                                                                                                                                                            |
| `formShortcuts`   | Form chrome: `as-form*`, `as-field*`, `as-default-field`, `as-checkbox-radio*`, `as-array*`, `as-object*`, `as-collapsible*`, `as-decimal-number*`, `as-dropdown*`, `as-ref*`, `as-action*`, `as-no-data*` (the "Not set" placeholder), `as-form-grid*`.                                       |
| `tableShortcuts`  | Table chrome: `as-table*`, `as-cell-*`, `as-column-menu*`, `as-filter-dialog*`, `as-config-dialog*`, `as-filter-field*`, `as-fpill*`, `as-orderable-list*`, `as-preset-picker*`, `as-window-table*`, `as-window-skeleton*`, `as-row-actions*`, `as-sorter*`, `as-page*`, `as-confirm-dialog*`. |
| `wfShortcuts`     | Workflow form chrome: `as-wf-form*`.                                                                                                                                                                                                                                                           |
| `aoothShortcuts`  | Aooth auth-flow field chrome ([Aooth components](/forms/aooth-components)): `as-consent-array*`, `as-copy*`, `as-password-rules*`, `as-qr-code*`, `as-sso-provider*`.                                                                                                                          |

`c8-progress*`, `as-status-badge`, `as-page*` and `as-fpill*` are for your own markup: no component of ours renders them. They work with the UnoCSS setup only, the [pre-built CSS](/styling/prebuilt-css#what-the-files-hold) does not have them.

Import them directly when you only need one:

```typescript
import { defineConfig } from "unocss";
import { commonShortcuts, formShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { mergeVunorShortcuts, vunorShortcuts } from "vunor/theme";

export default defineConfig({
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([commonShortcuts, formShortcuts]))],
});
```

Mostly you'll just use `allShortcuts`.

## Extending the tree

`mergeVunorShortcuts` accepts an array of shortcut objects and folds them into a single merged map — later entries can extend earlier ones with hover / focus / nested selectors. The standard recipe:

```typescript
import {
  allShortcuts,
  asPresetVunor,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

const appShortcuts = defineShortcuts({
  // New concept — sibling of the existing `as-*` tree
  "as-foo-extra": "scope-primary border-1 layer-0 px-$m py-$s rounded-r2 text-body",

  // Existing concept — paint over a state without forking the body
  "as-form": {
    "[&_.as-field-label]:": "uppercase tracking-wide",
  },
});

export default defineConfig({
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, appShortcuts]))],
});
```

Two patterns and when to reach for each:

- **Add a sibling shortcut** when introducing a new piece of UI. Pick a name that fits the `as-<case>-<concept>` convention if it extends an existing concept, or `as-<new-concept>` if it stands alone.
- **Extend an existing shortcut's variant map** when painting over a state (`[whenHover]`, `focus-within:`, `[&_child]:`, `[&.error]:`). Copying the whole body and tweaking it works, but it fragments the source of truth — future palette / dark-mode updates to the original won't reach your fork.

`mergeVunorShortcuts` is associative, so `[allShortcuts, appShortcuts]` and `[appShortcuts, allShortcuts]` produce different results. Order matters: **put your overrides last** so they win.

## Overriding a built-in `as-*` shortcut

Extending adds a _new_ class. Overriding repaints an _existing_ one — change the form title's weight, drop the required-field asterisk, retint a section heading — without forking the whole shortcut body. This is the most common customization once the brand palette is set.

### Wiring

Same merged-shortcuts recipe as extending. The override object goes **last** in the `mergeVunorShortcuts` array so it wins:

```ts
import {
  allShortcuts,
  asPresetVunor,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";
import { defineConfig } from "unocss";

const shortcutOverrides = defineShortcuts({
  // Append a weight onto vunor's baked `btn`.
  btn: { "": "fw-400" },
  // `as-collapsible-title` bakes `text-body-l font-600`; remap to your h3 scale.
  // `!` is needed because UnoCSS emits `font-<n>` in numeric order, so a plain
  // `font-100` would lose to the baked `font-600`.
  "as-collapsible-title": { "": "text-h3 !font-100" },
  // Form root title bakes `text-[1.54em] font-700`; map to your h2, force weight 100.
  "as-form-title": { "": "text-h2 !font-100" },
  // Remove the required-field red asterisk. `as-default-field` renders it via
  // `[&.required .as-field-label]::after { content: " *" / "" }`; `""` drops the
  // classes of that one variant, so the `::after` is not drawn.
  "as-default-field": { "[&.required_.as-field-label]:after:": "" },
});

export default defineConfig({
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, shortcutOverrides]))],
});
```

The import paths are the same as everywhere else on this page: `allShortcuts`, `asPresetVunor`, `defineShortcuts`, and `mergeVunorShortcuts` come from `@atscript/ui-styles`; `vunorShortcuts` comes from `vunor/theme` (ui-styles re-exports the other three vunor helpers but **not** `vunorShortcuts`). `defineShortcuts` is an identity/typing helper — it returns its input unchanged and only gives your editor the `TVunorShortcut` type.

### The key mechanic: append, clear or replace

When `allShortcuts` (the base) and your override both define the same `as-*` name, `mergeVunorShortcuts` merges them **per variant key**. What your value at a key does depends on its form:

| Your value at a key                                   | The built-in classes under that key |
| ----------------------------------------------------- | ----------------------------------- |
| classes (a string, an array or an object of variants) | kept; yours are appended after them |
| `""` (or `[]`)                                        | dropped: the variant is cleared     |
| `replaceShortcut("…")` (from `vunor/theme`)           | dropped; yours take their place     |

Three consequences you must internalize:

1. **You only write the one variant key you want to change.** The shortcut's other keys stay untouched — no need to copy the whole body. In the example above, `as-form-title` keeps its baked `tracking-[-0.02em]`; you only restated `text-*`/`font-*`.
2. **Appended classes land on the same element as the baked ones**, so yours must _win the CSS cascade_. Specificity is equal (both are plain utilities), so reach for `!` (important) on the property you're replacing — or replace the variant with `replaceShortcut`.
3. **A key covers every key nested below it.** `"[&:is([data-dirty])]:": ""` also drops the `"[&:is([data-dirty])]:before:"` classes, and so does a `replaceShortcut` there. The base key `""` is the empty key path: `""` on it clears the whole shortcut, and `replaceShortcut` on it replaces the whole shortcut.

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

defineShortcuts({
  "as-default-field": {
    // "(required)" in muted text instead of the red asterisk
    "[&.required_.as-field-label]:after:": replaceShortcut(
      'content-["_(required)"] text-current/60 font-400',
    ),
  },
});
```

#### Font-weight gotcha

UnoCSS emits `font-<n>` rules in **numeric order**, not source order. A plain `font-100` appended after a baked `font-600` still loses — `font-600` sorts later in the stylesheet. Force it with `!font-100`.

#### Hover keys

Every hover paint in the `as-*` shortcuts is keyed with vunor's touch-safe hover prefixes, which put it inside `@media (hover: hover)`: a mouse sees the hover, a touch screen never does, so a tapped row, menu item or header keeps no hover wash. They come from `vunor/theme`:

| Key                                        | Use for                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `[whenHover]`                              | The element's own hover.                                                                                |
| ``[`${whenHover}not-disabled:`]``          | The hover of a button that can be disabled (`as-field-remove-btn`, `as-variant-trigger`, …).            |
| `[whenHoverIdle]`                          | A hover next to an `active:` paint; it stands aside while the element is pressed.                       |
| ``[`${whenCanHover}[&_tbody_tr:hover]:`]`` | A hover in a selector of its own (`group-hover:`, a descendant's `:hover`), behind the same media gate. |

To repaint a hover, write the same key the shortcut uses, so your classes merge into its rule. The shortcut objects show the key: `Object.keys(allShortcuts["as-field-remove-btn"])` lists `"[@media(hover:hover)]:hover:not-disabled:"`, which is `` `${whenHover}not-disabled:` ``.

```ts
import { whenHover } from "vunor/theme";

defineShortcuts({
  "as-filter-field": { [whenHover]: "!border-current-hl" },
  "as-field-remove-btn": { [`${whenHover}not-disabled:`]: "!bg-current-hl/20" },
});
```

Any other key compiles to a separate rule. A plain `"hover:"` sits outside the media query: the gated rule comes later in the stylesheet and wins on a mouse unless your classes carry `!`, and on a touch screen your hover sticks after a tap. A gated key that differs from the shortcut's — `[whenHover]` on a shortcut keyed `` `${whenHover}not-disabled:` `` — weighs less than the built-in rule and loses unless it carries `!`.

#### Removing a pseudo-element

To remove a baked `::before` / `::after` (the required-field asterisk, the [change-tracking rail](/forms/change-tracking#the-default-marker-and-how-to-restyle-it)), set its variant key to `""`: its classes, `content` included, are dropped, so the pseudo-element is not drawn. Blanking the content with `!content-['']` works too.

### When to override a shortcut vs. tune the theme vs. swap a component

Three levers, smallest first:

| Goal                                                           | Lever                                               | Where                                         |
| -------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------- |
| Brand colors, radius, spacing, fingertip ladder                | `asPresetVunor({ palette, baseRadius, fingertip })` | [Theme & Palette](/styling/theme)             |
| Restyle a specific `as-*` hook (weight, asterisk, one variant) | Shortcut override (this section)                    | here                                          |
| Replace a field renderer entirely (custom widget)              | `types` / `components` map                          | [Forms — Customization](/forms/customization) |

Theme tuning is the broadest brush — it repaints everything at once and needs no shortcut knowledge. Override a shortcut when the palette is right but one visual rule isn't. Swap a component when no amount of CSS gets you there and you need different markup.

### DOs and DON'Ts

- **DO** put `!` (important) on the property you're replacing, or swap the whole variant with `replaceShortcut` — appended classes tie on specificity and may lose. **DON'T** expect `font-100` to beat a baked `font-600`.
- **DO** clear a variant (a pseudo-element included) with `""`. **DON'T** put `""` or `replaceShortcut` on the base key `""` unless you mean the whole shortcut — and remember a key clears the variants nested under it too.
- **DO** repaint a hover under the exact key the shortcut uses (`[whenHover]`, ``[`${whenHover}not-disabled:`]``, … — see [Hover keys](#hover-keys)). **DON'T** add a plain `"hover:"` key: without `!` it loses to the gated base rule on a mouse, and it sticks on touch.
- **DO** override just the one variant key you're changing. **DON'T** re-declare the whole shortcut body — you'd fork it and stop inheriting future palette / dark-mode fixes to the base.

### Overridable label / field hooks

The handful you'll reach for most when restyling form chrome:

| Shortcut               | Bakes                                | Override to…                                       |
| ---------------------- | ------------------------------------ | -------------------------------------------------- |
| `as-form-title`        | `text-[1.54em] font-700`             | remap the form header to your type scale           |
| `as-collapsible-title` | `text-body-l font-600`               | retint section headings                            |
| `as-default-field`     | layout + label/input/error variants  | repaint the required asterisk, label, or any input |
| `as-field-label`       | (via `as-default-field` `[&_label]`) | label weight / casing                              |
| `as-field-description` | `as-description` + offset            | description text styling                           |

`as-field-label`, `as-field-description`, `as-error-slot`, and `as-field-header-row` are reachable the same way. For the complete catalog of every `as-*` shortcut name, see the [`@atscript/ui-styles` API reference](/api/ui-styles#shortcuts).

### Tunable CSS custom properties

A few shortcuts read a custom property instead of baking a literal, so you can
retune them from any ancestor (`:root`, a page wrapper, a single table) without
overriding the shortcut at all:

| Property                                                 | Read by                                     | Default               | Effect                                                                                             |
| -------------------------------------------------------- | ------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| `--as-dropdown-max-w`                                    | `as-filter-field-dropdown`                  | `64em`                | Width cap of a filter field's dropdown panel.                                                      |
| `--as-inset`                                             | `as-collapsible-section`                    | `0px`                 | Horizontal padding a section breaks out of for full-bleed dividers                                 |
| `--v-fingertip-xs`, `--v-fingertip-s`, `--v-fingertip-m` | inputs, buttons, menu items, table controls | the `fingertip` steps | Tap-target sizes — see [Tap targets on touch screens](/styling/theme#tap-targets-on-touch-screens) |

```css
/* Narrow every filter dropdown in a dense page. */
.dense-page {
  --as-dropdown-max-w: 42em;
}
```

The dropdown is always additionally capped by `--reka-popper-available-width`,
the space measured to the viewport edge — raising `--as-dropdown-max-w`
can never push the panel off-screen.

## Composing with vunor primitives

When you add a new `as-*` shortcut and want it to inherit palette, dark mode, and scope tinting, compose its body from vunor primitives instead of pixel literals or hex colors. The library's own shortcut tree follows the same approach — that's what lets a single `palette.colors.primary` change in `presetVunor()` repaint everything downstream. If you'd rather hardcode values in a particular shortcut, that's fine too; just know that shortcut won't follow palette changes.

| Intent                          | vunor primitive                                                     | Hardcoded equivalent                                   |
| ------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------ |
| Gap / padding / margin          | spacing tokens `$xxs..$xxl`                                         | `gap-[8px]`, `px-[12px]`                               |
| Control heights / touch targets | `h-fingertip-xs/s/m/l/xl`                                           | `h-[32px]`                                             |
| Body / secondary / title text   | `text-body`, `text-callout`, `text-body-l`                          | `text-[length:13px]`                                   |
| Icon-glyph sizing               | em-based `text-[1em]`, `text-[1.25em]`                              | `w-[16px] h-[16px]`                                    |
| Elevated surfaces               | `shadow-popup`, `popup-card`                                        | custom box-shadow                                      |
| Borders (default)               | `border-1` alone — color comes from active surface/layer            | `border-grey-200 dark:border-grey-800`                 |
| Focus rings                     | `current-outline-hl outline i8-apply-outline`                       | `[box-shadow:0_0_0_3px_...]`                           |
| Button / clickable surfaces     | `c8-filled / c8-flat / c8-outlined / c8-light / c8-chrome`          | custom hover/active rules                              |
| Inputs (bordered)               | `border-1 layer-0 current-outline-hl` + `i8-apply-outline` on focus | `i8-input i8-apply-border` (leaks scope color as fill) |

The benefit of routing through these primitives is that a single `palette.colors.primary` change in `presetVunor()` repaints everything downstream. Pick whichever side of the table fits the level of theme-awareness you want for that particular shortcut.

## Example shortcut bodies

A few real entries from the source so the patterns are concrete.

### Form error banner

```typescript
// form shortcuts
"as-form-error":
  "scope-error surface-50 border-1 rounded-r2 px-$m py-$s mb-$s text-callout text-current-hl flex items-center gap-$s",
```

- `scope-error` activates the error palette branch — every `current-*` / `surface-*` / `border-*` resolves through error scope.
- `surface-50` paints the banner background in a tinted scope variant.
- `border-1` alone — vunor pulls the border color from the active surface.
- `text-current-hl` uses the highlighted variant of the active text color (error red).

### Table number cell

```typescript
// table shortcuts
"as-cell-decimal": "text-right tabular-nums font-mono",
```

A minimal shortcut. Right-alignment plus tabular-numerals so numbers in a column align by decimal. No color, no spacing — those come from the row's parent `as-window-table` chrome.

### Close button with state map

```typescript
// common shortcuts
"as-close-btn": {
  "":
    "inline-grid place-items-center size-fingertip-s p-0 border-0 " +
    "bg-transparent text-current/80 cursor-pointer leading-none rounded-base " +
    "flex-shrink-0 transition-colors duration-120 text-[1.25em]",
  [whenHover]: "layer-2 text-current",
},
"as-dialog-close": "as-close-btn ml-auto",
```

The object-form syntax lets a shortcut declare its base body under `""` and then add variant bodies (`[whenHover]`, `"focus-visible:"`, `"[&_.icon]:"`). Consumers paint over a single state without forking the body. `whenHover` is vunor's touch-safe hover key — see [Hover keys](#hover-keys).

### Progress button — `c8-progress`

```typescript
// shortcuts/common/c8-progress.ts
"c8-progress": "relative overflow-hidden",
"c8-progress-fill":
  "absolute inset-y-0 left-0 w-0 bg-black/20 animate-[as-progress-fill_var(--progress-duration,4s)_linear_forwards]",
"c8-progress-label": "relative",
```

`c8-progress` turns any `c8-*` clickable surface into a self-filling
progress button — the kind of "I'll fire when the bar reaches the
end, but click me to fire now" control used by auto-redirect skip
buttons, hold-to-confirm CTAs, and timed confirmations. The 3-class
API:

```html
<button
  class="c8-filled scope-primary c8-progress h-fingertip-m px-$m"
  :style="{ '--progress-duration': '4000ms' }"
>
  <span class="c8-progress-fill" />
  <span class="c8-progress-label">Confirm</span>
</button>
```

- `c8-progress` composes on top of any `c8-*` base (`c8-filled`,
  `c8-flat`, `c8-light`, …). It adds `relative overflow-hidden` so
  the fill clips to the button's rounded corners.
- `c8-progress-fill` is absolutely positioned out of flow and
  animates `width 0% → 100%` over `--progress-duration` (set as an
  inline style on the host). `bg-black/20` is a uniform darken
  overlay that works on any underlying surface in both light and
  dark themes.
- `c8-progress-label` is in-flow `relative` — it sits above the
  absolute fill via source order. Required (not optional): without
  an in-flow child the button collapses to its padding box.

The animation is driven by `@keyframes as-progress-fill`, registered
once as a UnoCSS preflight by `asPresetVunor`. Consumers don't have
to register anything beyond installing the preset. The
[pre-built CSS](/styling/prebuilt-css#what-the-files-hold) does not have
these classes.

### Default form field, deep selectors

```typescript
// form shortcuts
"as-default-field": {
  "": "as-grid-item flex flex-col gap-$xs relative",
  "[&_label]:": "font-600",
  "[&.required_.as-field-label]:after:":
    'content-["_*"] scope-error text-current-hl font-700 ml-[0.1em]',
  "[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea)]:": inputBase,
  "[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):focus]:":
    "current-border-hl outline i8-apply-outline",
  "[&.error_:is(input:not([type=checkbox]):not([type=radio]),select,textarea)]:":
    "scope-error current-border-hl border-current",
},
```

This is what makes form fields styleable through one shortcut. The base body lays out the field; the variant map styles every input element inside it (`:is(input, select, textarea)`) with consistent focus and error states. To restyle every input in your forms uniformly, override the relevant variant key in your merged shortcuts — that's typically less work than passing `:class` per-field.

::: warning Comma-separated arbitrary variants
Comma-separated selector lists silently break the `dark:` qualifier — UnoCSS only prefixes `.dark ` onto the first selector. Wrap the inner list in `:is(...)` so the variant resolves to a single selector and theme-aware rules apply uniformly.

Same pitfall with nested attribute selectors: `[&_tr[data-state=checked]]:` silently fails. Wrap the inner attribute selector in `:is(...)`:

```typescript
"[&_tbody_tr:is([data-state=checked])]:": "scope-primary bg-current-hl/15",
```

:::

## Class extractor & safelisting

Two pieces handle "which `as-*` classes ship in the consumer's CSS":

- **`componentClasses`** — pre-computed `Record<kebab-name, string[]>` mapping each component (e.g. `as-form`, `as-filter-dialog`) to every class its template emits. Generated at our build time from the source.
- **`helperAliases`** — pre-computed `Record<helperName, kebab-name[]>` for the default-bundle helpers (`createDefaultTypes`, `createDefaultControls`, `createDefaultCellTypes`). A call to `createDefaultControls()` in your code pulls in classes for every default it wires up.

The custom extractor that `asPresetVunor()` registers walks your source for these signals:

1. Subpath imports — `from "@atscript/vue-form/as-input"` (`@atscript/react-form/as-input`).
2. Imports by name — `import { AsInput } from "@atscript/vue-form"` (`@atscript/react-form`).
3. Tags — `<AsInput>`, `<as-input>`.
4. Helper calls — `createDefaultControls()`, `createDefaultTypes()`.

For each match it adds the corresponding kebab name to the safelist and pulls in `componentClasses[name]`. You don't have to safelist anything manually unless you reference a class via a string that the extractor can't see (e.g. `@ui.form.prefix.icon: 'i-as-star'` in a `.as` file).

Component templates name only `as-*` classes, plus markers such as `group` that emit no CSS. A utility a component needs sits inside a shortcut — visually hidden, screen-reader-only text uses `as-sr-only` — so these class lists are complete.

For full manual control:

```typescript
import { getComponentClasses, getHelperClasses, asPresetVunor } from "@atscript/ui-styles";

export default defineConfig({
  presets: asPresetVunor({}),
  safelist: [
    ...getComponentClasses(["as-form", "as-input", "as-select"]),
    ...getHelperClasses("createDefaultTypes"),
  ],
});
```

`getComponentClasses(kebabNames, exclude?)` returns a deduped class array for the named components (companions included; an optional `ReadonlySet` of names to exclude prunes them and everything reachable only through them). `getHelperClasses(...helperNames)` does the same for the helper aliases.

### Excluding defaults you swapped out

If you replaced one of our default components with your own, the default's classes still ship by default — the extractor sees `createDefaultControls(` in your source and assumes you want the whole bundle. Drop them with `excludeComponents`:

```typescript
asPresetVunor({
  excludeComponents: ["as-filter-dialog", "as-config-dialog"],
});
```

After this, your custom `MyFilterDialog` renders normally, but the unused `as-filter-dialog-*` styles never make it into the bundle.

## Next steps

- [Pre-built CSS](/styling/prebuilt-css) — opt out of UnoCSS entirely (loses dynamic theming).
- [Theme & Palette](/styling/theme) — change colors and radius so the tree restyles itself.
