import type { ClientLike } from "@atscript/db-client";
import { DEV } from "@atscript/ui";
import { keep, sameParts } from "@atscript/react-form/internal";
import type { ReactiveTableState } from "@atscript/ui-core/table";
import { computed, type ComputedRef, type Unit } from "@atscript/ui-core/reactivity";
import { forReact } from "../events";
import type { OwnRows, RenderedRows } from "./own-rows";
import type { UseTableOptions } from "./use-table";
import { createRowFunctions, type RowFunctions, type TableRowFunctions } from "./row-functions";
import { pick, plainView, setModels } from "./plain";
import {
  CORE,
  ROWS,
  type AsTableActionsHandle,
  type AsTableActionsState,
  type AsTableErrorKind,
  type AsTableHandle,
  type AsTablePresetHandle,
  type AsTablePresetState,
  type AsTableState,
} from "./table-types";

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
  /**
   * The options of another table over the same endpoint, with the columns and sorters this one has
   * now; none without an endpoint.
   */
  rowsTable?: () => UseTableOptions;
  /** Of a table over rows of the app. */
  own?: OwnRows;
  /** Those of its options. */
  functions: RowFunctions<TableRowFunctions | undefined>;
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

// What an app gets of the core, by name: whatever else is there stays inside.
type Names<T> = Record<keyof T, true>;

const STATE: Names<Omit<AsTableState, "actions" | "preset">> = {
  tableDef: true,
  loadingMetadata: true,
  metadataError: true,
  allColumns: true,
  columns: true,
  sortableColumns: true,
  columnNames: true,
  columnWidths: true,
  forceFilters: true,
  forceSorters: true,
  timeZone: true,
  filterFields: true,
  filters: true,
  residualFilters: true,
  sorters: true,
  grouping: true,
  charts: true,
  dimensions: true,
  measures: true,
  searchTerm: true,
  ignoreSortersWhenSearched: true,
  results: true,
  renderedResults: true,
  totalCount: true,
  totalCountKnown: true,
  loadedCount: true,
  pagination: true,
  loading: true,
  querying: true,
  queryingNext: true,
  queryError: true,
  lastError: true,
  mustRefresh: true,
  configDialogOpen: true,
  configTab: true,
  configTabs: true,
  filterDialogColumn: true,
  selectedRows: true,
  selectedCount: true,
  selectedRowObjects: true,
  querySelection: true,
  selection: true,
  canSelectAllMatching: true,
  activeIndex: true,
  topIndex: true,
  isPkSelected: true,
  isRowSelectable: true,
  selectAllState: true,
  cellText: true,
  cellItems: true,
  valueText: true,
};

const ACTIONS_STATE: Names<AsTableActionsState> = {
  table: true,
  row: true,
  rows: true,
  default: true,
  invoking: true,
  href: true,
};

const PRESET_STATE: Names<AsTablePresetState> = {
  available: true,
  presets: true,
  systemPresets: true,
  activeId: true,
  isDirty: true,
  canSaveActive: true,
  defaultId: true,
  favoriteIds: true,
  capabilities: true,
  availableAspects: true,
  lastError: true,
  droppedFields: true,
  dialogOpen: true,
};

const FUNCTIONS: Names<
  Omit<AsTableHandle, "set" | "getState" | "actions" | "preset" | typeof CORE | typeof ROWS>
> = {
  query: true,
  queryImmediate: true,
  queryNext: true,
  invalidate: true,
  setFieldFilter: true,
  removeFieldFilter: true,
  setResidualFilters: true,
  removeResidualFilter: true,
  resetFilters: true,
  addFilterField: true,
  removeFilterField: true,
  setColumnWidth: true,
  resetColumnWidth: true,
  showConfigDialog: true,
  openFilterDialog: true,
  closeFilterDialog: true,
  prompt: true,
  selectAll: true,
  deselectAll: true,
  toggleAll: true,
  toggleRow: true,
  clearSelection: true,
  selectAllMatching: true,
  setActive: true,
  clearActive: true,
  getActiveRow: true,
  applyUrlQuery: true,
  buildQuery: true,
  fetchPage: true,
  cellText: true,
  cellItems: true,
  valueText: true,
  loadValueTexts: true,
};

const ACTIONS: Names<AsTableActionsHandle> = {
  trigger: true,
  invoke: true,
  href: true,
  countTarget: true,
};

const PRESET: Names<AsTablePresetHandle> = {
  apply: true,
  resetActive: true,
  saveActive: true,
  saveAs: true,
  rename: true,
  remove: true,
  togglePublic: true,
  setDefault: true,
  toggleFav: true,
  setFavorites: true,
  batch: true,
};

let lastId = 0;

type TableParts = Pick<AsTableCore, "state" | "unit" | "client" | "own" | "rowsTable"> &
  Partial<Pick<AsTableCore, "functions">>;

/** Tells the console that the code of a dialog did not come. */
export function logNotLoaded(error: Error): void {
  console.error("[atscript-ui] A dialog of the table could not be loaded.", error);
}

/** `view` as plain values, another object at each change: who selects it whole renders again. */
const snapshots = <T extends object>(view: T): ComputedRef<T> =>
  computed((before) => keep(before, { ...view }, sameParts));

/** `makeAgain` makes another table like `core`, for {@link AsTableCore.atFirst}. */
export function createTableHandle(
  core: TableParts,
  reportError: AsTableCore["reportError"] = logNotLoaded,
  makeAgain?: () => TableParts,
): AsTableHandle {
  const { state, unit } = core;
  const actions = snapshots(pick(forReact(plainView(state.actions)), ACTIONS_STATE, {}));
  const preset = snapshots(pick(plainView(state.preset), PRESET_STATE, {}));
  const view: AsTableState = pick(plainView(state), STATE, {
    get actions() {
      return actions.value;
    },
    get preset() {
      return preset.value;
    },
  });
  let running = 0;
  let wasStarted = false;
  let first: AsTableHandle | undefined;
  const handle: AsTableHandle = {
    ...pick(state, FUNCTIONS, {}),
    set: (models) => setModels(state, models),
    getState: () => view,
    actions: pick(forReact(state.actions), ACTIONS, {}),
    preset: pick(state.preset, PRESET, {}),
    [CORE]: {
      functions: createRowFunctions<TableRowFunctions | undefined>(undefined),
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
    "[atscript-ui] One table is on the page twice: a handle of `useTable` belongs to one " +
      "<AsTableRoot>. Call `useTable` once for each.",
  );
}
