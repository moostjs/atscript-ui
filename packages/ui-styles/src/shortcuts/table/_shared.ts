import { whenCanHover, whenHover } from "vunor/theme";
import { whenForcedColors } from "../form/_shared";
import { dialogLevel, overlayLevel } from "../common/levels";

export const dialogOverlay = `fixed inset-0 bg-black/30 ${overlayLevel}`;

// Mobile-first: edge-to-edge full-screen (no rounded corners / shadow / border).
// At `sm` and above: centered, with chrome restored. Consumers add explicit
// width / height utilities behind `sm:` so the desktop size is stable; the
// mobile path uses the default `inset-0 size-full`.
export const dialogFrame =
  `layer-0 fixed ${dialogLevel} flex flex-col [outline:none] ` +
  "inset-0 size-full " +
  "sm:inset-auto sm:left-1/2 sm:-translate-x-1/2 " +
  "sm:rounded-r3 sm:shadow-popup sm:border-1";
export const dialogBase = `${dialogFrame} sm:top-1/2 sm:-translate-y-1/2`;

/**
 * The size of a dialog with a list in it, above a phone. In `em`, as all that is in it, so that a
 * larger text gets a larger dialog; never larger than the window. Of a fixed height, so that nothing
 * moves when another tab opens or a row is added.
 */
const listHeight = "clamp(min(38em,90vh),70vh,46em)";
export const listDialog = `${dialogBase} sm:w-[49em] sm:max-w-[92vw] sm:h-[${listHeight}]`;

/**
 * A dialog that has a list only at times. Without one it is as high as its content, up to the height
 * of a dialog with a list ({@link withListHeight}). Its top stays where that of such a dialog is: a
 * row more moves the bottom alone.
 */
export const contentDialog = `${dialogFrame} sm:top-[calc(50vh_-_${listHeight}/2)] sm:max-h-[${listHeight}] sm:h-[var(--as-dialog-height,auto)]`;
export const withListHeight = `[--as-dialog-height:${listHeight}]`;

/**
 * No outline until `focusRing` gives one. `outline-none` is a transparent line, which forced colors
 * show all the time.
 */
export const noOutline = "[outline:2px_none] [outline-offset:2px]";

/** A long press of a finger is ours: no selected text, no menu of the browser. */
export const holdable = "select-none [-webkit-touch-callout:none]";

/** The ring of a focused control, for a `focus-visible:` key. */
export const focusRing = "current-outline-hl outline i8-apply-outline";

/** A name on one line, with "…" where it ends too early: `data-as-name` shows it in full. */
export const nameLine = "truncate text-start";

export const smallInputBase =
  "scope-primary layer-0 i8-bare flex-1 h-fingertip-s px-$s min-w-[8em]";

export const chipBase =
  "inline-flex items-center px-$s py-[0.15em] rounded-r0 text-callout whitespace-nowrap";

/** In a toolbar that wraps: what stands beside it goes on a second line where it gets too narrow. */
export const searchWrap = "relative flex-[1_1_7em] min-w-0 flex items-stretch [&>input]:min-w-0";

export const searchIcon =
  "absolute left-$s top-1/2 -translate-y-1/2 text-current/50 pointer-events-none inline-flex text-body";

export const menuItemIconHl = "[&_.as-column-menu-item-icon]:text-current-hl";

// Dropdown-menu item base + hover / keyboard highlight, shared by the
// action menus ({@link buildActionMenuItemShortcuts}), the column menu and the
// preset picker. Each item appends its own extras.
export const menuItemBase = `flex items-center gap-$s w-full min-h-fingertip-xs px-$m py-$xs border-0 bg-transparent text-current text-left cursor-pointer ${noOutline}`;
export const menuItemHighlight = {
  [whenHover]: "layer-3",
  "data-[highlighted]:": "layer-3",
  [`${whenForcedColors}data-[highlighted]:`]: "[outline-style:solid] [outline-offset:-2px]",
};

/** Why an item is not available, on a line of its own under its label. */
export const menuItemReason = "block max-w-[20em] whitespace-normal text-caption text-current/65";

// A sideways-scrolling strip with its scrollbar hidden (Firefox + WebKit).
export const scrollbarHidden = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

// Cancel/confirm-button base recipes shared by `as-confirm-dialog-*` and
// `as-action-form-*`. Confirm chrome paints `c8-filled` (bg + contrasting
// fg derived by vunor) — never override text-color or the contrast disappears
// (red text on red bg). Intent variants come from `buildDialogConfirmVariants`.
export const dialogCancelBtn = "scope-neutral c8-chrome btn";
export const dialogConfirmBtn = "scope-primary c8-filled btn";

