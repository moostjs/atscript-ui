import type { RowActionsConfig } from "@atscript/ui-table";
import type { TableActionsOptions } from "./table-state";
import type { MainActionRegistry } from "./main-action-registry";
import type { MainActionRequest, ReactiveTableState } from "./types";

/**
 * What a table with groups does for the one with the rows of a group (`TableCoreOptions.rowsOf`): on
 * the page they are one table, so what the app says of its rows counts in both.
 */
export interface RowsHost {
  /** The app listens for the main action of a row. */
  hasMainActionListener: () => boolean;
  tellMainAction: (request: MainActionRequest) => void;
  /** Of a row that this table shows below its group. */
  runMainAction: MainActionRegistry["runMainAction"];
  rowActions: () => RowActionsConfig | undefined;
  refreshOnAction: () => boolean;
  /** An action has changed rows: the totals and the rows of this table are old, too. */
  refreshAfterAction: () => void;
  /** Tells the app how an action has ended. */
  onResolved: NonNullable<TableActionsOptions["onResolved"]>;
}

const hosts = new WeakMap<ReactiveTableState, RowsHost>();
export const rowsHostOf = (state: ReactiveTableState | undefined): RowsHost | undefined =>
  state && hosts.get(state);

/** Of the tables with the rows of a group. */
const guests = new WeakSet<ReactiveTableState>();
/** Whether `state` has the rows of a group of another table. */
export const isRowsGuest = (state: ReactiveTableState): boolean => guests.has(state);

export function joinRowsHost(state: ReactiveTableState, own: RowsHost, isGuest: boolean): void {
  hosts.set(state, own);
  if (isGuest) guests.add(state);
}
