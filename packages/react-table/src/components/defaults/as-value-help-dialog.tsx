import { Dialog } from "radix-ui";
import type { ClientFactory, ValueHelpInfo, ValueHelpScope } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { useValueHelpTable, type AsRow } from "../../hooks";
import { AsDialog, CloseButton } from "../internal/as-dialog";
import { ValueHelpTable } from "../internal/value-help-table";

export interface AsValueHelpDialogProps {
  /** The binding whose dictionary it lists. */
  info: ValueHelpInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A row was picked: Enter, or a double click. The dialog closes. */
  onPick: (row: AsRow) => void;
  /** The scope with the values of the form. Default: the binding's own. */
  scope?: ValueHelpScope | undefined;
  /** Text to search for first. */
  search?: string | undefined;
  title?: string | undefined;
  /** Default: the app's. */
  clientFactory?: ClientFactory | undefined;
  /** It closed and gives the focus back; `event.preventDefault()` to put it elsewhere. */
  onCloseAutoFocus?: ((event: Event) => void) | undefined;
}

/** A dictionary as a table in a dialog, to pick one row of: searched, filtered, sorted. */
export function AsValueHelpDialog(props: AsValueHelpDialogProps) {
  const { open, onOpenChange, title, onCloseAutoFocus } = props;
  const { t } = useAsLocale();
  return (
    <AsDialog
      open={open}
      onClose={() => onOpenChange(false)}
      overlayClassName="as-value-help-dialog-overlay"
      className="as-value-help-dialog-content"
      firstFocus={(content) =>
        content.querySelector<HTMLElement>(".as-filter-value-help-search") ??
        content.querySelector<HTMLElement>("tbody[tabindex='0']")
      }
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className="as-value-help-dialog-header">
        <Dialog.Title className="as-value-help-dialog-title">{title}</Dialog.Title>
        <Dialog.Description className="as-sr-only">{t("UI_FORM_PICK_HINT")}</Dialog.Description>
        <CloseButton className="as-value-help-dialog-close" />
      </div>
      <Rows {...props} />
    </AsDialog>
  );
}

function Rows(props: AsValueHelpDialogProps) {
  const { info, scope, search, clientFactory, onPick, onOpenChange } = props;
  const table = useValueHelpTable(info, {
    filter: scope ? scope.filter : info.filter,
    pinned: scope ? scope.pinned : info.pinned,
    search,
    clientFactory,
    onPick(row) {
      onPick(row);
      onOpenChange(false);
    },
  });
  return <ValueHelpTable table={table} isDictionary select="none" />;
}