/**
 * Confirm-button intent variant block shared by `as-confirm-dialog-confirm-*`
 * and `as-action-form-submit-*`. The caller maps `action.intent → scope` via
 * `intentToScope` (runtime); this returns the matching CSS-side overrides.
 *
 * Only retunes scope; never overrides text color (`c8-filled` derives the
 * contrasting fg — red text on red bg if we touch it). `primary`/`secondary`
 * are bare scope tokens because the base shortcut already paints `c8-filled`
 * and they don't need the `!`-flagged override.
 */
export function buildDialogConfirmVariants(
  prefix: string,
): Record<string, string | Record<string, string>> {
  const base = `[&.${prefix}]:`;
  return {
    [`${prefix}-good`]: { [base]: "!scope-good" },
    [`${prefix}-error`]: { [base]: "!scope-error" },
    [`${prefix}-warn`]: { [base]: "!scope-warn" },
    [`${prefix}-primary`]: "scope-primary",
    [`${prefix}-secondary`]: "scope-secondary",
    [`${prefix}-neutral`]: { [base]: "!scope-neutral" },
  };
}

/**
 * The dropdown-menu item family shared by `<AsRowActions>` and
 * `<AsTableActions>` (`<AsActionMenuItem>` composes these against the
 * surface's prefix): `${prefix}-menu-item` + `-icon` / `-label` / `-reason`,
 * and `${prefix}-menu-separator`. Spread into `defineShortcuts({ ... })`.
 *
 * `decoration-none`: navigate items render as real anchors — kill the UA
 * underline (no-op on divs); `text-current` beats UA link/visited colors.
 * `[data-default]` items are bold so the level's default stands out.
 *
 * Disabled-with-reason items carry `aria-disabled="true"` (kept focusable so
 * the reason stays reachable). Their icon and text are as pale as with
 * `disabled-soft`, but by color: its `opacity` would make the reason, which is
 * inside, pale too, and a child cannot undo it. The neutral hover / highlight
 * stays as the keyboard focus indicator, and the intent tint is withheld in
 * {@link buildActionsIntentVariants}. The reason is secondary text on its
 * own line under the label, wrapping (the menu is `whitespace-nowrap`) inside
 * a capped width so a long reason can't stretch the menu across the screen.
 */
export function buildActionMenuItemShortcuts(
  prefix: string,
): Record<string, string | Record<string, string>> {
  // With its own class in the selector it wins over the highlight, which paints the text too.
  const disabled = `&.${prefix}-menu-item:is([aria-disabled=true])`;
  return {
    [`${prefix}-menu-item`]: {
      "": `${menuItemBase} decoration-none`,
      ...menuItemHighlight,
      [`[${disabled}]:`]: "text-current/40 cursor-not-allowed",
      [`[${disabled}_.${prefix}-menu-item-icon]:`]: "opacity-40",
      "[&[data-default]]:": "font-700",
    },
    [`${prefix}-menu-item-icon`]: "inline-flex text-[1.25em] text-current/65 shrink-0",
    [`${prefix}-menu-item-label`]: "flex-1 min-w-0 overflow-hidden text-ellipsis",
    [`${prefix}-menu-item-reason`]: menuItemReason,
    [`${prefix}-menu-separator`]: "h-0 my-$xs border-t-1",
  };
}

/**
 * Build the `as-{prefix}-intent-*` shortcut variants used by `<AsRowActions>`
 * and `<AsTableActions>`. Both render a base button + dropdown-menu items;
 * intent affects them identically — only the class prefix differs. Returns
 * the map keys ready to spread into `defineShortcuts({ ... })`.
 *
 * Filled-button branch (`[&.{prefix}-btn]:`) only retunes scope; `c8-filled`
 * derives the contrasting foreground (NEVER override text color or the
 * contrast vanishes — red text on red bg). Menu-item branch is neutral at
 * rest, scope-tinted only on hover/highlighted; only the icon picks up
 * `text-current-hl`. `:is(...)` / `:not(...)` wrap the attribute selectors to
 * keep nested `[]` parseable inside arbitrary-variant brackets (CLAUDE.md
 * documents the silent-fail issue with raw nested brackets).
 *
 * `intent: "warning"` is forward-compat — pending the field landing in
 * `TDbActionIntent` in `@atscript/db`. Wired now so the moment db-client
 * ships it, controllers can opt in without UI changes.
 */
