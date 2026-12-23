import { useRef } from "react";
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
  scope?: ValueHelpScope;
  /** Text to search for first. */
  search?: string;
  title?: string;
  /** Default: the app's. */
  clientFactory?: ClientFactory;
  /** It closed and gives the focus back; `event.preventDefault()` to put it elsewhere. */
  onCloseAutoFocus?: (event: Event) => void;
}

/** A dictionary as a table in a dialog, to pick one row of: searched, filtered, sorted. */
export function AsValueHelpDialog(props: AsValueHelpDialogProps) {
  const { open, onOpenChange, title, onCloseAutoFocus } = props;
  const { t } = useAsLocale();
  const body = useRef<HTMLDivElement>(null);
  return (
    <AsDialog
      open={open}
      onClose={() => onOpenChange(false)}
      overlayClassName="as-value-help-dialog-overlay"
      className="as-value-help-dialog-content"
      firstFocus={() =>
        body.current?.querySelector<HTMLElement>(".as-filter-value-help-search") ??
        body.current?.querySelector<HTMLElement>("tbody[tabindex='0']")
      }
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className="as-value-help-dialog-header">
        <Dialog.Title className="as-value-help-dialog-title">{title}</Dialog.Title>
        <Dialog.Description className="as-sr-only">{t("UI_FORM_PICK_HINT")}</Dialog.Description>
        <CloseButton className="as-value-help-dialog-close" />
      </div>
      <div ref={body} style={{ display: "contents" }}>
        <Rows {...props} />
      </div>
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
