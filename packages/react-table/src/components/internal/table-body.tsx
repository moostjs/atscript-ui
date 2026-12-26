import {
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentPropsWithRef,
  type FocusEvent,
  type ReactNode,
} from "react";
import { useSame } from "@atscript/react-form/internal";
import { isInside } from "../../events";
import { useAsCellComponents, useAsTableLayout, useAsTableProps, type AsGrid } from "../../hooks";
import { CellStatusContext } from "../../hooks/context";
import { gridOf } from "../../hooks/use-as-grid";
import type { AsTableRenderProps } from "../as-table";
import type { AsCells } from "../types";
import { hasNoFocus } from "./as-popover";
import { mayHaveState } from "./own-cells";
import { STOCK, type CellRenderers } from "./table-row";
import { useColumnCheck } from "./use-column-check";

/** The `<table>`: what it says of itself changes more often than what is in it. */
export function Table(props: { grid: AsGrid; className: string; children: ReactNode }) {
  const { grid, className, children } = props;
  return (
    <CellStatusContext value={gridOf(grid).cellStatus}>
      <table {...useAsTableProps(grid)} className={className}>
        {children}
      </table>
    </CellStatusContext>
  );
}

const NO_CELLS: AsCells = {};

/** How the cells are rendered: the same object while columns and components are. */
export function useCellRenderers(
  grid: AsGrid,
  { cells, renderSelectCell }: Pick<AsTableRenderProps, "cells" | "renderSelectCell">,
): CellRenderers {
  const { columns } = useAsTableLayout(grid);
  const components = useAsCellComponents(columns, grid);
  const custom = useSame(cells) ?? NO_CELLS;
  useColumnCheck("cells", custom, columns);
  const ownSelect = !!renderSelectCell;
  return useMemo(
    () => ({
      columns,
      custom,
      components,
      withText: ({ path }) => !custom[path] && STOCK.has(components[path]!),
      keyed: ownSelect || columns.some((column) => mayHaveState(column, custom, components)),
    }),
    [columns, custom, components, ownSelect],
  );
}

/**
 * The props of a `<tbody>` whose rows may go and take the focus with them: the body has it then,
 * so the keys go on working. For rows that are `keyed`; others stay and show something else.
 */
export function useBodyWithFocus<P extends ComponentPropsWithRef<"tbody">>(
  props: P,
  keyed: boolean,
): P {
  /** The body, while the focus is in it. */
  const focused = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (keyed && focused.current && hasNoFocus()) focused.current.focus({ preventScroll: true });
  });
  return {
    ...props,
    onFocus(event: FocusEvent<HTMLElement>) {
      if (isInside(event)) focused.current = event.currentTarget;
    },
    // Not told for an element that is taken away.
    onBlur(event: FocusEvent<HTMLElement>) {
      if (!event.currentTarget.contains(event.relatedTarget)) focused.current = null;
    },
  };
}