export function buildActionsIntentVariants(
  prefix: string,
): Record<string, string | Record<string, string>> {
  const btn = `[&.${prefix}-btn]:`;
  const item = `.${prefix}-menu-item`;
  const itemIcon = `${item}-icon`;

  // A disabled item (`aria-disabled`, see `<AsActionMenuItem>`) never takes
  // the intent tint — hover / keyboard highlight fall back to the neutral base
  // highlight, which stays as the focus indicator. Hence `:not([aria-disabled])`
  // on every tinted selector (one bracket group per selector: UnoCSS drops a
  // variant with two).
  const enabledItem = `${item}:not([aria-disabled])`;
  function tinted(scope: string) {
    return {
      [btn]: `!scope-${scope}`,
      [`${whenCanHover}[&${enabledItem}]:hover:`]: `!scope-${scope} !bg-current-hl/10`,
      [`[&${enabledItem}]:data-[highlighted]:`]: `!scope-${scope} !bg-current-hl/10`,
      [`${whenCanHover}[&${enabledItem}:hover_${itemIcon}]:`]: "!text-current-hl",
      [`[&${item}:is([data-highlighted]:not([aria-disabled]))_${itemIcon}]:`]: "!text-current-hl",
    };
  }

  return {
    [`${prefix}-intent-positive`]: tinted("good"),
    [`${prefix}-intent-negative`]: tinted("error"),
    [`${prefix}-intent-warning`]: tinted("warn"),
    [`${prefix}-intent-primary`]: "scope-primary",
    [`${prefix}-intent-secondary`]: "scope-secondary",
  };
}

/**
 * Inline mutation-failure text (preset save / save-as, staged preset writes).
 * `role="alert"` lives in the markup, so this is presentation only:
 * `min-w-0 break-words` keeps a long server message inside its flex row
 * instead of blowing the panel's width out.
 */
export const inlineErrorText = "scope-error text-current-hl text-caption min-w-0 break-words";

/** The least width of a popup, but never wider than a small phone with large text. */
export const popupMinWidth = (em: number) => `min-w-[min(${em}em,calc(100vw_-_1.6em))]`;

/**
 * Viewport-height cap for a positioned popper panel. The variable is the space
 * reka-ui — in a React app Radix, under its own name — measured between the
 * trigger and the viewport edge; without the cap a long list (or a trigger
 * near the bottom of the screen) renders past the viewport with no way to
 * reach the rest of it.
 */
export const popperCap =
  "max-h-[var(--reka-popper-available-height,var(--radix-popper-available-height))]";

/** {@link popperCap} for a panel that is ALL scrollable content. */
export const popperCapped = `${popperCap} overflow-y-auto`;

/**
 * {@link popperCap} for a panel with pinned chrome. The cap and the scroll
 * must sit in different boxes: weld them together and whatever the panel
 * pins — a footer, an error note — scrolls away with the content it was
 * meant to stay above. The scrolling child carries {@link panelBodyShrink}.
 */
export const popperCapShell = `${popperCap} flex flex-col overflow-hidden`;

/**
 * Scrolling middle region of a {@link popperCapShell}. `min-h-0` is
 * load-bearing: without it the box refuses to shrink below its content and
 * pushes its pinned siblings past the cap — which `overflow-hidden` then
 * clips away rather than letting anyone scroll to them.
 */
export const panelBodyShrink = "flex flex-col min-h-0 overflow-y-auto";

/** By the width of the part of the page, not of the screen: two charts may stand side by side. */
export const wider = (em: number) => `[@container(min-width:${em}em)]:`;
export const narrower = (em: number) => `[@container(max-width:${em - 0.01}em)]:`;

/** The colour behind a chart: of its layer, and without one that of the page in vunor's theme. */
export const pageColor = {
  "": "[--as-chart-page:var(--current-bg,var(--scope-light-0))]",
  "dark:": "[--as-chart-page:var(--current-bg,var(--scope-dark-0))]",
};

/**
 * The strip that marks a chosen point of a chart, or a chosen tile, also without its colour; the
 * element says at which edge.
 */
export const chosenStrip = `after:content-[''] after:absolute after:bg-current-hl ${whenForcedColors}after:bg-[Highlight] ${whenForcedColors}after:[forced-color-adjust:none] after:[print-color-adjust:exact]`;
