import { defineShortcuts } from "vunor/theme";

/** `<AsNumbers>`: a few totals with their label. They wrap, on a phone two in a line. */
export const asNumbersShortcuts = defineShortcuts({
  "as-numbers": "flex flex-wrap gap-x-$xl gap-y-$m m-0 min-w-0",
  // Old numbers while new ones come.
  "as-numbers-busy": "opacity-60",
  "as-numbers-item": "flex flex-col gap-$xxs min-w-fit max-sm:flex-[1_1_40%]",
  "as-numbers-label": "as-description",
  "as-numbers-value": "m-0 text-h4 font-600 tracking-[-0.02em] tabular-nums",
  // One per currency.
  "as-numbers-line": "block whitespace-nowrap min-h-[1lh]",
  "as-numbers-line-loading": "as-window-skeleton-row w-[6em] rounded-base",
  "as-numbers-error": "flex flex-wrap items-center gap-x-$s gap-y-$xs",
});
