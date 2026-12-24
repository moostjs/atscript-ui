The `as-*` shortcut tree, how to read it, and how to extend it without forking. All extensions go through `mergeVunorShortcuts` + `defineShortcuts`; the shortcut body is always a string of vunor primitives.

## Contents

- [Naming convention](#naming-convention)
- [Four shortcut groups](#four-shortcut-groups)
- [Group contents](#group-contents)
- [Reading a shortcut's body](#reading-a-shortcuts-body)
- [Composing from vunor primitives (recommended)](#composing-from-vunor-primitives-recommended)
- [Extending the shortcut tree](#extending-the-shortcut-tree)
- [Overriding a built-in shortcut](#overriding-a-built-in-shortcut)
- [Variant overrides](#variant-overrides)
- [Tunable CSS custom properties](#tunable-css-custom-properties)
- [Change-tracking (`data-dirty`) hooks](#change-tracking-data-dirty-hooks)
- [Reka-UI state attributes](#reka-ui-state-attributes)
- [excludeComponents — drop unused classes](#excludecomponents--drop-unused-classes)
- [Component class maps](#component-class-maps)
- [createAsExtractor — when to call directly](#createasextractor--when-to-call-directly)

## Naming convention

| Pattern                | Meaning                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `as-<concept>`         | Base concept (e.g. `as-description`, `as-overlay`, `as-close-btn`, `as-field`, `as-table`, `as-form`)                      |
| `as-<case>-<concept>`  | Variant extending the base (e.g. `as-form-description` extends `as-description`, `as-dialog-close` extends `as-close-btn`) |
| `as-<concept>-<part>`  | A part of a composite concept (e.g. `as-form-title`, `as-fpill-chip`, `as-table-checkbox-tick`)                            |
| `as-<concept>-<state>` | A state variant (`as-fpill-active`, `as-fpill-label-active`, `as-table-row-active`)                                        |

The case-prefix pattern is the customization handle: overriding `as-form-description` restyles error/help text only inside forms; overriding `as-description` restyles it everywhere. Pick the narrowest extension point that fits the requirement.

## Four shortcut groups

`@atscript/ui-styles` exports four merged shortcut groups plus an `allShortcuts` super-merge.

```typescript
import {
  commonShortcuts, // shared base concepts
  formShortcuts, // <AsForm>, <AsField>, …
  tableShortcuts, // <AsTable>, <AsFilters>, …
  wfShortcuts, // <AsWfForm>
  allShortcuts, // merge of all four — pass to vunorShortcuts()
} from "@atscript/ui-styles";
```

Each is a `TVunorShortcut[]` (re-exported `TVunorShortcut` type from `vunor/theme`). `allShortcuts` is the standard entry point — only spread the individual groups when you intentionally want a subset (e.g. forms-only without table CSS in the bundle). `allShortcuts = mergeVunorShortcuts([commonShortcuts, formShortcuts, tableShortcuts, wfShortcuts])`.

## Group contents

Representative top-level concepts per group. (Not exhaustive — read the directory for the full list.)

| Group             | Concepts (selected)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `commonShortcuts` | `as-kbd`, `as-description`, `as-sr-only`, `as-overlay`, `as-overlay-icon`, `as-close-btn`, `as-dialog-close`, `as-hit-area` (transparent `::after` tap target, ≥ the `xs` fingertip step; host must be positioned), `c8-progress` / `c8-progress-fill` / `c8-progress-label`                                                                                                                                                                                                                                                                                                                                                                                                             |
| `formShortcuts`   | `as-form`, `as-form-title`, `as-form-description`, `as-form-error`, `as-form-overlay`, `as-form-grid`, `as-default-field`, `as-field-label`, `as-field-input-row`, `as-field-description`, `as-field-remove-btn`, `as-select-wrap`, `as-checkbox-field`, `as-radio-group`, `as-array`, `as-collapsible`, `as-object`, `as-ref`, `as-action`, `as-no-data` ("Not set" placeholder: technical optional fields, optional multiselect / tags), `as-decimal-number`, `as-dropdown`                                                                                                                                                                                                            |
| `tableShortcuts`  | `as-table`, `as-th-*`, `as-td-*`, `as-table-scroll-container`, `as-table-outer-wrap`, `as-table-sticky`, `as-table-stretch`, `as-table-checkbox`, `as-table-row-active`, `as-table-empty`, `as-table-loading`, `as-table-error`, `as-table-query-overlay`, `as-cell-number`, `as-cell` (number/date/json/string/...), `as-fpill`, `as-page`, `as-column-menu`, `as-preset-picker`, `as-preset-dialog`, `as-filter-dialog`, `as-filter-field`, `as-filters-overflow*`, `as-config-dialog`, `as-config-tab`, `as-confirm-dialog`, `as-action-form`, `as-orderable-list`, `as-row-actions`, `as-sorter`, `as-table-actions`, `as-window-table`, `as-window-skeleton`, `as-window-scrollbar` |
| `wfShortcuts`     | `as-wf-form-error`, `as-wf-form-loading`, `as-wf-finish`, `as-wf-finish-message`, `as-wf-finish-actions`, `as-wf-finish-primary`, `as-wf-finish-option`, `as-wf-finish-skip` / `-fill` / `-label`, `as-wf-finish-countdown`                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

`c8-progress*`, `as-status-badge`, `as-page*` and `as-fpill*` are for the app's own markup: no component renders them. UnoCSS setup only — the pre-built CSS does not have them ([prebuilt-css.md](prebuilt-css.md#what-the-files-hold)).

Each group also re-exports its per-file slices (e.g. `asFormShortcuts`, `asFieldShortcuts`, `asTableShortcuts`, `asCellShortcuts`, …) so you can compose a subset preset by hand if needed.

## Reading a shortcut's body

Shortcuts are authored with `defineShortcuts({...})` calls, one file per component, grouped into `form`, `table`, `wf`, and `common` slices. Two body shapes:

```typescript
// Single-string body — class list applied unconditionally.
"as-description": "text-callout text-current/65 m-0",

// Object body — keyed by variant selector; "" is the base.
"as-close-btn": {
  "": "inline-grid place-items-center size-fingertip-s p-0 border-0 " +
      "bg-transparent text-current/80 cursor-pointer leading-none rounded-base " +
      "flex-shrink-0 transition-colors duration-120 text-[1.25em]",
  [whenHover]: "layer-2 text-current", // `whenHover` from "vunor/theme"
},
```

The object form's keys are UnoCSS variant prefixes. Common shapes used across the tree:

| Key                                               | Meaning                                                  |
| ------------------------------------------------- | -------------------------------------------------------- |
| `""`                                              | Base — unconditional classes                             |
| `[whenHover]`                                     | `:hover`, only where the pointer can hover (touch-safe)  |
| `[whenHoverIdle]`                                 | Same, stands aside while `:active` (next to `active:`)   |
| ``[`${whenCanHover}[&_x:hover]:`]``               | Gated hover in a custom selector / `group-hover:`        |
| `"focus:"`, `"focus-within:"`, `"focus-visible:"` | Focus variants                                           |
| `"disabled:"`, ``[`${whenHover}not-disabled:`]``  | Disabled / hovered-and-enabled variants                  |
| `"[&_child]:"`                                    | Descendant selector variant (UnoCSS arbitrary variant)   |
| `"[&.classname]:"`                                | Compound-class variant (state via class on same element) |
| `"[&_:is(input,select,textarea)]:"`               | Multi-selector descendant — wrap list in `:is(...)`      |
| `"[&_tbody_tr:is([data-state=checked])]:"`        | Reka-UI state attribute via `:is()` (see below)          |

Example with a compound-class variant from the bundled `as-field` shortcut:

```typescript
"[&.required_.as-field-label]:after:":
  '[content:"_*"] [content:"_*"_/_""] scope-error text-current-hl font-700 ml-[0.1em]',
```

`<AsField>` adds class `required` on the wrapper when the field is required; the variant paints a red `*` after the label. Its CSS alt text is empty (`content: " *" / ""`, after a plain `content: " *"` fallback in the same rule), so the star is drawn but not part of the input's accessible name — `aria-required` announces it. A custom marker keeps that: `[content:"_*"_/_""]`.

## `c8-progress` — progress-button primitive

A public 3-class family in `commonShortcuts` that turns any `c8-*`
clickable surface into a self-filling progress button — natural fit
for auto-fire skip buttons, hold-to-confirm, timed CTAs.

```html
<button
  class="c8-filled scope-primary c8-progress h-fingertip-m px-$m"
  :style="{ '--progress-duration': '4000ms' }"
>
  <span class="c8-progress-fill" />
  <span class="c8-progress-label">Confirm</span>
</button>
```

- `c8-progress` — composes on any `c8-*` base. Adds `relative overflow-hidden`.
- `c8-progress-fill` — absolutely positioned `bg-black/20` overlay,
  animates `width 0% → 100%` via `@keyframes as-progress-fill` over
  `--progress-duration`. CSS-only — no JS ticker needed.
- `c8-progress-label` — keeps the label in flow (required; otherwise
  the button collapses to its padding box).

The keyframes are registered as a UnoCSS preflight by `asPresetVunor`,
so consumers don't have to register anything beyond installing the
preset. The pre-built CSS does not have these classes — see
[prebuilt-css.md](prebuilt-css.md#what-the-files-hold).

## Composing from vunor primitives (recommended)

If you want your extension to inherit palette swaps, dark mode, and scope tinting from the rest of the `as-*` tree, compose its body from vunor primitives + plain UnoCSS utilities, and avoid hex/RGB color literals or pixel literals for color/spacing/typography. If you don't need that — hardcode whatever you like; the shortcut still works.

Vunor vocabulary you can lean on:

| Bucket              | Tokens                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Spacing             | `$xxs`, `$xs`, `$s`, `$m`, `$l`, `$xl`, `$xxl`                                                                               |
| Fingertip           | `fingertip-xs..xl` (`h-`, `w-`, `size-`)                                                                                     |
| Typography          | `text-body`, `text-callout`, `text-body-l`                                                                                   |
| Scope               | `scope-primary`, `scope-error`, `scope-good`, `scope-warn`, `scope-neutral`, `scope-secondary`                               |
| Current helpers     | `current-hl`, `current-border-hl`, `current-outline-hl`, `text-current`, `text-current-hl`, `bg-current-hl/{10,15,20,30,40}` |
| Layers              | `layer-0`, `layer-1`, `layer-2`                                                                                              |
| Surfaces            | `surface-50`, `surface-100`, `surface-600`, ...                                                                              |
| Button chrome       | `c8-filled`, `c8-flat`, `c8-outlined`, `c8-light`, `c8-chrome`                                                               |
| Icon helpers        | `i8-bare`, `i8-apply-border`, `i8-apply-outline`                                                                             |
| Radius              | `rounded-base`, `rounded-r0..r4`, `rounded-full`                                                                             |
| Shadow              | `shadow-popup`                                                                                                               |
| Borders             | `border-1` alone pulls color from the active surface/layer                                                                   |
| Focus ring          | `outline i8-apply-outline current-outline-hl` (composed)                                                                     |
| Disabled affordance | `disabled-soft` (vunor primitive)                                                                                            |
| Em-sized icons      | `text-[1em]`, `text-[1.25em]`, `text-[3em]` (size relative to text)                                                          |

For layout values that vunor doesn't tokenize (e.g. `min-w-[8em]`, `w-[4em]`, `min-h-[80px]`), explicit literals are expected — vunor only owns palette/spacing/typography/depth.

If you want palette + dark-mode tracking, the literals to swap for tokenized forms are:

- Hex / RGB / HSL color literals (`#ef4444`, `rgb(...)`, `bg-red-500`) — replace with a scope token (`scope-error`, `c8-filled`, `current-hl`, …).
- Pixel literals for spacing (`gap-[8px]`, `p-[12px]`) — replace with `$xxs..$xxl`.
- Custom box shadows or focus rings — `shadow-popup`, `current-outline-hl outline i8-apply-outline`.
- Hardcoded border color (`border-grey-200`) — `border-1` alone picks up the active surface/layer color.

Those keep your shortcut tracking the same palette / dark-mode / scope system as the bundled ones. Skipping them is a choice, not an error.

## Extending the shortcut tree

The standard extension path is `mergeVunorShortcuts(allShortcuts, defineShortcuts({...}))`. Add a NEW `as-*` shortcut for a new concept; extend an EXISTING one's variant map when you're painting over its state.

```typescript
import { defineConfig } from "unocss";
import {
  asPresetVunor,
  allShortcuts,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

const consumerShortcuts = defineShortcuts({
  // New concept — picks up palette/scope automatically.
  "as-brand-banner": "scope-primary c8-light px-$m py-$s rounded-base font-600 text-callout",
  // Extension of an existing one (variant naming convention):
  "as-form-banner": "as-brand-banner mb-$m",
});

export default defineConfig({
  presets: asPresetVunor({/* ... */}),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, consumerShortcuts]))],
});
```

`defineShortcuts` and `mergeVunorShortcuts` are re-exported from `vunor/theme` via `@atscript/ui-styles` — one import covers preset, allShortcuts, and authoring helpers.

## Overriding a built-in shortcut

This section is the **single source of truth** for restyling a bundled `as-*` hook (the forms and wf customization refs link here — they don't restate it). Use it when you want to keep a built-in component but change one of its baked classes (title weight, remove the required asterisk, recolor a focus ring). For brand-wide palette/radius tuning go through `asPresetVunor` ([theming.md](theming.md)); to replace a whole renderer use the `:types` / `:components` prop map ([forms customization](../../atscript-ui-forms/references/customization.md)).

### Wiring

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
  btn: { "": "fw-400" },
  "as-collapsible-title": { "": "text-h3 !font-100" }, // ! beats baked font-600 (numeric order)
  "as-form-title": { "": "text-h2 !font-100" },
  // remove required asterisk: as-default-field bakes [&.required .as-field-label]::after{content:" *" / ""}
  // "" drops that variant's classes
  "as-default-field": { "[&.required_.as-field-label]:after:": "" },
});

export default defineConfig({
  presets: [...asPresetVunor()],
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, shortcutOverrides]))],
});
```

- `allShortcuts`, `defineShortcuts`, `mergeVunorShortcuts`, `asPresetVunor` — all from `@atscript/ui-styles`.
- `vunorShortcuts` — from `vunor/theme` (ui-styles does NOT re-export it; this and `replaceShortcut` are the imports that must come straight from vunor).
- `defineShortcuts` is an identity/typing helper — it only types the map; it emits nothing on its own.

### Invariant table — the override gotchas

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **`mergeVunorShortcuts` merges PER VARIANT KEY; your value's form decides.** Classes (string / array / object) → APPENDED after the baked ones (both land on the same element). `""` (or `[]`) → the baked classes under that key are DROPPED. `replaceShortcut("…")` (import from `vunor/theme`) → dropped, yours take their place. A key path covers every key nested below it: `"[&:is([data-dirty])]:": ""` also drops `"[&:is([data-dirty])]:before:"`; the base key `""` is the empty path, so `""` / `replaceShortcut` THERE clears / replaces the WHOLE shortcut.                                                                                                                                                                                                                                                                                                            |
| 2   | **Write ONLY the one variant key you're changing.** Because of rule 1 the shortcut's other keys survive in the base string. Do NOT re-declare the whole shortcut — list just the `""` (base) or the specific `[whenHover]` / `"[&.required …]:after:"` variant you want to repaint.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 3   | **An APPENDED override must WIN over the baked utility → use `!` (important)** — or swap the variant with `replaceShortcut`. Both utilities are emitted on the same element, so without `!` the cascade is a coin-flip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4   | **Font weights need `!` too — UnoCSS emits `font-<n>` in numeric order.** Plain `font-100` is emitted before the baked `font-600`/`font-700` and loses. Write `!font-100`. (Same trap for any token UnoCSS sorts numerically.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 5   | **Remove a baked pseudo-element with `""` at its variant key**: `{ "as-default-field": { "[&.required_.as-field-label]:after:": "" } }` drops the asterisk's classes, `content` included, so no `::after` is drawn. `!content-['']` also still works.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 6   | **Every built-in hover is gated on `@media (hover: hover)`** (vunor's `whenHover` / `whenHoverIdle` / `whenCanHover`, imported from `vunor/theme`). Repaint it under the EXACT key the shortcut uses — read it with `Object.keys(allShortcuts[name])`: `[whenHover]` (`{ "as-fpill": { [whenHover]: "!border-current-hl" } }`), ``[`${whenHover}not-disabled:`]`` (buttons that can be disabled: `as-field-remove-btn`, `as-optional-clear`, `as-variant-trigger`, `as-array-add-btn`, …) or a `whenCanHover` selector key (table rows, field inputs, intent menu items). Any other key is a separate rule: a plain `"hover:"` is ungated — without `!` it loses on a mouse (emitted later) and it sticks after a tap on touch; a different gated key (`[whenHover]` on a `not-disabled:` shortcut) weighs less and loses unless `!`. Your own new shortcuts: use `[whenHover]` too. |

### Why `!font-100` and not `font-100`

`as-collapsible-title` bakes `font-600`; `as-form-title` bakes `font-700`. After the merge the element carries both the baked weight and yours. UnoCSS sorts `font-*` numerically, so `font-100` is written to the stylesheet _before_ the baked weight and is overridden by it. `!font-100` lifts your rule above the cascade regardless of source order. Don't reach for `replaceShortcut` on the base key `""` instead: it replaces the whole shortcut (rule 1).

## Variant overrides

The override section above is the full mechanism; this is the short form for the most common case — repainting **one state** of an existing shortcut. Target a single variant key in your slice. Example — change the focus ring on `as-fpill` from the bundled scope-primary to a `scope-good`:

```typescript
defineShortcuts({
  // Re-declare ONLY the variant you want to override. `mergeVunorShortcuts`
  // merges keys, so `as-fpill`'s base + hover key stay intact and your
  // `focus-within:` wins.
  "as-fpill": {
    "focus-within:": "!scope-good current-border-hl outline i8-apply-outline",
  },
});
```

Mergers are shallow on the outer key + deep on the variant map — overriding `as-fpill.focus-within:` doesn't touch `as-fpill.""` or its `[whenHover]` key. Mirror the existing variant syntax exactly (trailing colon for variants, empty string for base).

## Tunable CSS custom properties

A few shortcuts read an inherited custom property instead of baking a literal, so a consumer retunes them from any ancestor without overriding the shortcut at all:

| Property                         | Read by                                     | Default               | Effect                                                                                                                                                    |
| -------------------------------- | ------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--as-dropdown-max-w`            | `as-filter-field-dropdown`                  | `64em`                | Width cap of a filter field's dropdown. Always additionally capped by `--reka-popper-available-width`, so raising it can never push the panel off-screen. |
| `--as-inset`                     | `as-collapsible-section`                    | `0px`                 | Horizontal padding the section breaks out of, for full-bleed dividers inside a padded card. Islands set it to `1em` for their nested sections.            |
| `--v-fingertip-xs` / `-s` / `-m` | inputs, buttons, menu items, table controls | the `fingertip` steps | Tap-target sizes; set them in one `@media (pointer: coarse)` rule — see [theming.md](theming.md#tap-targets-on-touch-screens).                            |

```css
.dense-page {
  --as-dropdown-max-w: 42em;
}
```

Reka popper vars (`--reka-popper-available-width` / `--reka-popper-available-height` / `--reka-popper-anchor-width`) are set by Reka on the popper element; `as-preset-picker-menu`, `as-preset-picker-popover` and `as-filters-overflow` use the height one with `overflow-y-auto` so a panel near the viewport edge scrolls instead of clipping.

## Change-tracking (`data-dirty`) hooks

`<AsForm track-changes>` paints `data-dirty=""` on:

| Element                 | Shortcut carrying the hook                                          |
| ----------------------- | ------------------------------------------------------------------- |
| A dirty leaf field      | `as-default-field` — `[&:is([data-dirty])]:` + `:before:` left rail |
| A dirty section root    | `as-collapsible-section` / `as-collapsible-island` — same rail      |
| A dirty section heading | `as-collapsible-title` / `as-collapsible-title-nested`              |

Never on descendants — one changed leaf must not repaint every label in the subtree. The section rail puts `scope-primary` on the `::before` itself (not the section root) for the same reason. Drop any of these rails with `{ "[&:is([data-dirty])]:before:": "" }`, recolor one with `replaceShortcut(…)` at that key; a visible "Changed" badge = `replaceShortcut` on `as-field-status` — recipe in `atscript-ui-forms` `references/form-change-tracking.md`.

`as-sr-only` (the `sr-only` utility) is the one visually hidden, screen-reader-only class every component uses — live regions, dialog descriptions; override it to restyle all of them. `as-field-status`, the node `AsFieldShell` renders while dirty (`aria-describedby` target), extends it, so it never affects the footer's flex layout.

## Reka-UI state attributes

Reka-UI primitives expose keyboard/selection state on DOM attributes, not classes:

| Attribute              | Meaning                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `data-highlighted=""`  | Keyboard cursor / pointer focus on a menu item, listbox row |
| `data-state="checked"` | Selected / on (combobox item, checkbox, switch)             |
| `aria-expanded="true"` | Trigger of an open popover / menu                           |
| `aria-selected="true"` | Selected (used on rows that aren't combobox items)          |

When extending shortcuts that target Reka-UI primitives, wrap the inner attribute selector in `:is(...)`. **Nested `[]` inside an arbitrary-variant bracket silently fails to compile in UnoCSS.**

```typescript
// BAD — nested [...] inside [...] does NOT compile
"[&_tbody_tr[data-state=checked]]:": "bg-current-hl/15",

// GOOD — wrap inner attribute selector in :is()
"[&_tbody_tr:is([data-state=checked])]:": "bg-current-hl/15",
```

Canonical pattern (from the bundled `as-table` shortcut):

```typescript
"[&_tbody_tr:is([data-highlighted=''])]:": "layer-1",
"[&_tbody_tr:is(.as-table-row-active)]:": "layer-1",
"[&_tbody_tr:is([data-state=checked])]:": "bg-current-hl/15",
"[&_tbody_tr:is([aria-selected=true])]:": "bg-current-hl/15",
"[&_tbody_tr:is([data-highlighted='']):is([data-state=checked])]:": "bg-current-hl/30",
```

Two `:is()` chained gives you compound state (highlighted AND checked).

Inside `as-filter-field-dropdown` (a `popup-card`, `layer-1`) the hovered / highlighted / active row of its table is `layer-3` instead, like popup menu items (`menuItemHighlight`); a selected row keeps its tint.

Popups take their colour from vunor's `popup-card` alone (`layer-1`): `as-dropdown-menu`, `as-ref-content`, `as-multi-select-content` add no layer of their own. Repaint a popup by overriding `popup-card` in the vunor theme, or add a `layer-*` to that `as-*` shortcut; keep its item highlight a different layer (`layer-3` by default) or the cursor vanishes.

## excludeComponents — drop unused classes

If a consumer has replaced a default Tier-2 component with their own implementation, the safelist for that component's classes is dead weight. Pass kebab names to `excludeComponents` to drop them:

```typescript
asPresetVunor({
  excludeComponents: ["as-input", "as-select", "as-cell-json"],
});
```

Classes for excluded components are still REGISTERED in the shortcut tree (so they don't error if referenced) — but the extractor stops emitting them onto the safelist, so they're tree-shaken out of the generated CSS.

This is post-match: the extractor still walks your source, but emitted matches for excluded components are dropped. Use it only after you've fully replaced the component — leaving a partial replacement on the safelist results in styles that won't paint.

## Component class maps

Generated at the package's publish time; you read them, you don't compute them. Useful for custom build pipelines (e.g. generating a static `class="..."` allowlist for a non-UnoCSS pipeline that still ships `@atscript/vue-*`).

```typescript
import {
  componentClasses, // Record<kebab, readonly string[]>
  componentPackages, // Record<kebab, "form" | "table" | "wf">
  helperAliases, // Record<helperFnName, readonly kebab[]>
  getComponentClasses, // (names: readonly string[], exclude?: ReadonlySet<string>) => string[]
  getHelperClasses, // (...helpers: string[]) => string[]
} from "@atscript/ui-styles";

// All classes painted by <AsForm> + <AsField> + <AsIterator>:
const formClasses = getComponentClasses(["as-form", "as-field", "as-iterator"]);

// Classes pulled in when a source file calls `createDefaultTypes()`:
const helperClasses = getHelperClasses("createDefaultTypes");
```

These maps are generated at the package's publish time and shipped as part of the build — read them, don't try to mutate them at runtime.

## createAsExtractor — when to call directly

Usually you don't. `asPresetVunor()` already registers `createAsExtractor({ excludeComponents })` as one of its preset entries. Reach for `createAsExtractor` directly only when you're building a custom UnoCSS config that does NOT use `asPresetVunor()` and you still want safelist seeding from `@atscript/vue-*` source files:

```typescript
import { defineConfig } from "unocss";
import { createAsExtractor } from "@atscript/ui-styles";

export default defineConfig({
  presets: [/* your own vunor preset assembly, NOT asPresetVunor */],
  extractors: [createAsExtractor({ excludeComponents: ["as-input"] })],
});
```

The extractor walks code for:

1. Subpath imports — `from "@atscript/vue-form/as-form"` etc.
2. Named imports from the package barrel — `import { AsForm, AsField } from "@atscript/vue-form"`.
3. Tag names in templates — `<AsForm>`, `<as-form>`, `<AsField>` etc.
4. Helper function calls — e.g. `createDefaultTypes()`, mapped via `helperAliases`.

The extractor short-circuits files containing none of `@atscript/`, `<As`, `<as-`, or a known helper name, so unrelated source files cost nothing.
