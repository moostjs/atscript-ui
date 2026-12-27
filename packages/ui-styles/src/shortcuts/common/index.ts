import { defineShortcuts, mergeVunorShortcuts, whenHover } from "vunor/theme";
import { cardShortcuts } from "./card";
import { c8ProgressShortcuts } from "./c8-progress";

const baseCommon = defineShortcuts({
  // Keyboard shortcut badge — small button-shaped hint shown next to text
  // that reveals which key triggers the action (e.g. "See All  F4 ").
  // Matches the column-menu's per-item hint badge so all keystroke
  // indicators across the UI share a single visual language.
  "as-kbd":
    "inline-flex items-center justify-center min-w-[1.5em] h-[1.5em] px-$xs rounded-r0 layer-2 text-callout font-mono font-600 text-current/70 leading-none shrink-0",
  // The look of every number: cells, totals, charts, key figures, number fields, counts. In the font of
  // the page, each digit equally wide, so that numbers below each other are in line. An app changes the
  // font with the variable, and the rest by overriding this one shortcut: the others are built on it.
  "as-digits": "tabular-nums [font-family:var(--as-digits-font,inherit)]",
  // Single source of truth for descriptive helper text (size + color +
  // margin reset). Case-specific descriptions extend this so consumers
  // restyle every description across the UI by overriding one shortcut.
  "as-description": "text-callout text-current/65 m-0",
  // Visually hidden, still read by screen readers: live regions, dialog
  // descriptions, status nodes. Components use this, never raw `sr-only` —
  // the safelist carries `as-*` classes only.
  "as-sr-only": "sr-only",
  // Shared in-flight loading overlay base. Case-specific overlays
  // (`as-form-overlay`, `as-table-query-overlay`, …) extend this so
  // consumers can restyle every overlay surface — or a single variant —
  // through one shortcut. `pointer-events-none` because pointer
  // suppression is owned by the host's `inert` attribute.
  "as-overlay": "inner-loading rounded-r2 text-current-hl pointer-events-none",
  "as-overlay-icon": "i-as-loading text-[3em]",
  // Shared close-button base for compact icon-only dismiss controls
  // (dialog headers, dismissable banners). Single source of truth for
  // size + chrome + hover, so consumers restyle every close button across
  // the UI through one shortcut. Composers add positioning utilities
  // (e.g. `ml-auto`) at the call site rather than forking the body.
  "as-close-btn": {
    "":
      "inline-grid place-items-center size-fingertip-s p-0 border-0 " +
      "bg-transparent text-current/80 cursor-pointer leading-none rounded-base " +
      "flex-shrink-0 transition-colors duration-120 text-[1.25em]",
    [whenHover]: "layer-2 text-current",
  },
  // Tap target of a small control that keeps its visual size (a checkbox, an
  // inline ×, a header button): a transparent `::after` centred on the
  // control, never smaller than the control and at least the `fingertip-xs`
  // step, so raising `--v-fingertip-xs` (vunor 0.5.0+) on a coarse pointer
  // grows every hit area at once. A tap on the pseudo-element lands on the
  // control. The host must be positioned (`relative` or `absolute`). Where a
  // neighbour sits closer than half the step, the host re-anchors the
  // `::after` (a field's remove / unset ×: see `as-field-remove-btn`).
  "as-hit-area":
    'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:size-fingertip-xs after:min-w-full after:min-h-full',
  // Dialog header close button — extends `as-close-btn` with `ml-auto`
  // so it pins to the right edge of a flex header regardless of title
  // length. Banner-style dismiss controls that don't need right-pinning
  // consume `as-close-btn` directly.
  "as-dialog-close": "as-close-btn ml-auto",
});

export const commonShortcuts = mergeVunorShortcuts([
  baseCommon,
  cardShortcuts,
  c8ProgressShortcuts,
]);
