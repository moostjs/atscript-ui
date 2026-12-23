import { createContext, use } from "react";
import type { ReactiveTableState } from "@atscript/ui-core/table";
import type { ComputedRef } from "@atscript/ui-core/reactivity";
import type { AsTableMaps } from "../components/types";
import { coreOf, type AsTableCore, type AsTableHandle } from "./table-handle";

/** What a table root hands down: one object, the same for as long as its table is. */
export interface TableContextValue {
  table: AsTableHandle;
  /** The maps as they are now. */
  maps: ComputedRef<AsTableMaps>;
}

export const TableContext = createContext<TableContextValue | null>(null);

export const useMaybeTableContext = (): TableContextValue | null => use(TableContext);

export function useRequiredContext(hook: string): TableContextValue {
  const context = use(TableContext);
  if (!context) throw new Error(`${hook} works inside <AsTableRoot> only.`);
  return context;
}

/** The core of the table around the caller, or of `table`. */
export function useCore(hook: string, table?: AsTableHandle): AsTableCore {
  const around = use(TableContext)?.table;
  const handle = table ?? around;
  if (!handle) throw new Error(`${hook} works inside <AsTableRoot>, or with a table's handle.`);
  return coreOf(handle);
}

/** Its state. */
export const useCoreState = (hook: string, table?: AsTableHandle): ReactiveTableState =>
  useCore(hook, table).state;

/** The handle of the table around the caller, for its functions: see {@link AsTableHandle}. */
export function useTableContext(): AsTableHandle {
  return useRequiredContext("useTableContext").table;
}
