import { Dialog } from "radix-ui";
import { rowsLabel } from "@atscript/ui-table";
import { useAsLocale } from "@atscript/react-form/locale";
import {
  useAsGroupRowsTable,
  useAsTableMaps,
  useTableState,
  type AsTableHandle,
} from "../../hooks";
import { AsTableRoot } from "../as-table-root";
import { AsWindowTable } from "../as-window-table";
import { AsDialog, CloseButton } from "../internal/as-dialog";
import type { AsGroupRowsDialogProps } from "../types";

/** The single rows of a group of `<AsAnalyticalTable>`, as a table in a dialog. */
export function AsGroupRowsDialog(props: AsGroupRowsDialogProps) {
  const { open, onOpenChange, row, filter, onCloseAutoFocus } = props;
  return (
    <AsDialog
      open={open}
      onClose={() => onOpenChange(false)}
      overlayClassName="as-group-rows-dialog-overlay"
      className="as-group-rows-dialog-content"
      firstFocus={(content) => content.querySelector<HTMLElement>("tbody[tabindex='0']")}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <Rows key={row.key} row={row} filter={filter} />
    </AsDialog>
  );
}

function Rows({ row, filter }: Pick<AsGroupRowsDialogProps, "row" | "filter">) {
  const maps = useAsTableMaps();
  const table = useAsGroupRowsTable(filter);
  return (
    <>
      <div className="as-group-rows-dialog-header">
        <div className="as-group-rows-dialog-titles">
          <Dialog.Title className="as-group-rows-dialog-title">{row.pathText}</Dialog.Title>
          <Dialog.Description className="as-group-rows-dialog-sub">
            <Count table={table} />
          </Dialog.Description>
        </div>
        <CloseButton className="as-group-rows-dialog-close" />
      </div>
      <div className="as-group-rows-dialog-body">
        <AsTableRoot table={table} {...maps}>
          <AsWindowTable />
        </AsTableRoot>
      </div>
    </>
  );
}

/** How many rows there are; the line stays as high until that is known. */
function Count({ table }: { table: AsTableHandle }) {
  const { t } = useAsLocale();
  const count = useTableState(
    (state) =>
      state.loading || state.queryError || !state.totalCountKnown ? undefined : state.totalCount,
    table,
  );
  return count === undefined ? "\u00A0" : rowsLabel(count, t);
}
