import type { ClientLike } from "@atscript/db-client";
import type { OrUndefined } from "@atscript/react-form";
import { DEV } from "@atscript/ui";
import type { TTableActionInfo } from "@atscript/ui-table";
import type {
  ActionQueryTarget,
  ActionResult,
  ActionTriggerOpts,
  InvokeOpts,
  PresetSurface,
  QueryErrorKind,
  ReactiveTableState,
  TableActionsState,
} from "@atscript/ui-core/table";
import type { Unit } from "@atscript/ui-core/reactivity";
import { forReact, type AsTableEvent } from "../events";
import type { OwnRows, RenderedRows } from "./own-rows";
import { functionsOf, plainView, setModels, type FunctionsOf, type Plain } from "./plain";

/** A row of a table, as its source gives it. */
export type AsRow = Record<string, unknown>;

/**
 * What a table shows, as plain values, and the functions that read it (`cellText`, `isPkSelected`,
 * `dataAt`). Read it with `useTableState`; the children of `<AsTableRoot>` get it too.
 */
export type AsTableState = Omit<
  Plain<ReactiveTableState>,
  "actions" | "preset" | "cellBindings"
> & {
  /** The table's actions, and which are running. */
  readonly actions: Plain<TableActionsState>;
  /** The table's presets. */
  readonly preset: Plain<PresetSurface>;
};

/**
 * What `table.set` writes; `undefined` leaves a model as it is. The table does the rest itself: it
 * goes back to the first page, asks for the rows.
 */
export interface AsTableModels extends OrUndefined<
  Partial<
    Pick<
      { -readonly [K in keyof AsTableState]: AsTableState[K] },
      | "filters"
      | "residualFilters"
      | "filterFields"
      | "sorters"
      | "columnNames"
      | "columnWidths"
      | "pagination"
      | "searchTerm"
      | "ignoreSortersWhenSearched"
      | "selectedRows"
      | "querySelection"
      | "topIndex"
      | "configDialogOpen"
      | "configTab"
    >
  >
> {}

/** What an action is run on. Left out: what is selected. */
export interface AsActionTriggerOptions extends OrUndefined<Omit<ActionTriggerOpts, "event">> {
  /** The user's event, handed on to `onAction`. */
  event?: AsTableEvent | undefined;
}

export interface AsActionInvokeOptions extends OrUndefined<Omit<InvokeOpts, "event">> {
  /** The user's event, handed on to `onAction`. */
  event?: AsTableEvent | undefined;
}

/** `actions` of a table's handle. */
export interface AsTableActionsHandle {
  /**
   * Runs an action as our buttons do: it asks, shows the form of one with an input, follows a link.
   * `undefined`: nothing ran.
   */
  trigger: (
    action: TTableActionInfo,
    options?: AsActionTriggerOptions,
  ) => Promise<ActionResult | undefined>;
  /** Runs an action without a question, on `pk`: a row's identifier, or an array of them. Never throws. */
  invoke: (
    action: TTableActionInfo,
    pk?: Record<string, unknown> | Record<string, unknown>[],
    options?: AsActionInvokeOptions,
  ) => Promise<ActionResult>;
  /** The link of an action for a row, else for what is selected; `undefined`: it has none. */
  href: (
    action: TTableActionInfo,
    options?: Pick<AsActionTriggerOptions, "row" | "ids">,
  ) => string | undefined;
  /** How many rows a run on every row that matches would cover now; `undefined`: counting failed. */
  countTarget: (
    action: TTableActionInfo,
    target: ActionQueryTarget,
    event?: AsTableEvent,
  ) => Promise<number | undefined>;
}

/**
 * A table, from `useTable`: what to do with it. The object is the same for the life of the
 * component that made it. Its functions are for events and effects: one called while rendering
 * says what is true then, and nothing renders again when that changes. What the table shows is
 * read with `useTableState`, which has the reading functions too.
 */
export interface AsTableHandle extends Omit<
  FunctionsOf<ReactiveTableState>,
  "clientFactory" | "cellBindings"
