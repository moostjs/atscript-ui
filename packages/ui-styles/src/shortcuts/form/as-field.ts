import { defineShortcuts, whenCanHover, whenHover } from "vunor/theme";
import { dirtyRail, inputBase, numberFont, requiredMark, whenCoarse } from "./_shared";

const clearBtnChrome =
  "border-1 layer-0 text-current/65 rounded-base cursor-pointer transition-all duration-120 disabled-soft";
const clearBtnHover = "scope-error bg-current-hl/10 text-current-hl";

export const asFieldShortcuts = defineShortcuts({
  "as-default-field": {
    "": "as-grid-item flex flex-col gap-$xs relative",
    "[&.required_.as-field-label]:after:": requiredMark,
    "[&.error_.as-error-slot]:": "scope-error text-current-hl",

    // Changed-since-baseline hook. AsFieldShell paints `data-dirty=""` on the
    // root when `<AsForm track-changes>` reports this field dirty (see
    // as-field-shell.vue + useAsField().isDirty); `dirtyRail` in `_shared` is
    // the shared recipe, and `bg-current-hl` there reads the scope-500
    // highlight set by the `scope-primary` on the root below.
    //
    // The self-attribute selector is wrapped in `:is(...)` so the nested `[]`
    // inside the arbitrary-variant bracket compiles (UnoCSS silently drops a
    // bare `[&[data-dirty]]:`).
    "[&:is([data-dirty])]:": "scope-primary",
    "[&:is([data-dirty])]:before:": dirtyRail,

    // Comma-separated arbitrary-variant selector lists silently break the
    // `dark:` qualifier — UnoCSS only prefixes `.dark ` onto the first
    // selector. Wrap the inner list in `:is(...)` so the variant resolves
    // to a single selector and theme-aware shortcuts (`layer-*`,
    // `dark:!text-*`) apply uniformly across input/select/textarea.
    "[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea)]:": inputBase,
    [`${whenCanHover}[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):hover]:`]:
      "border-current/30",
    "[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):focus]:":
      "current-border-hl outline i8-apply-outline",
    "[&_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):disabled]:":
      "layer-2 text-current/40 cursor-not-allowed",
    "[&_:is(input:not([type=checkbox]):not([type=radio]),textarea):read-only]:": "layer-2",

    "[&_textarea]:": "resize-y min-h-[6.2em] py-$s leading-[1.45]",

    // Plain `<input type="number">` (AsNumber's fallback path via
    // AsInputControl, plus any consumer-side numeric input) is right-aligned
    // for bank UX. The merged-chrome AsNumber path uses `as-number-input`
    // which also sets `text-right`; AsDecimal keeps the integer half right
    // and the decimal half left, so it deliberately renders `type="text"`
    // and isn't affected by this rule.
    "[&_input[type=number]]:": `text-right ${numberFont} [appearance:textfield]`,
    // The browser keeps room for its arrows behind the number, also while they are hidden: the
    // number would not end where an amount does. The arrow keys count up and down as before.
    "[&_input[type=number]::-webkit-inner-spin-button]:": "[appearance:none] m-0",

    // `<select>` element-specific overrides:
    // - `!bg-current` — Chromium ships native form widgets with an internal
    //   "appearance: auto" fallback that paints the closed-select chrome with
    //   browser-default colors even after `appearance:none` AND an explicit
    //   non-`!important` background. The `!` qualifier wins the cascade.
    //   Text color is inherited from `layer-0` (applied via `inputBase` on the
    //   shared input/select/textarea selector above) — under vunor 0.2.1 each
    //   layer paints `--current-text` to its primary text color, so no
    //   explicit `!text-*` override is needed here.
    // - `[color-scheme:light_dark]` declares the element supports both
    //   schemes so the browser doesn't auto-adapt native widgets behind our
    //   back. With this plus `!bg-current`, the closed select matches the
    //   surrounding `<input>`s on every browser/OS combination.
    // - The dropdown caret is painted by `<span class="as-select-caret …">`
    //   inside the `as-select-wrap` container — see `as-select.vue`.
    "[&_select]:":
      "pr-[1.75em] cursor-pointer appearance-none [color-scheme:light_dark] whitespace-nowrap !bg-current",

    "[&.error_:is(input:not([type=checkbox]):not([type=radio]),select,textarea)]:":
      "scope-error current-border-hl border-current",
    [`${whenCanHover}[&.error_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):hover]:`]:
      "scope-error current-border-hl border-current",
    "[&.error_:is(input:not([type=checkbox]):not([type=radio]),select,textarea):focus]:":
      "scope-error current-border-hl border-current outline i8-apply-outline",
  },

  // `<select>` lives inside `<span class="as-select-wrap">` so the dropdown
  // caret can be painted as a positioned `<span class="as-select-caret">`
  // (a baked `i-as-chevron-down` icon) instead of the inline data-URL we used
  // to set as `background-image`. `pointer-events-none` lets clicks fall
  // through to the underlying `<select>`. It has the text colour of the select's
  // `layer-0`, which it stands on, not that of the page.
  "as-select-wrap": "relative block w-full",
  "as-select-caret":
    "absolute right-$s top-1/2 -translate-y-1/2 text-scope-dark-0/65 dark:text-scope-light-0/65 text-[1em] pointer-events-none",

  "as-field-label": "font-600",

  "as-field-header-row": "flex items-center gap-$xs min-h-[1.5em]",
  "as-field-header-content": "flex flex-wrap items-center gap-x-$xs gap-y-[0.15em] flex-1 min-w-0",
  "as-field-header-actions": "flex items-center gap-$xs flex-shrink-0",
  // A bare input / select / textarea and a lone child (a custom control's root)
  // fill the row; a lone child may also shrink below its content width.
  // Adornments next to an input keep their size. Inside `:where()` these rules
  // weigh one class, so a flex utility on the direct child itself
  // (`flex-none`) wins over the fill. `relative` stacks the row above the
  // label-row ×'s hit area: a tap on the input's edge reaches the input.
  "as-field-input-row":
    "relative flex items-center gap-$xs [&>:where(input,select,textarea)]:flex-1 [&>:where(*:only-child)]:flex-1 [&>:where(*:only-child)]:min-w-0",
  "as-error-slot": "leading-[1] text-callout text-current/65",

  // Screen-reader-only counterpart of the `data-dirty` left rail: the rail is
  // the sighted cue, this node is what `aria-describedby` points at (see
  // AsFieldShell's `status` slot). `as-sr-only` clips it out of the layout so
  // it never participates in the footer row's flex flow.
  "as-field-status": "as-sr-only",

  "as-field-footer-row": "flex flex-row items-baseline justify-between gap-$xs",
  "as-field-action-link": {
    "": "border-0 bg-transparent p-0 text-callout scope-primary text-current-hl cursor-pointer disabled-soft",
    [`${whenHover}not-disabled:`]: "underline",
    "focus-visible:": "underline",
    // A bare text link is shorter than the `fingertip-xs` step: it grows on a
    // coarse pointer only (a hit area would reach over the input above).
    [whenCoarse]: "min-h-fingertip-xs",
  },

  "as-field-description": "as-description -mt-[0.2em]",
  "as-field-label-index": "text-current/65 font-400 font-mono normal-case",

  // Clear/Remove buttons share chrome so they read as one family in
  // headers; only layout (text-pill vs square-icon) differs.
  "as-optional-clear": {
    "": `inline-flex items-center h-fingertip-xs px-$s text-callout leading-none ${clearBtnChrome}`,
    [`${whenHover}not-disabled:`]: clearBtnHover,
  },
  // The remove / unset × keeps its size on every pointer (the `xs` step's
  // default, in `em`): grown to the step it made its label row as tall as an
  // input on a touch screen. `as-hit-area` gives it the step's tap target,
  // centred (right in a section heading: a tall row, no input under the ×).
  // In a field's top row (label row, checkbox row) the field above is only
  // `as-form-grid`'s row gap (`1em` of the field's font) away and, later in
  // the DOM, the area would paint over its input: there it rises at most `1em`
  // of the ×'s smaller font. It also ends about `0.5em` under the ×, where the
  // field's next row starts: the input row under a label row, the description
  // or the footer (its action link) under a checkbox row.
  "as-field-remove-btn": {
    "": `relative as-hit-area inline-grid place-items-center size-[1.5em] text-callout ${clearBtnChrome}`,
    [`${whenHover}not-disabled:`]: clearBtnHover,
    "[:is(.as-field-header-actions,.as-checkbox-row)>&]:after:":
      "translate-y-0 top-[max(-1em,min(0px,(100%_-_var(--v-fingertip-xs))/2))] max-h-[calc(100%+1.5em)]",
  },
  "as-field-remove-btn-icon": "i-as-close text-[1em]",

  // Fallback rendered by `as-field.vue` when no component is registered for
  // a field's type (custom type without a `:components` entry). Mirrors
  // `as-collapsible-error`: `as-grid-item` claims a full grid row (matching
  // the regular `as-default-field` footprint this replaces) and the error
  // text recipe (`scope-error text-callout text-current-hl`) matches both
  // `as-array-error` and `as-collapsible-error`.
  "as-field-missing": "as-grid-item scope-error text-callout text-current-hl",
});
