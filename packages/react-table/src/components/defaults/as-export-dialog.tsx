import { Dialog } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { AsDialog } from "../internal/as-dialog";
import { ExportSettings } from "../internal/export-settings";
import type { AsExportDialogProps } from "../types";

/**
 * The settings before an export of `<AsExportButton>`, with a preview of the file; while it runs, how
 * far it is. Closing it then hides it, and the export goes on.
 */
export function AsExportDialog(props: AsExportDialogProps) {
  const { t } = useAsLocale();
  const { open, setOpen, running } = props.exporter;
  return (
    <AsDialog
      open={open}
      onClose={() => setOpen(false)}
      overlayClassName="as-export-dialog-overlay"
      className={
        running ? "as-export-dialog-content as-export-dialog-running" : "as-export-dialog-content"
      }
      onOpenAutoFocus={(content) => {
        const main = content.querySelector<HTMLElement>(".as-filter-btn-apply:not(:disabled)");
        main?.focus({ preventScroll: true });
      }}
    >
      <div className="as-export-dialog-header">
        <Dialog.Title className="as-export-dialog-title">{t("UI_EXPORT")}</Dialog.Title>
        <Dialog.Description className="as-sr-only">{t("UI_EXPORT_DESCRIPTION")}</Dialog.Description>
        <Dialog.Close
          className="as-export-dialog-close"
          aria-label={running ? t("UI_EXPORT_HIDE") : t("UI_CLOSE")}
        >
          <span className="i-as-close" aria-hidden="true" />
        </Dialog.Close>
      </div>
      <ExportSettings {...props} />
    </AsDialog>
  );
}
