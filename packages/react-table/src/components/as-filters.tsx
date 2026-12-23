import { useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Popover, Slot } from "radix-ui";
import type { ColumnDef } from "@atscript/ui";
import { useAsOutsidePress } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { filterExprKey } from "@atscript/ui-table";
import { useAsControls, useAsFilterBar, useTableState, type UseAsFilterBarReturn } from "../hooks";
import { AsFilterField } from "./defaults/as-filter-field";
import { AsResidualFilter } from "./defaults/as-residual-filter";

export interface AsFiltersProps {
  /** The fields to show. Default: the table's `filterFields`. */
  filterFields?: string[];
  /** Fields shown in the bar itself; the others go behind a button. Default: all of them. */
  maxVisible?: number;
  /** `"none"`: the fields past `maxVisible` are not shown, for an app that shows them elsewhere. */
  overflow?: "popover" | "none";
  /** Shows the conditions no field can hold, such as those of a link. Default `true`. */
  residual?: boolean;
  /** The popover with the other fields is open. Left out, it keeps that itself. */
  overflowOpen?: boolean;
  onOverflowOpenChange?: (open: boolean) => void;
  /** The popover opens and focuses its first field; `event.preventDefault()` keeps the focus. */
  onOverflowOpenAutoFocus?: (event: Event) => void;
  /** It closed and gives the focus back to its button; `event.preventDefault()` keeps it from that. */
  onOverflowCloseAutoFocus?: (event: Event) => void;
  /** The button that opens it, one element. */
  renderOverflowTrigger?: (state: { activeCount: number; open: boolean }) => ReactElement;
  /** What is in it. */
  renderOverflow?: (content: { columns: ColumnDef[]; close: () => void }) => ReactNode;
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
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const isInside = (target: EventTarget | null) =>
    [button, content].some((part) => part.current?.contains(target as Node));
  useAsOutsidePress(open && !editing, isInside, () => setOpen(false));
  const { activeOverflowCount: activeCount, overflow: columns } = bar;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <Slot.Root
          ref={button}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          data-state={open ? "open" : "closed"}
          onClick={() => setOpen(!open)}
        >
          {renderOverflowTrigger ? (
            renderOverflowTrigger({ activeCount, open })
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
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          id={id}
          className="as-filters-overflow"
          align="end"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={props.onOverflowOpenAutoFocus}
          onCloseAutoFocus={(event) => {
            props.onOverflowCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            event.preventDefault();
            const { activeElement, body } = document;
            // Not after a press on something else that took the focus.
            if (!activeElement || activeElement === body) button.current?.focus();
          }}
          onInteractOutside={(event) => {
            if (editing || isInside(event.target)) event.preventDefault();
          }}
        >
          {renderOverflow
            ? renderOverflow({ columns, close: () => setOpen(false) })
            : columns.map((column) => <Field key={column.path} column={column} />)}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