> {
  /**
   * Writes the table's models: `table.set({ searchTerm: "bolt" })`. Never call `query` after it:
   * the table asks for the rows itself, once for all changes made together.
   */
  readonly set: (models: AsTableModels) => void;
  /** What the table shows now. For an event handler; while rendering, `useTableState`. */
  readonly getState: () => AsTableState;
  /** Runs the table's actions. */
  readonly actions: AsTableActionsHandle;
  /** Applies, saves and resets the table's presets. */
  readonly preset: FunctionsOf<PresetSurface>;
  /** @internal */
  readonly [CORE]: AsTableCore;
  /** @internal */
  readonly [ROWS]?: RenderedRows | undefined;
}

/** What failed: a request for rows, or `"dialog"`, the loading of a dialog's code. */
export type AsTableErrorKind = QueryErrorKind | "dialog";

const CORE = Symbol("react-table.core");
const ROWS = Symbol("react-table.rows");

/** What the hooks of a table use, and the app does not get. */
export interface AsTableCore {
  id: number;
  /** The handle without the rows of a render. */
  handle: AsTableHandle;
  state: ReactiveTableState;
  /** Runs the table, while `<AsTableRoot>` is on the page. */
  unit: Unit;
  /** None before the first start. */
  client: () => ClientLike | undefined;
  /** Of a table over rows of the app. */
  own?: OwnRows;
  /** Tells the app; without its `onError`, the console. */
  reportError: (error: Error, kind: AsTableErrorKind) => void;
  /**
   * The table as it was made, for what hydrates after it was started: this one before its first
   * start, else another that is never started.
   */
  atFirst: () => AsTableCore;
  /** {@link AsTableHandle.getState}: each property reads the table when it is read. */
  view: AsTableState;
}

export const coreOf = (table: Pick<AsTableHandle, typeof CORE>): AsTableCore => table[CORE];

/** The rows of the app the render had that `table` is from. */
export const rowsOf = (table: Pick<AsTableHandle, typeof ROWS>): RenderedRows | undefined =>
  table[ROWS];

/** The handle for a render with these rows. */
export const withRows = (table: AsTableHandle, rows: RenderedRows): AsTableHandle => ({
  ...table,
  [ROWS]: rows,
});

let lastId = 0;

type TableParts = Pick<AsTableCore, "state" | "unit" | "client" | "own">;

/** `makeAgain` makes another table like `core`, for {@link AsTableCore.atFirst}. */
export function createTableHandle(
  core: TableParts,
  reportError: AsTableCore["reportError"] = (error) => console.error(error),
  makeAgain?: () => TableParts,
): AsTableHandle {
  const { state, unit } = core;
  const view = Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(plainView(state)),
      actions: { enumerable: true, value: plainView(state.actions) },
      preset: { enumerable: true, value: plainView(state.preset) },
    },
  ) as AsTableState;
  let running = 0;
  let wasStarted = false;
  let first: AsTableHandle | undefined;
  const handle: AsTableHandle = {
    ...functionsOf(state),
    set(models) {
      const given = Object.entries(models).filter(([, value]) => value !== undefined);
      setModels(state, Object.fromEntries(given));
    },
    getState: () => view,
    actions: forReact(functionsOf(state.actions)),
    preset: functionsOf(state.preset),
    [CORE]: {
      ...core,
      // Read by nobody before it is there.
      get handle() {
        return handle;
      },
      reportError,
      id: ++lastId,
      view,
      atFirst() {
        if (!wasStarted || !makeAgain) return coreOf(handle);
        first ??= createTableHandle(makeAgain(), reportError);
        return coreOf(first);
      },
      unit: {
        start() {
          wasStarted = true;
          warnTwice(++running);
          const stop = unit.start();
          return () => {
            running--;
            stop();
          };
        },
      },
    },
  };
  return handle;
}

function warnTwice(running: number): void {
  if (!DEV || running < 2) return;
  console.error(
    "[react-table] One table is on the page twice: a handle of `useTable` belongs to one " +
      "<AsTableRoot>. Call `useTable` once for each.",
  );
}
