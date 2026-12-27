import { Dialog } from "radix-ui";
import { rowsLabel } from "@atscript/ui-table";
import { roomOf, rowCountOf } from "@atscript/ui-core/table";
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
import { cx } from "../../class-names";
import type { AsGroupRowsDialogProps } from "../types";

/** The single rows of a group of `<AsAnalyticalTable>`, as a table in a dialog. */
export function AsGroupRowsDialog(props: AsGroupRowsDialogProps) {
  const { open, onOpenChange, onCloseAutoFocus, ...rows } = props;
  // Where the group says it: the dialog has its height before its rows are there.
  const rowCount = rowCountOf(rows.row);
  return (
    <AsDialog
      open={open}
      onClose={() => onOpenChange(false)}
      overlayClassName="as-group-rows-dialog-overlay"
      className={cx(
        "as-group-rows-dialog-content",
        rowCount !== undefined && "as-group-rows-dialog-fits",
      )}
      firstFocus={(content) => content.querySelector<HTMLElement>("tbody[tabindex='0']")}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <Rows key={rows.row.key} {...rows} rowCount={rowCount} />
    </AsDialog>
  );
}

interface RowsProps extends Omit<
  AsGroupRowsDialogProps,
  "open" | "onOpenChange" | "onCloseAutoFocus"
> {
  /** How many there will be, where that is known. */
  rowCount: number | undefined;
}

function Rows({ row, filter, link, rowActionsColumn, rowCount }: RowsProps) {
  const maps = useAsTableMaps();
  const table = useAsGroupRowsTable(filter);
  const { t } = useAsLocale();
  const isMessage = useTableState(
    (state) => !state.loading && (!!state.queryError || state.totalCount === 0),
    table,
  );
  return (
    <>
      <div className="as-group-rows-dialog-header">
        <div className="as-group-rows-dialog-titles">
          <Dialog.Title className="as-group-rows-dialog-title">{row.pathText}</Dialog.Title>
          <Dialog.Description className="as-group-rows-dialog-sub">
            <Count table={table} />
          </Dialog.Description>
        </div>
        <div className="as-group-rows-dialog-actions">
          {link && (
            <a className="as-group-rows-dialog-link" href={link.href} onClick={link.follow}>
              {t("UI_GROUP_ROWS_PAGE")}
            </a>
          )}
          {maps.controls?.configDialog !== null && (
            <button
              type="button"
              className="as-grouping-btn"
              aria-label={t("UI_GROUP_ROWS_COLUMNS")}
              title={t("UI_GROUP_ROWS_COLUMNS")}
              onClick={(event) => {
                // Safari does not focus a button that is clicked, and the dialog gives the focus back.
                event.currentTarget.focus({ preventScroll: true });
                table.showConfigDialog("columns", ["columns", "sorters"]);
              }}
            >
              <span className="as-grouping-btn-icon i-as-columns" aria-hidden="true" />
              <span className="as-grouping-btn-label as-grouping-btn-label-wide">
                {t("UI_TABLE_COLUMNS")}
              </span>
            </button>
          )}
          <CloseButton className="as-group-rows-dialog-close" />
        </div>
      </div>
      <div className="as-group-rows-dialog-body">
        <AsTableRoot table={table} {...maps}>
          <AsWindowTable
            maxRows={roomOf(rowCount, isMessage)}
            rowActionsColumn={rowActionsColumn}
          />
        </AsTableRoot>
      </div>
    </>
  );
}

/** How many rows there are; the line stays as high until that is known. */
function Count({ table }: { table: AsTableHandle }) {
  const { t, locale } = useAsLocale();
  const count = useTableState(
    (state) =>
      state.loading || state.queryError || !state.totalCountKnown ? undefined : state.totalCount,
    table,
  );
  return count === undefined ? "\u00A0" : rowsLabel(count, t, locale);
}
