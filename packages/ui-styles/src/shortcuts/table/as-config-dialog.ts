import { defineShortcuts } from "vunor/theme";
import { dialogOverlay, listDialog } from "./_shared";

export const asConfigDialogShortcuts = defineShortcuts({
  "as-config-dialog-overlay": dialogOverlay,
  "as-config-dialog-content": listDialog,
  "as-config-dialog-header": "flex items-center gap-$m px-$l py-$m border-b-1 flex-shrink-0",
  "as-config-dialog-title": "m-0 min-w-0 text-body-l font-600 truncate tracking-[-0.01em]",
  "as-config-dialog-close": "as-dialog-close",
  "as-config-dialog-tabs": "[container-type:inline-size] flex flex-col flex-1 min-h-0",
  "as-config-dialog-footer": "flex items-center gap-$s px-$l py-$m border-t-1 flex-shrink-0",
});
