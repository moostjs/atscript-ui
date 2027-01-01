import { defineShortcuts } from "vunor/theme";
import { focusRing, narrower, popperCapped, popupMinWidth } from "./_shared";

/** In a field narrower than this the name gives way to the value. */
const NAME_YIELDS = 16;

/**
 * `<AsFilters>` — the inline filter-field row's overflow affordance.
 *
 * `<AsFilters>` renders a bare fragment of `<AsFilterField>`s plus the
 * overflow trigger, with no wrapper element of its own: hosts style the row
 * itself (`as-page-filters-row` is `flex … gap-$s flex-wrap`) and the fields
 * stay direct flex children of it.
 */
export const asFiltersShortcuts = defineShortcuts({
  // Neutral chrome, deliberately quieter than a filter field: it is a
  // disclosure, not a control. `relative` anchors the count badge. As high as a field, and at the
  // top of the row as it is: a message below a field moves neither.
  "as-filters-overflow-trigger": {
    "": "relative scope-neutral c8-chrome btn h-fingertip-m px-$s gap-$xxs shrink-0 self-start",
    "[&[aria-expanded=true]]:": "scope-primary c8-light",
  },
  "as-filters-overflow-trigger-icon": "text-[1.25em] shrink-0",
  // With `fold` on a phone, where the button has a row of its own.
  "as-filters-overflow-trigger-text": "sm:hidden min-w-0 flex-1 truncate text-start",
  "as-filters-overflow-chevron": "text-[1em] text-current/65 shrink-0",

  // Count of ACTIVE filters hidden inside the popover. Mirrors
  // `as-collapsible-error-badge`'s geometry (the other "n things you can't see
  // right now" badge in the system) in the primary scope instead of error.
  "as-filters-overflow-badge":
    "scope-primary surface-700 inline-flex items-center justify-center min-w-[1.4em] h-[1.4em] px-$xxs rounded-r0 text-callout as-digits font-600 leading-none shrink-0",

  // `<AsFilters fold>`: one button as high as a field, in the row of the fields and before them.
  // Folded it says what is on, and ends with "…" where there is no room; open it says how many there
  // are. `data-fold` is "auto" until the page runs: then the width alone decides, here and below.
  "as-filters-fold": {
    "": "scope-neutral c8-chrome btn h-fingertip-m px-$s gap-$xs justify-start self-start min-w-0 max-w-full font-400 tracking-normal text-start",
    "max-sm:": "basis-full",
    // Beside its fields it keeps its words.
    "sm:[&:not([data-fold=folded])]:": "shrink-0",
    "focus-visible:": `scope-primary ${focusRing}`,
  },
  "as-filters-fold-icon": "text-[1.25em] text-current/65 shrink-0",
  "as-filters-fold-text": "min-w-0 truncate max-sm:flex-1 [&>b]:font-600",
  "as-filters-fold-words": {
    "": "text-current/70",
    "[[data-fold=open]_&]:": "hidden",
    "sm:[[data-fold=auto]_&]:": "hidden",
  },
  "as-filters-fold-chevron": {
    "": "text-[1em] text-current/65 shrink-0",
    "[[data-fold=open]>&]:": "rotate-180",
    "sm:[[data-fold=auto]>&]:": "rotate-180",
  },
  // Without a box, so that the fields stand in the row of the page as they do without `fold`.
  "as-filters-fields": {
    "": "contents",
    "[&[data-fold=folded]]:": "hidden",
    "max-sm:[&[data-fold=auto]]:": "hidden",
    // On a phone one below the other, each as wide as the button above them.
    "max-sm:[&_:is(.as-filter-field-box,.as-filter-field,.as-residual-filter,.as-filters-overflow-trigger)]:":
      "w-full max-w-full",
    // A long name leaves room for the value.
    "max-sm:[&_.as-filter-field-label]:": "max-w-2/5",
    // With large text at 320 px a value may still not fit beside it, by the font: there the name gives
    // way first, down to a few letters. The usual width of the input is no wish for room then.
    "max-sm:[&_.as-filter-field]:": "[container-type:inline-size]",
    [`max-sm:${narrower(NAME_YIELDS)}[&_.as-filter-field-label]:`]:
      "min-w-[min(20%,4.5em)] shrink-[9999]",
    [`max-sm:${narrower(NAME_YIELDS)}[&_.as-filter-field-body]:`]: "flex-auto",
    [`max-sm:${narrower(NAME_YIELDS)}[&_.as-filter-field-search]:`]: "w-0",
    // Until it is used: a press beside the value goes to it.
    [`max-sm:${narrower(NAME_YIELDS)}[&_.as-filter-field:not(:focus-within)_.as-filter-field-search]:`]:
      "min-w-[0.75em]",
    "max-sm:[&_.as-filter-field-chips]:": "px-$xxs",
    "max-sm:[&_.as-filters-overflow-trigger]:": "gap-$xs font-400 tracking-normal",
  },

  // Vertical stack — the popover is narrow, so the fields go one per row
  // rather than trying to reproduce the toolbar's wrapping flow.
  "as-filters-overflow": `scope-primary popup-card flex flex-col gap-$s p-$s ${popupMinWidth(18)} max-w-[min(28em,calc(100vw_-_1.6em))] outline-none ${popperCapped}`,
});
