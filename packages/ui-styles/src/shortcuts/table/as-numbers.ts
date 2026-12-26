import { defineShortcuts } from "vunor/theme";

/** `<AsNumbers>`: a few totals with their label. They share the width, on a phone two in a line. */
export const asNumbersShortcuts = defineShortcuts({
  "as-numbers": "flex flex-wrap gap-x-$xl max-sm:gap-x-$l gap-y-$m m-0 min-w-0",
  // Old numbers while new ones come.
  "as-numbers-busy": "[&>*]:opacity-60",
  "as-numbers-item": "flex flex-col gap-$xxs min-w-fit flex-[1_0_auto] max-sm:flex-[1_1_40%]",
  "as-numbers-label": "as-description",
  // It keeps the height of the most lines it had (`--as-numbers-lines`), and the width of the longest
  // ones (`data-room`, unseen), else the numbers wrap in another way: nothing below moves.
  "as-numbers-value": {
    "": "m-0 min-h-[calc(var(--as-numbers-lines,1)*1lh)] text-h4 max-sm:text-h5 font-600 max-sm:font-600 tracking-[-0.02em] tabular-nums",
    "after:":
      "content-[attr(data-room)] block h-0 overflow-hidden invisible whitespace-pre pointer-events-none",
  },
  // One per currency.
  "as-numbers-line": "block whitespace-nowrap min-h-[1lh]",
  "as-numbers-line-loading": "as-window-skeleton-row w-[6em] rounded-base",
  "as-numbers-error": "flex flex-wrap items-center gap-x-$s gap-y-$xs",
});
