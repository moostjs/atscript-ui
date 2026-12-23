import { AlertDialog } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsConfirm } from "../../hooks";
import { AsDialog } from "../internal/as-dialog";

const SCOPES: Readonly<Record<string, string>> = {
  good: "as-confirm-dialog-confirm-good",
  warn: "as-confirm-dialog-confirm-warn",
  error: "as-confirm-dialog-confirm-error",
  primary: "as-confirm-dialog-confirm-primary",
  secondary: "as-confirm-dialog-confirm-secondary",
  neutral: "as-confirm-dialog-confirm-neutral",
};

/** Asks before an action. A press beside it does not answer. */
export function AsConfirmDialog() {
  const { t } = useAsLocale();
  const { request, isOpen, accept, dismiss, release } = useAsConfirm();
  return (
    <AsDialog
      alert
      open={isOpen}
      onClose={dismiss}
      onLeft={release}
      overlayClassName="as-confirm-dialog-overlay"
      className="as-confirm-dialog-content"
    >
      <div className="as-confirm-dialog-body-wrap">
        <AlertDialog.Title className="as-confirm-dialog-title">
          {t("UI_CONFIRMATION")}
        </AlertDialog.Title>
        <AlertDialog.Description className="as-confirm-dialog-body">
          {request?.message}
        </AlertDialog.Description>
      </div>
      <div className="as-confirm-dialog-footer">
        <AlertDialog.Cancel className="as-confirm-dialog-cancel">
          {request?.cancelButton ?? t("UI_CANCEL")}
        </AlertDialog.Cancel>
        <button
          type="button"
          className={cx("as-confirm-dialog-confirm", request?.scope && SCOPES[request.scope])}
          onClick={accept}
        >
          {request?.confirmButton ?? t("UI_CONFIRM")}
        </button>
      </div>
    </AsDialog>
  );
}
