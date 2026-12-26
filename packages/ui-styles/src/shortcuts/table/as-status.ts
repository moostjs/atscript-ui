import { defineShortcuts } from "vunor/theme";

const whenForcedColors = "[@media(forced-colors:active)]:";

/** The element says its status in `data-as-status`; the scope of it gives the colours. */
const scopes = {
  "[&:is([data-as-status=good])]:": "scope-good",
  "[&:is([data-as-status=warning])]:": "scope-warn",
  "[&:is([data-as-status=error])]:": "scope-error",
  "[&:is([data-as-status=info])]:": "scope-primary",
  "[&:is([data-as-status=neutral])]:": "scope-neutral",
};

export const asStatusShortcuts = defineShortcuts({
  // A word with its colour. An app's own markup may set the scope itself, without `data-as-status`.
  // An opaque fill: over a selected row a translucent one leaves too little contrast.
  "as-status-badge": {
    "": "inline-flex items-center gap-$xs max-w-full px-$s py-[0.15em] rounded-full text-callout font-500 whitespace-nowrap surface-100",
    ...scopes,
    // The fill goes there.
    [whenForcedColors]: "border-1",
  },
  // Inline, so that a long text ends in an ellipsis like that of any other cell.
  "as-cell-status": { "": "font-600 text-current-hl", ...scopes },

  // Each status has a shape of its own: colour alone says nothing to many. By the element around it,
  // not by any further out: a row has a status, too.
  "as-status-icon": {
    "": "inline-block flex-shrink-0 size-[1.15em] align-[-0.2em]",
    "[.as-cell-status>&]:": "mr-$xs",
    "[:is([data-as-status=good])>&]:": "i-as-status-good",
    "[:is([data-as-status=warning])>&]:": "i-as-status-warning",
    "[:is([data-as-status=error])>&]:": "i-as-status-error",
    "[:is([data-as-status=info])>&]:": "i-as-status-info",
    "[:is([data-as-status=neutral])>&]:": "i-as-status-neutral",
    // Forced colours would paint the mask in the colour of the page.
    [whenForcedColors]: "[forced-color-adjust:none] !bg-[CanvasText]",
  },
});

const MARKS = {
  good: "before:border-good-600 dark:before:border-good-400 before:[border-left-style:double]",
  warning: "before:border-warn-600 dark:before:border-warn-400 before:[border-left-style:dashed]",
  error: "before:border-error-600 dark:before:border-error-400 before:[border-left-style:solid]",
  info: "before:border-primary-600 dark:before:border-primary-400 before:[border-left-style:dotted]",
  neutral:
    "before:border-neutral-600 dark:before:border-neutral-400 before:[border-left-style:solid]",
};
/** `:where`: the states of a row, such as selected, paint over it. */
const row = (status: string) => `[&_tbody_:where(tr[data-as-status=${status}])]:`;

/**
 * A row with a status (`data-as-status` on its `<tr>`), as a part of `as-table`: a line at its side, in
 * another style for each status, and a hint of its colour. The line is a border, which forced
 * colours keep. Colours of the palette, not a scope: that would colour what is in the row, too.
 */
export const rowStatusMarks = {
  "[&_tbody_tr:is([data-as-status])>td:first-child]:":
    "relative before:content-[''] before:absolute before:left-0 before:inset-y-0 before:border-0 before:border-l-[0.25em] before:pointer-events-none",
  ...Object.fromEntries(
    Object.entries(MARKS).map(([status, mark]) => [
      `[&_tbody_tr:is([data-as-status=${status}])>td:first-child]:`,
      mark,
    ]),
  ),
  [row("good")]: "bg-good-500/5",
  [row("warning")]: "bg-warn-500/5",
  [row("error")]: "bg-error-500/5",
  [row("info")]: "bg-primary-500/5",
};
