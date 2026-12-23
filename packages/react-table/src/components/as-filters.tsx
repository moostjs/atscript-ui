import { useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Slot } from "radix-ui";
import type { ColumnDef } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { filterExprKey } from "@atscript/ui-table";
import {
  useAsControls,
  useAsFilterBar,
  useTableContext,
  useTableState,
  type UseAsFilterBarReturn,
} from "../hooks";
import { AsFilterField } from "./defaults/as-filter-field";
import { AsResidualFilter } from "./defaults/as-residual-filter";
import { AsPopover } from "./internal/as-popover";

/** What `renderOverflowTrigger` gets. */
export interface AsFiltersTriggerState {
  /** How many of the fields behind the button filter the table. */
  activeCount: number;
  isOpen: boolean;
}

/** What `renderOverflow` gets. */
export interface AsFiltersOverflowState {
  /** The columns of the fields behind the button. */
  columns: ColumnDef[];
  close: () => void;
}

export interface AsFiltersProps {
  /** The fields to show. Default: the table's `filterFields`. */
  filterFields?: string[] | undefined;
  /** Fields shown in the bar itself; the others go behind a button. Default: all of them. */
  maxVisible?: number | undefined;
  /** `"none"`: the fields past `maxVisible` are not shown, for an app that shows them elsewhere. */
  overflow?: "popover" | "none" | undefined;
  /** Shows the conditions no field can hold, such as those of a link. Default `true`. */
  residual?: boolean | undefined;
  /** The popover with the other fields is open. Left out, it keeps that itself. */
  overflowOpen?: boolean | undefined;
  onOverflowOpenChange?: ((open: boolean) => void) | undefined;
  /** The popover opens and focuses its first field; `event.preventDefault()` keeps the focus. */
  onOverflowOpenAutoFocus?: ((event: Event) => void) | undefined;
  /** It closed and gives the focus back to its button; `event.preventDefault()` keeps it from that. */
  onOverflowCloseAutoFocus?: ((event: Event) => void) | undefined;
  /** The button that opens it, one element. */
  renderOverflowTrigger?: ((state: AsFiltersTriggerState) => ReactElement) | undefined;
  /** What is in it. */
  renderOverflow?: ((state: AsFiltersOverflowState) => ReactNode) | undefined;
}

/**
 * The filter bar: a field for each of the table's `filterFields`. It has no element of its own, so
 * the fields are the children of your toolbar.
 */
export function AsFilters(props: AsFiltersProps) {
  const { filterFields, maxVisible, overflow = "popover", residual = true } = props;
  const { filterField: Field, residualFilter: Residual } = useAsControls({
    filterField: AsFilterField,
    residualFilter: AsResidualFilter,
  });
  const bar = useAsFilterBar({ fields: filterFields, maxVisible });
  return (
    <>
      {bar.visible.map((column) => (
        <Field key={column.path} column={column} />
      ))}
      {residual &&
        bar.residualFilters.map((expr, index) => (
          <Residual key={filterExprKey(expr)} expr={expr} index={index} />
        ))}
      {overflow === "popover" && bar.overflow.length > 0 && <Overflow {...props} bar={bar} />}
    </>
  );
}

function Overflow(props: AsFiltersProps & { bar: UseAsFilterBarReturn }) {
  const { bar, renderOverflow, renderOverflowTrigger, overflowOpen, onOverflowOpenChange } = props;
  const { t } = useAsLocale();
  const { filterField: Field } = useAsControls({ filterField: AsFilterField });
  const [own, setOwn] = useState(false);
  const open = overflowOpen ?? own;
  function setOpen(next: boolean) {
    setOwn(next);
    onOverflowOpenChange?.(next);
  }
  // Opened from a field in it, the dialog gives the focus back to that field.
  const editing = useTableState((state) => state.filterDialogColumn !== null);
  const table = useTableContext();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const { activeOverflowCount: activeCount, overflow: columns } = bar;
  const close = () => setOpen(false);
  return (
    <>
      <Slot.Root
        ref={button}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-state={open ? "open" : "closed"}
        onClick={() => setOpen(!open)}
      >
        {renderOverflowTrigger ? (
          renderOverflowTrigger({ activeCount, isOpen: open })
        ) : (
          <button
            type="button"
            className="as-filters-overflow-trigger"
            aria-label={t("UI_TABLE_MORE_FILTERS")}
          >
            <span className="i-as-filter as-filters-overflow-trigger-icon" aria-hidden="true" />
            {activeCount > 0 && <span className="as-filters-overflow-badge">{activeCount}</span>}
            <span className="i-as-chevron-down as-filters-overflow-chevron" aria-hidden="true" />
          </button>
        )}
      </Slot.Root>
      <AsPopover
        open={open}
        onClose={() => {
          // Escape, while the dialog is on its way.
          if (table.getState().filterDialogColumn) table.closeFilterDialog();
          else close();
        }}
        button={button}
        id={id}
        className="as-filters-overflow"
        label={t("UI_TABLE_MORE_FILTERS")}
        align="end"
        held={editing}
        onOpenAutoFocus={props.onOverflowOpenAutoFocus}
        onCloseAutoFocus={props.onOverflowCloseAutoFocus}
      >
        {renderOverflow
          ? renderOverflow({ columns, close })
          : columns.map((column) => <Field key={column.path} column={column} />)}
      </AsPopover>
    </>
  );
}
