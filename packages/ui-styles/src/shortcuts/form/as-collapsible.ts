import { defineShortcuts, whenCanHover } from "vunor/theme";
import { dirtyRail, dirtyTitle } from "./_shared";

/** Where the fields of the form around it stand below each other, as `as-narrow:` says. */
const narrowForm = "[@container_as-grid_(max-width:480px)]:";

export const asCollapsibleShortcuts = defineShortcuts({
  // `pb-$m` and `border-b-1` are both suppressed when the next sibling is
  // another section: the grid `gap-$m` between cells already provides the
  // separating space, and the next section's `border-t-1` is the divider.
  // Stacking pb + gap + pt would over-pad the visual gap. Underscore in
  // `+_` is UnoCSS's space-escape inside arbitrary selectors.
  //
  // Full-bleed contract via the inherited `--as-inset` var: a container
  // that pads its children declares `--as-inset` = its horizontal padding;
  // the section then breaks out by that amount (negative `margin-inline`)
  // and pads its own summary + body content back by the same amount
  // (`padding-inline`) so text stays aligned with the surrounding fields
  // while the top/bottom dividers run edge-to-edge. Default is unset → the
  // var resolves to `0px` → zero visual change (fully backward compatible).
  // The island below sets it; a consumer wrapping the root form in a padded
  // card sets `--as-inset` on that card to get edge-to-edge dividers too.
  //
  // Changed-since-baseline hook (`data-dirty`, painted by AsCollapsible from
  // the `isDirty` prop the structured defaults forward) — the same restrained
  // left rail the leaf `as-default-field` uses, so a modified section reads as
  // "one of these" at a glance. See `dirtyRail` in `_shared` for why the scope
  // sits on the `::before` here rather than on the section root. `relative`
  // above is the positioning context for that rail.
  "as-collapsible-section": {
    "": "relative border-t-1 first:border-t-0 pt-$m [&:not(:has(+_.as-collapsible-section))]:(pb-$m border-b-1) [&>summary]:list-none [&>summary::-webkit-details-marker]:hidden [margin-inline:calc(var(--as-inset,0px)*-1)] [padding-inline:var(--as-inset,0px)]",
    "[&:is([data-dirty])]:before:": `scope-primary ${dirtyRail}`,
  },
  // `[--as-inset:1em]` MUST stay in sync with this island's own `p-$m`
  // (`$m` === `1em` in vunor's spacing scale) so nested
  // `as-collapsible-section`s full-bleed to the island's inner edges: both
  // are `em` at the same inherited font-size, so the section's negative
  // `margin-inline` cancels the island's padding exactly.
  "as-collapsible-island": {
    "": "relative border-1 rounded-r2 p-$m [--as-inset:1em] [&>summary]:list-none [&>summary::-webkit-details-marker]:hidden",
    "[&:is([data-dirty])]:before:": `scope-primary ${dirtyRail}`,
  },
  "as-collapsible-island-even": "layer-0",
  "as-collapsible-island-odd": "layer-1",

  // The chevron's `group-hover:` keys off the `group` class on the
  // `<summary>` element itself: a marker emits no CSS, so it cannot ride in
  // this body.
  "as-collapsible-summary": {
    "": "flex items-center gap-$m text-left cursor-pointer",
    [narrowForm]: "gap-x-$s",
    // In a narrow form the description goes below the badges and actions, over the whole width.
    [`${narrowForm}[&:has(>.as-collapsible-header>.as-collapsible-description)]:`]:
      "flex-wrap gap-y-$xxs",
  },
  "as-collapsible-header": {
    "": "flex-1 flex flex-col gap-$xxs min-w-0",
    [narrowForm]: "contents",
    [`${narrowForm}[&>.as-collapsible-title-row]:`]: "flex-1",
    [`${narrowForm}[&>.as-collapsible-description]:`]: "order-1 basis-full",
  },
  "as-collapsible-title-row": "flex items-center gap-$s min-w-0",
  // The heading carries `data-dirty` too — see `dirtyTitle` in `_shared`.
  "as-collapsible-title": {
    "": "text-body-l font-600 m-0",
    "[&:is([data-dirty])]:": dirtyTitle,
  },
  "as-collapsible-title-nested": {
    "": "text-body font-600 m-0",
    "[&:is([data-dirty])]:": dirtyTitle,
  },
  "as-collapsible-title-index": "text-current/65 font-400 as-digits normal-case",
  "as-collapsible-description": "as-description",

  "as-collapsible-chevron": {
    "": "i-as-chevron-down w-[1.1em] h-[1.1em] shrink-0 text-current-muted [transition:transform_150ms_ease]",
    [`${whenCanHover}group-hover:`]: "scope-primary text-current-hl",
  },
  "as-collapsible-chevron-collapsed": "rotate--90",

  "as-collapsible-body": "mt-$m as-form-grid",

  // `as-grid-item` claims the whole row so the message wraps naturally
  // instead of getting squeezed into a single grid column.
  "as-collapsible-error": "as-grid-item scope-error text-callout text-current-hl mb-$xs",

  "as-collapsible-error-badge":
    "scope-error surface-700 inline-flex items-center justify-center min-w-[1.4em] h-[1.4em] px-$xxs rounded-r0 text-callout as-digits font-600 leading-none shrink-0",
});
