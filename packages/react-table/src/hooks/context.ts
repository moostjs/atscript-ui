import { createContext, use } from "react";
import { useHydrating } from "@atscript/react-form/internal";
import type { ReactiveTableState, UiStatusInfo } from "@atscript/ui-core/table";
import type { AsTableMaps } from "../components/types";
import { coreOf, type AsTableCore } from "./table-handle";
import type { AsRow, AsTableHandle } from "./table-types";
import type { ColumnDef } from "@atscript/ui";

/** What a table root hands down: one object, the same for as long as its table is. */
export interface TableContextValue {
  table: AsTableHandle;
}

export const TableContext = createContext<TableContextValue | null>(null);

/** The maps of the render around: a component in them is one for the rows of that render too. */
export const MapsContext = createContext<AsTableMaps>({});

/** `cellStatus` of the grid around: the table knows it only once the grid is on the page. */
export const CellStatusContext = createContext<
  ((row: AsRow, column: ColumnDef) => UiStatusInfo | undefined) | null
>(null);

export const useMaybeTableContext = (): TableContextValue | null => use(TableContext);

export function useRequiredContext(hook: string): TableContextValue {
  const context = use(TableContext);
  if (!context) throw new Error(`[atscript-ui] ${hook} works inside <AsTableRoot> only.`);
  return context;
}

/**
 * The core of the table around the caller, or of `table`, to show: while the caller hydrates, the
 * one that says what the server said.
 */
export function useCore(hook: string, table?: AsTableHandle): AsTableCore {
  const around = use(TableContext)?.table;
  const hydrating = useHydrating();
  const handle = table ?? around;
  if (!handle)
    throw new Error(`[atscript-ui] ${hook} works inside <AsTableRoot>, or with a table's handle.`);
  const core = coreOf(handle);
  return hydrating ? core.atFirst() : core;
}

/** Its state. */
export const useCoreState = (hook: string, table?: AsTableHandle): ReactiveTableState =>
  useCore(hook, table).state;

/** The handle of the table around the caller, for its functions: see {@link AsTableHandle}. */
export function useTableContext(): AsTableHandle {
  return useRequiredContext("useTableContext").table;
}
