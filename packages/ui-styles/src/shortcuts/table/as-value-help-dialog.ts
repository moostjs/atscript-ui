import { defineShortcuts } from "vunor/theme";
import { dialogOverlay, listDialog } from "./_shared";

/**
 * `<AsValueHelpDialog>`: a form field's picker dialog — the
 * dictionary as a table (`as-filter-value-help-*` inside), one row picked.
 * Fixed desktop size like the filter dialog; full screen on mobile.
 */
export const asValueHelpDialogShortcuts = defineShortcuts({
  "as-value-help-dialog-overlay": dialogOverlay,
  "as-value-help-dialog-content": listDialog,
  "as-value-help-dialog-header": "flex items-center justify-between gap-$m px-$l py-$m border-b-1",
  "as-value-help-dialog-title": "m-0 text-body-l font-600 tracking-[-0.01em]",
  "as-value-help-dialog-close": "as-close-btn",
});
