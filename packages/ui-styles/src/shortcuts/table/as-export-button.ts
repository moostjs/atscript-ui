import { defineShortcuts } from "vunor/theme";

/**
 * `<AsExportButton>`: a button that fills from the left while the export runs, and "Cancel" beside
 * it. A message below says why there is no file.
 */
export const asExportButtonShortcuts = defineShortcuts({
  "as-export-button": "inline-flex flex-wrap items-center gap-$xs min-w-0",
  "as-export-button-btn": {
    "": "scope-neutral c8-chrome btn relative overflow-hidden shrink-0",
    // There is no connection. It keeps the focus and can say why.
    "[&[data-off]]:": "opacity-50 cursor-default",
  },
  // `--as-export-part`: from 0 to 100, missing while nobody knows how far it is.
  "as-export-button-fill":
    "absolute inset-y-0 left-0 w-[calc(var(--as-export-part,0)*1%)] scope-primary bg-current-hl/20 motion-safe:transition-[width]",
  "as-export-button-label": "relative tabular-nums",
  "as-export-button-cancel": "scope-neutral c8-flat btn shrink-0",
  "as-export-button-error": "scope-error text-callout text-current-hl",
});
