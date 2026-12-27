import {
  use,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { ColumnDef } from "@atscript/ui";
import { saysSame, useSame } from "@atscript/react-form/internal";
import { useAsLocale } from "@atscript/react-form/locale";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  clickRow,
  columnWidthStyle,
  createCellStatus,
  createColumnDrag,
  createColumnHandlers,
  createFillColumn,
  createRowVirtualizer,
  createSelectionBanner,
  createTableRenderer,
  createTableScroll,
  doubleClickRow,
  fitColumnWidth,
  hasRowHooks,
  isStrayClick,
  onSelectControlKeydown,
  PLAIN_ROW_META,
  resolveRowMeta,
  ROW_ACTIONS_PATH,
  toggleRowAt,
  type CellStatusMap,
  type ColumnMenuConfig,
  type EnterAction,
  type LocalRows,
  type QuerySelection,
  type QuickViewMap,
  type ReactiveTableState,
  type RowActionsColumnPlacement,
  type RowDeleteOpt,
  type RowHookContext,
  type RowSelectableHook,
  type RowStatusHook,
  type SelectAllState,
  type SelectOn,
  type UiStatusAnswer,
  type UiStatusInfo,
} from "@atscript/ui-core/table";
import {
  computed,
  shallowRef,
  type ComputedRef,
  type Ref,
  type Unit,
} from "@atscript/ui-core/reactivity";
import {
  arraysEqual,
  textAround,
  filledFilterCount,
  type ColumnReorderPosition,
  type ColumnWidthEntry,
  type FilterCondition,
  type SelectionMode,
} from "@atscript/ui-table";
import type { AsSelectHeaderState } from "../components/types";
import { useCore, useCoreState } from "./context";
import { createKeepRows, createKeepSame } from "./keep-same";
import { asCoreEvent, isInside, onlyInside } from "../events";
import {
  createShownRows,
  RowsContext,
  useAhead,
  useRenderedRows,
  useRowsAround,
  type OwnRows,
  type RowsOfRender,
} from "./own-rows";
import {
  followCellStatus,
  followRow,
  followSelectable,
  gridFunctionsOf,
  useHeldRows,
  useKnowsAll,
  useRowFunctions,
  useRowsWith,
  type GridRowFunctions,
  type RowFunctions,
} from "./row-functions";
import { createRowKeys } from "./row-key";
import { coreOf, rowsOf, type AsTableCore } from "./table-handle";
import type { AsRow, AsTableHandle } from "./table-types";
import { together } from "./use-table";

interface AsDataAttributes {
  [name: `data-${string}`]: unknown;
}

/** Attributes for a row's `<tr>`. */
export type AsRowAttributes = ComponentPropsWithoutRef<"tr"> & AsDataAttributes;

/**
 * What `<AsTable>` and `<AsWindowTable>` have in common. `TRow` is the type of the table's rows, for
 * the functions that get one: `<AsTable<Order> …>`, or by the type a function says:
 * `onRowClick={(row: Order) => …}`. It is taken as it is said, as that of `useTable`.
 */
export interface AsGridOptions<TRow extends Record<string, any> = AsRow> {
  /** The columns to render in place of the table's own, such as with other labels. */
  columns?: ColumnDef[] | undefined;
  /**
   * How rows are selected. `"multi"` adds a column with checkboxes, and a click on a row toggles
   * it. `"none"` (default) has neither; a switch to it clears the selection.
   */
  select?: SelectionMode | undefined;
  /** `"control"`: only the checkbox selects, not a click on the row. Default `"row"`. */
  selectOn?: SelectOn | undefined;
  /** Whether a row can be selected: `false`, or a text that says why not. */
  rowSelectable?:
    | ((row: TRow, context: RowHookContext) => ReturnType<RowSelectableHook>)
    | undefined;
  /** Offers to delete a row, when the server lets the user: `true`, or how it is called. */
  rowDelete?: boolean | RowDeleteOpt | undefined;
  /**
   * Where the column with each row's actions goes. Left out: there is none. `"merge-select"`: in
   * front, and only while `select` is `"none"`, for a table that is switched between the two.
   */
  rowActionsColumn?: RowActionsColumnPlacement | false | undefined;
  /** A class for the row's element. */
  rowClass?: ((row: TRow, context: RowHookContext) => string | undefined) | undefined;
  /** Attributes for the row's element. `id`, `role`, `aria-…` and `data-…` of the table win. */
  rowAttrs?: ((row: TRow, context: RowHookContext) => AsRowAttributes | undefined) | undefined;
  /**
   * The status of cells, a function per column path: `good`, `warning`, `error`, `info` or
   * `neutral`, with a text that says why when it needs one, or nothing. Our own cells show it with
   * colour and icon; one of yours asks `useCellStatus(row, column)`.
   */
  cellStatus?: CellStatusMap<TRow> | undefined;
  /**
   * The columns whose cells open a quick view of the record they name, by column path: `true` for the
   * facts that its model marks (`@ui.dict.*`), a list of fields, or `{ fields, href, name, hover }`:
   * `quickView={{ customerId: { href: "/customers/$1" }, productId: ["price", "stock"] }}`.
   */
  quickView?: QuickViewMap | undefined;
  /**
   * The status of a row: a mark at its side. A screen reader does not say it: show the column it
   * comes from, too.
   */
  rowStatus?: RowStatusHook<TRow> | undefined;
  /** A row was clicked. */
  onRowClick?: ((row: TRow, event: MouseEvent) => void) | undefined;
  /** A row was double-clicked. What opens a row is `onMainAction` of the table: Enter does it too. */
  onRowDoubleClick?: ((row: TRow, event: MouseEvent) => void) | undefined;
  /** What the menu of a column offers. Left out: all of it. */
  columnMenu?: ColumnMenuConfig | undefined;
  /** Columns can be moved by dragging their headers. Default `true`. */
  reorderable?: boolean | undefined;
  /** Columns can be made wider and narrower. Default `true`. */
  resizable?: boolean | undefined;
  /** Smallest width of a column, in px. Default 48. */
  columnMinWidth?: number | undefined;
  /** What Enter does. Default: opens the row, or selects it in a table without anything to open. */
  enterAction?: EnterAction | undefined;
}

export interface UseAsTableGridOptions<
  TRow extends Record<string, any> = AsRow,
> extends AsGridOptions<TRow> {
  /** Rows to show in place of the page the table loaded. */
  rows?: AsRow[] | NoInfer<TRow>[] | undefined;
  /** Height of a row, in px: only the rows in view are rendered then. */
  virtualRowHeight?: number | undefined;
  /** With `virtualRowHeight`: rows rendered past each end of the box. Default 5. */
  virtualOverscan?: number | undefined;
}

/** A row as it is shown. The same object for as long as it says the same. */
export interface AsRowView {
  /**
   * The `key` to render it with when its cells may have state of their own, such as an input: that
   * of the row, wherever it stands. A row the table has no key for has that of its place.
   */
  key: string | number;
  /** `undefined` in a window table, while the row is loading. */
  row: AsRow | undefined;
  /** Its place on the page; in a window table, in all rows. */
  index: number;
  /** Of its element. */
  id: string;
  active: boolean;
  selected: boolean;
  selectable: boolean;
  /** Why it cannot be selected. */
  reason: string | undefined;
  /** What `rowClass` gave. */
  className: string | undefined;
  /** What `rowAttrs` gave, and `data-as-status` of a row with a status. */
  attributes: AsRowAttributes | undefined;
  /**
   * In a window table: its place in the window. The `key` for rows with nothing but text: a scroll
   * then changes what the elements show, and makes none.
   */
  slot?: number;
  /** In a window table: the box cuts it off, so nothing in it is a tab stop. */
  clipped?: boolean;
  /** In a window table: loading it failed. */
  failed?: boolean;
  /** Why, at the first of the failed rows, when there is no connection: "Not available offline". */
  note?: string;
}

/** A column's header cell as it is shown. The same object for as long as it says the same. */
export interface AsHeaderCellView {
  column: ColumnDef;
  sort: "asc" | "desc" | null;
  filters: FilterCondition[] | undefined;
  width: ColumnWidthEntry | undefined;
  style: CSSProperties | undefined;
  /** It is being dragged to another place. */
  dragging: boolean;
  /** Where the dragged column goes when it is dropped here. */
  drop: ColumnReorderPosition | undefined;
  resizing: boolean;
  /** It can be dragged to another place. */
  draggable: boolean;
}

/** What a header cell can do. */
export interface AsColumnHandlers {
  onSort: (direction: "asc" | "desc" | null) => void;
  onHide: () => void;
  onFilter: () => void;
  onFiltersOff: () => void;
  /** Makes it as wide as its content; none where columns cannot be resized. */
  onFitWidth?: (() => void) | undefined;
  onResetWidth: () => void;
}

/**
 * A table being rendered, from `useAsTableGrid` or `useAsWindowTableGrid`: the same object for the
 * life of its component while `select` is the same; with `rows` of its own, or made with the handle
 * of a table with `rows`, for as long as these are the same ones too. It has the props for the
 * elements; what they show is read with `useAsTableLayout`,
 * `useAsTableHeader` and `useAsTableRows`, each in the component that shows it, so that a selected
 * row, for example, does not render the header.
 */
export interface AsGrid {
  /** For the element around the table that scrolls. */
  containerProps: AsMeasuredProps;
  /** For a `<tr>`. With a memoized component for a row, only the rows that changed render. */
  getRowProps: (view: AsRowView) => AsRowAttributes;
  /** For the control that selects a row, with `role="checkbox"`. */
  getSelectProps: (view: AsRowView) => ComponentPropsWithoutRef<"span">;
  /** Selects the row, or takes it out. */
  toggleRow: (view: AsRowView) => void;
  /** For a `<th>`: reordering by drag, and its width. */
  getHeaderProps: (view: AsHeaderCellView) => ComponentPropsWithoutRef<"th">;
  /** For the handle in the `<th>` that changes the width. */
  resizeProps: ComponentPropsWithoutRef<"div">;
  getColumnHandlers: (column: ColumnDef) => AsColumnHandlers;
  /** @internal */
  readonly [GRID]: GridCore;
  /** @internal */
  readonly [ROWS]?: RowsOfRender | undefined;
}

const GRID = Symbol("react-table.grid");
const ROWS = Symbol("react-table.grid-rows");

/**
 * The grid with what is of this render: how it selects, and the rows, those of the options, else
 * those of the table's handle, for a component that calls the hooks with one.
 */
export function useGridOf<G extends AsGrid>(
  grid: G,
  table: AsTableHandle | undefined,
  options: UseAsTableGridOptions,
  functions: GridFunctions,
): G {
  const given = options.rows;
  const select = selectOf(options);
  const core = gridOf(grid);
  const rendered = useRenderedRows(given && core.givenRows, given);
  const own = rendered ? core.givenRows : core.own;
  const rows = rendered ?? (table && rowsOf(table));
  useHeldRows(core.functions, rendered?.rows, !!core.own);
  useRowsOfGrid(functions, options, core.own, table, rendered?.rows);
  return useMemo(
    () => ({
      ...grid,
      getRowProps(view) {
        const props = grid.getRowProps(view);
        // A view does not say how the table selects, so the grid is another one with another way.
        props["aria-selected"] = select === "none" ? undefined : view.selected;
        return props;
      },
      ...(own && rows && { [ROWS]: { own, rendered: rows } }),
    }),
    [grid, select, own, rows],
  );
}

type GridFunctions = RowFunctions<GridRowFunctions | undefined>;

/**
 * The rows the functions of `options` come with: those of the table (`own`: rows of the app), and
 * `rows` the grid shows in their place.
 */
export function useRowsOfGrid(
  functions: GridFunctions,
  options: GridRowFunctions,
  own: OwnRows | undefined,
  table: AsTableHandle | undefined,
  rows?: readonly AsRow[],
): void {
  const given = gridFunctionsOf(options);
  // Without functions the component need not render for new rows. In the render that takes them away
  // the last ones are there still.
  const isAsked = !!given || !!functions.shown();
  const around = isAsked && own ? use(RowsContext) : null;
  const ofRoot = around?.own === own ? around?.rendered : undefined;
  const ofHandle = table && coreOf(table).own === own ? rowsOf(table) : undefined;
  const rendered = ofRoot ?? ofHandle;
  const take = () => given;
  useRowsWith(functions, isAsked ? rows : undefined, take);
  useRowsWith(functions, isAsked ? rendered?.rows : undefined, take);
  useKnowsAll(functions, () => {
    if (!own || !rendered) return false;
    // A handle may be one of an earlier render, and the table has gone on without it.
    return !!ofRoot || own.shown().version <= rendered.version;
  });
}

export const gridOf = (grid: Pick<AsGrid, typeof GRID>): GridCore => grid[GRID];

export interface GridCore extends Unit {
  state: ReactiveTableState;
  options: AsGridOptions;
  columns: ComputedRef<ColumnDef[]>;
  layout: ComputedRef<UseAsTableLayoutReturn>;
  header: ComputedRef<AsHeaderCellView[]>;
  rows: ComputedRef<AsRowView[]>;
  /** What it shows of the rows of a render. */
  viewsOf: (rows: LocalRows) => AsRowView[];
  own: OwnRows | undefined;
  /** Those of the table. */
  functions: AsTableCore["functions"];
  /** `state.cellStatus`, which has the functions only once the grid is on the page. */
  cellStatus: (row: AsRow, column: ColumnDef) => UiStatusInfo | undefined;
  /** The columns with a function in `cellStatus`. */
  statusPaths: ComputedRef<readonly string[]>;
  /** The columns with an entry in `quickView`. */
  quickViewPaths: ComputedRef<readonly string[]>;
  /** The `rows` of its options. */
  givenRows?: OwnRows | undefined;
  /** Heights of the rows left out above and below, in px. */
  spacers: ComputedRef<{ top: number; bottom: number }>;
  activeRowId: ComputedRef<string | undefined>;
  selectAll: ComputedRef<SelectAllState | undefined>;
  toggleAll: () => void;
  onBodyKeyDown: (event: KeyboardEvent) => void;
  bodyRef: ((element: HTMLElement | null) => void) | undefined;
}

/** For an element the table measures or scrolls. */
export interface AsMeasuredProps {
  ref: (element: HTMLElement | null) => void;
}

export const measured = (el: Ref<HTMLElement | null>): AsMeasuredProps => ({
  ref(element) {
    el.value = element;
  },
});

const DEFAULT_MENU: ColumnMenuConfig = { sort: true, filters: true, hide: true, resetWidth: true };
export const selectOf = (options: AsGridOptions): SelectionMode => options.select ?? "none";
const NO_SPACERS = { top: 0, bottom: 0 };

const isForRow = (event: MouseEvent) => isInside(event) && !isStrayClick(asCoreEvent(event));

/** The rows of a renderer, for {@link createGrid}. */
export interface GridRows extends Unit {
  rows: ComputedRef<AsRowView[]>;
  viewsOf: GridCore["viewsOf"];
  givenRows?: GridCore["givenRows"];
  spacers?: GridCore["spacers"];
  bodyRef?: GridCore["bodyRef"];
  activeRowId: GridCore["activeRowId"];
  selectAll: GridCore["selectAll"];
  toggleAll: () => void;
  /** The columns of the header, when they are not those of the rows. */
  headerColumns?: ComputedRef<ColumnDef[]>;
  /** A row was clicked, before anything else; `-1`: a key was pressed. */
  press?: (index: number) => void;
}

/** The columns with an entry in `map`: the same list while they are the same. */
const pathsOf = (map: () => Readonly<Record<string, unknown>> | undefined) =>
  computed((before: readonly string[] | undefined) => {
    const now = map() ?? {};
    const paths = Object.keys(now).filter((path) => now[path]);
    return before && arraysEqual(before, paths) ? before : paths;
  });

const rowAt = (view: AsRowView) => ({ row: view.row!, index: view.index });

/** The grid around the rows `makeRows` gives. */
export function createGrid(
  { state, own, functions: ofTable }: AsTableCore,
  options: AsGridOptions,
  functions: GridFunctions,
  window: boolean,
  makeRows: (columns: ComputedRef<ColumnDef[]>, container: Ref<HTMLElement | null>) => GridRows,
): AsGrid & Unit {
  const container = shallowRef<HTMLElement | null>(null);
  const cellStatusMap = computed(() => followCellStatus(functions, options));
  const renderer = createTableRenderer(state, {
    select: () => selectOf(options),
    rowActionsColumn: () => options.rowActionsColumn,
    rowDelete: () => options.rowDelete,
    rowSelectable: () => followSelectable(functions, options, state),
    cellStatus: () => cellStatusMap.value,
    quickView: () => options.quickView,
    columns: () => options.columns,
    window,
  });
  const { columns } = renderer;
  const rows = makeRows(columns, container);
  const fill = createFillColumn({
    columns: () => columns.value,
    columnWidths: () => state.columnWidths.value,
    hasSelect: () => selectOf(options) !== "none",
  });
  const keepLayout = createKeepSame<UseAsTableLayoutReturn>(() => 0, {
    same: { tableStyle: saysSame },
  });
  const layout = computed(
    () =>
      keepLayout([
        {
          columns: columns.value,
          select: selectOf(options),
          withFiller: fill.withFiller.value,
          fillPath: fill.fillPath.value,
          tableStyle: fill.tableStyle.value,
        },
      ])[0]!,
  );

  const reorderable = () => options.reorderable !== false;
  const resizable = () => options.resizable !== false;
  const minWidth = () => options.columnMinWidth ?? 48;
  const handlers = createColumnHandlers(state);
  const setWidth = (path: string, width: string) => state.setColumnWidth(path, width);
  const drag = createColumnDrag({
    reorderable,
    resizable,
    columnMinWidth: minWidth,
    columnWidths: () => state.columnWidths.value,
    onReorder: handlers.onReorder,
    onResize: setWidth,
    fillPath: () => fill.fillPath.value,
    onAutoFit(th, path) {
      const width = fitColumnWidth(th, minWidth());
      if (width) setWidth(path, width);
    },
  });

  const keepHeader = createKeepSame<AsHeaderCellView>((view) => view.column.path, {
    same: { style: saysSame },
  });
  const header = computed(() => {
    const sorters = new Map(state.sorters.value.map((s) => [s.field, s.direction]));
    const filters = state.filters.value;
    const widths = state.columnWidths.value;
    const target = drag.dropTarget.value;
    return keepHeader(
      (rows.headerColumns ?? columns).value.map((column) => {
        const { path } = column;
        return {
          column,
          sort: sorters.get(path) ?? null,
          filters: filters[path],
          width: widths[path],
          style: columnWidthStyle(widths, column, fill.fillPath.value),
          dragging: drag.dragSourcePath.value === path,
          drop: target?.path === path ? target.position : undefined,
          resizing: drag.resizingPath.value === path,
          draggable: !column.fixed && reorderable(),
        };
      }),
    );
  });

  const toggleRow = (view: AsRowView) => {
    if (view.row) toggleRowAt(rowAt(view), selectOf(options), state);
  };
  const core: GridCore = {
    state,
    options,
    columns,
    layout,
    header,
    rows: rows.rows,
    viewsOf: rows.viewsOf,
    own,
    functions: ofTable,
    cellStatus: createCellStatus(() => cellStatusMap.value, state.askApp),
    statusPaths: pathsOf(() => cellStatusMap.value),
    quickViewPaths: pathsOf(() => options.quickView),
    givenRows: rows.givenRows,
    spacers: rows.spacers ?? computed(() => NO_SPACERS),
    activeRowId: rows.activeRowId,
    selectAll: rows.selectAll,
    toggleAll: rows.toggleAll,
    bodyRef: rows.bodyRef,
    onBodyKeyDown(event) {
      if (!isInside(event)) return;
      rows.press?.(-1);
      state.handleNavKey(asCoreEvent(event), {
        enterAction: options.enterAction,
        mode: selectOf(options),
        selectOn: options.selectOn ?? "row",
      });
    },
    start: () =>
      together(renderer, rows, {
        // A step of a resize that waits for its frame.
        start: () => drag.dispose,
      }).start(),
  };

  return {
    [GRID]: core,
    start: () => core.start(),
    containerProps: measured(container),
    toggleRow,
    getRowProps(view) {
      const { row, index, selectable } = view;
      const attributes = view.attributes && onlyInside(view.attributes);
      return {
        ...attributes,
        id: view.id,
        role: "row",
        "aria-rowindex": index + 2,
        "data-selectable": selectable ? undefined : "false",
        onClickCapture(event: MouseEvent<HTMLTableRowElement>) {
          attributes?.onClickCapture?.(event);
          if (isInside(event)) rows.press?.(index);
        },
        onClick(event: MouseEvent<HTMLTableRowElement>) {
          attributes?.onClick?.(event);
          if (row && isForRow(event)) {
            options.onRowClick?.(row, event);
            clickRow(
              state,
              row,
              index,
              { select: selectOf(options), selectOn: options.selectOn ?? "row" },
              asCoreEvent(event),
              (event.nativeEvent as Partial<globalThis.PointerEvent>).pointerType,
            );
          }
        },
        onDoubleClick(event: MouseEvent<HTMLTableRowElement>) {
          attributes?.onDoubleClick?.(event);
          if (!row || !isForRow(event)) return;
          options.onRowDoubleClick?.(row, event);
          doubleClickRow(state, index, asCoreEvent(event));
        },
      };
    },
    getSelectProps(view) {
      const { selected, selectable, reason, clipped } = view;
      return {
        role: "checkbox",
        // One that cannot be used takes the focus from a tap alone: its cell shows the reason then.
        tabIndex: selectable ? (clipped ? -1 : 0) : reason ? -1 : undefined,
        "aria-checked": selected,
        "aria-disabled": selectable ? undefined : true,
        title: reason,
        // With `selectOn: "row"` the click goes on to the row, which toggles.
        onClick(event) {
          if (options.selectOn !== "control") return;
          event.stopPropagation();
          toggleRow(view);
        },
        onDoubleClick(event) {
          if (options.selectOn === "control") event.stopPropagation();
        },
        onKeyDown(event) {
          if (!view.row) return;
          onSelectControlKeydown(asCoreEvent(event), rowAt(view), selectOf(options), state);
        },
      };
    },
    getHeaderProps({ column, sort, style, draggable }) {
      const { fixed } = column;
      const path: AsDataAttributes = { "data-column-path": column.path };
      return {
        ...path,
        style,
        "aria-sort": sort ? (sort === "asc" ? "ascending" : "descending") : undefined,
        ...(!fixed && {
          draggable: draggable || undefined,
          onDragStart: (event: DragEvent) => drag.onHeaderDragStart(asCoreEvent(event)),
          onDragOver: (event: DragEvent) => drag.onHeaderDragOver(asCoreEvent(event)),
          onDrop: (event: DragEvent) => drag.onHeaderDrop(asCoreEvent(event)),
          onDragEnd: drag.onHeaderDragEnd,
        }),
      };
    },
    resizeProps: {
      draggable: false,
      onDragStart(event) {
        event.preventDefault();
        event.stopPropagation();
      },
      onPointerDown(event: PointerEvent) {
        event.stopPropagation();
        drag.onResizeHandlePointerDown(asCoreEvent(event));
      },
      onPointerMove: (event) => drag.onResizeHandlePointerMove(asCoreEvent(event)),
      onPointerUp: drag.onResizeHandleEnd,
      onPointerCancel: drag.onResizeHandleEnd,
      onDoubleClick(event) {
        event.stopPropagation();
        drag.onResizeHandleDoubleClick(asCoreEvent(event));
      },
    },
    getColumnHandlers: (column) => ({
      onSort: (direction) => handlers.onSort(column, direction),
      onHide: () => handlers.onHide(column),
      onFilter: () => handlers.onFilter(column),
      onFiltersOff: () => handlers.onFiltersOff(column),
      onFitWidth: resizable() ? () => drag.fitWidth(container.value, column.path) : undefined,
      onResetWidth: () => handlers.onResetWidth(column),
    }),
  };
}

/** `rowClass`, `rowAttrs` and `rowStatus` for the core. */
export const rowHooksOf = (
  functions: GridFunctions,
  options: GridRowFunctions,
  statusOf: RowStatusHook,
) => ({
  rowClass: followRow(functions, options, "rowClass"),
  rowAttrs: followRow(functions, options, "rowAttrs") as never,
  rowStatus: options.rowStatus && statusOf,
});

/** `rowStatus`, asked again for a row only when the row or the function is another one. */
export function createRowStatus(functions: GridFunctions): RowStatusHook<AsRow> {
  const last = new WeakMap<AsRow, { by: RowStatusHook | undefined; said: UiStatusAnswer }>();
  return (row) => {
    const by = functions.of(row)?.rowStatus;
    const before = last.get(row);
    if (before?.by === by) return before?.said;
    const said = by?.(row);
    last.set(row, { by, said });
    return said;
  };
}

const placesOf = (page: AsRow[]) => page.map((_, index) => index);

/** The rows of the page, those in view of a long one. */
function createPageRows(
  state: ReactiveTableState,
  options: UseAsTableGridOptions,
  functions: GridFunctions,
  columns: ComputedRef<ColumnDef[]>,
  container: Ref<HTMLElement | null>,
): GridRows {
  const givenRows = createShownRows(options.rows, state.applyLocalSort);
  const all = computed<AsRow[]>(() =>
    options.rows ? givenRows.now().page : state.renderedResults.value,
  );
  const scroll = createTableScroll(state, {
    container,
    virtualRowHeight: () => options.virtualRowHeight,
    rowCount: () => all.value.length,
    columns: () => columns.value,
  });
  const virtual = createRowVirtualizer({
    container,
    count: () => (options.virtualRowHeight ? all.value.length : 0),
    rowHeight: () => options.virtualRowHeight ?? 1,
    overscan: () => options.virtualOverscan ?? 5,
  });
  const failed = computed(() => !!(state.queryError.value ?? state.metadataError.value));
  const indexes = computed(() => {
    if (failed.value) return [];
    return options.virtualRowHeight ? virtual.plan.value.indexes : placesOf(all.value);
  });

  const keep = createKeepRows();
  const statusOf = createRowStatus(functions);
  const keysOf = createRowKeys(state);
  function viewsOf(page: AsRow[], shown: number[]): AsRowView[] {
    const hooks = rowHooksOf(functions, options, statusOf);
    const asks = hasRowHooks(state, hooks);
    const active = state.activeIndex.value;
    const keys = keysOf(shown.map((index) => ({ row: page[index], place: index })));
    return keep(
      shown.map((index, i) => {
        const row = page[index]!;
        const isSelected = () => state.isPkSelected(state.rowValueFn(row));
        const meta = asks ? resolveRowMeta(state, hooks, row, index, isSelected) : PLAIN_ROW_META;
        return {
          key: keys[i]!,
          row,
          index,
          id: state.rowId(index),
          active: index === active,
          selected: isSelected(),
          selectable: meta.selectable.ok,
          reason: meta.selectable.reason,
          className: meta.cls as string | undefined,
          attributes: meta.attrs as AsRowAttributes | undefined,
        };
      }),
    );
  }
  // By page: what a render shows of its rows ahead is what the table shows of them after it.
  const whole = new WeakMap<AsRow[], ComputedRef<AsRowView[]>>();
  function viewsOfPage(page: AsRow[]): AsRowView[] {
    let views = whole.get(page);
    if (!views) {
      views = computed(() => viewsOf(page, placesOf(page)));
      whole.set(page, views);
    }
    return views.value;
  }
  const rows = computed(() =>
    options.virtualRowHeight || failed.value
      ? viewsOf(all.value, indexes.value)
      : viewsOfPage(all.value),
  );

  return {
    rows,
    givenRows,
    viewsOf({ page }) {
      if (failed.value) return rows.value;
      if (!options.virtualRowHeight) return viewsOfPage(page);
      return viewsOf(page, virtual.planOf(page.length).indexes);
    },
    spacers: computed(() => {
      if (!options.virtualRowHeight || failed.value) return NO_SPACERS;
      const { paddingTop, paddingBottom } = virtual.plan.value;
      return { top: paddingTop, bottom: paddingBottom };
    }),
    activeRowId: computed(() => {
      const active = state.activeIndex.value;
      return indexes.value.includes(active) ? state.rowId(active) : undefined;
    }),
    selectAll: computed(() =>
      options.select === "multi" ? state.selectAllState(all.value) : undefined,
    ),
    toggleAll: () => state.toggleAll(all.value),
    start: () => together(scroll, virtual).start(),
  };
}

/**
 * Renders the rows of the table, page by page, with elements of your own: `<AsTable>` without its
 * markup. One per table.
 *
 * ```tsx
 * const grid = useAsTableGrid({ select: "multi" });
 * const { columns } = useAsTableLayout(grid);
 * const { rows, bodyProps } = useAsTableRows(grid);
 * return <table {...useAsTableProps(grid)}>…</table>;
 * ```
 */
export function useAsTableGrid<TRow extends Record<string, any> = AsRow>(
  given: UseAsTableGridOptions<TRow> = {},
  table?: AsTableHandle,
): AsGrid {
  const options = useGridOptions(given as UseAsTableGridOptions);
  const core = useCore("useAsTableGrid", table);
  const functions = useRowFunctions(gridFunctionsOf(options));
  const grid = useUnit(
    (live) =>
      createGrid(core, live, functions, false, (columns, container) =>
        createPageRows(core.state, live, functions, columns, container),
      ),
    options,
    [core],
  );
  return useGridOf(grid, table, options, functions);
}

/** The options, with those that say the same as in the last render as they were. */
export function useGridOptions<
  O extends Pick<AsGridOptions, "columns" | "rowDelete" | "columnMenu">,
>(options: O): O {
  const columns = useSame(options.columns);
  const rowDelete = useSame(options.rowDelete);
  const columnMenu = useSame(options.columnMenu);
  return { ...options, columns, rowDelete, columnMenu };
}

export interface UseAsTableLayoutReturn {
  /** The columns to render, with the one for the rows' actions when the table has it. */
  columns: ColumnDef[];
  /** Not `"none"`: a column for the controls that select comes first. */
  select: SelectionMode;
  /** An empty column at the end takes the width the others leave. */
  withFiller: boolean;
  /** The column that takes that width instead (`@ui.table.fill`). */
  fillPath: string | undefined;
  /** For the `<table>`, with a column that fills. */
  tableStyle: CSSProperties | undefined;
}

/** The columns of a table and how they share its width. */
export function useAsTableLayout(grid: AsGrid): UseAsTableLayoutReturn {
  return useTracked(gridOf(grid).layout);
}

/** For the `<table>`: its role, and how many rows there are in all. */
export function useAsTableProps(grid: AsGrid): ComponentPropsWithoutRef<"table"> {
  const { state, options, layout } = gridOf(grid);
  const rowCount = useTracked(() =>
    state.totalCountKnown.value ? state.totalCount.value + 1 : -1,
  );
  const multiple = useTracked(() => options.select === "multi");
  const style = useTracked(() => layout.value.tableStyle);
  return {
    role: "grid",
    "aria-rowcount": rowCount,
    "aria-multiselectable": multiple || undefined,
    style,
  };
}

/** The width of each column, for its `<col>`: the table keeps it without a header too. */
export function useAsColumnStyles(grid: AsGrid): (CSSProperties | undefined)[] {
  const { state, layout } = gridOf(grid);
  const styles = useMemo(
    () =>
      computed(() => {
        const { columns, fillPath } = layout.value;
        return columns.map((c) => columnWidthStyle(state.columnWidths.value, c, fillPath));
      }),
    [state, layout],
  );
  return useTracked(styles);
}

export interface UseAsTableHeaderReturn {
  cells: AsHeaderCellView[];
  /** What the menu of a column offers. */
  columnMenu: ColumnMenuConfig;
  reorderable: boolean;
  resizable: boolean;
}

/** The header of a table. */
export function useAsTableHeader(grid: AsGrid): UseAsTableHeaderReturn {
  const { header, options } = gridOf(grid);
  return {
    cells: useTracked(header),
    columnMenu: useTracked(() => options.columnMenu) ?? DEFAULT_MENU,
    reorderable: useTracked(() => options.reorderable) !== false,
    resizable: useTracked(() => options.resizable) !== false,
  };
}

export interface UseAsSelectAllReturn extends AsSelectHeaderState {
  /** For the control, with `role="checkbox"`. */
  controlProps: ComponentPropsWithoutRef<"span">;
}

/** The control in the header that selects every loaded row, or none. */
export function useAsSelectAll(grid: AsGrid): UseAsSelectAllReturn {
  const { t } = useAsLocale();
  const core = gridOf(grid);
  const { state } = core;
  const all = useTracked(core.selectAll);
  const selectedCount = useTracked(state.selectedCount);
  const byQuery = useTracked(() => state.querySelection.value !== null);
  const canSelectAllMatching = useTracked(state.canSelectAllMatching);
  const toggle = () => {
    if (all) core.toggleAll();
  };
  return {
    state: all,
    toggle,
    selectedCount,
    mode: byQuery ? "query" : "ids",
    canSelectAllMatching,
    selectAllMatching: state.selectAllMatching,
    controlProps: {
      role: "checkbox",
      tabIndex: 0,
      "aria-label": t("UI_TABLE_SELECT_ALL_ROWS"),
      "aria-checked": all === "some" ? "mixed" : all === "all",
      onClick: toggle,
      onKeyDown(event) {
        if (!all || (event.key !== " " && event.key !== "Enter")) return;
        event.preventDefault();
        event.stopPropagation();
        toggle();
      },
    },
  };
}

export interface UseAsTableRowsReturn {
  rows: AsRowView[];
  /** Heights of the rows left out above and below, in px: for an empty row of each, when not 0. */
  spaceAbove: number;
  spaceBelow: number;
  /** For the `<tbody>`: it has the focus, the active row moves with the arrows. */
  bodyProps: ComponentPropsWithRef<"tbody">;
}

/** The rows of a table to render. */
export function useAsTableRows(grid: AsGrid): UseAsTableRowsReturn {
  const core = gridOf(grid);
  const around = useRowsAround(core.own);
  const rows = useTracked(useAhead(grid[ROWS] ?? around, core.rows, core.viewsOf));
  const activeRowId = useTracked(core.activeRowId);
  const spaceAbove = useTracked(() => core.spacers.value.top);
  const spaceBelow = useTracked(() => core.spacers.value.bottom);
  return {
    rows,
    spaceAbove,
    spaceBelow,
    bodyProps: {
      tabIndex: 0,
      "aria-activedescendant": activeRowId,
      onKeyDown: core.onBodyKeyDown,
      ...(core.bodyRef && { ref: core.bodyRef }),
    },
  };
}

export interface UseAsTableStatusReturn {
  /** Why there are no rows to show; `undefined`: there are, or they are loading. */
  kind: "error" | "empty" | undefined;
  error: Error | null;
  /** Asks again; `undefined` when that cannot help. */
  retry: (() => void) | undefined;
  searchTerm: string;
  /** What to say of a search without a match: the text before the words, them, the text after. */
  noMatchText: [before: string, words: string, after: string];
  hasActiveFilters: boolean;
  /** Takes away the filters and the search text. */
  clearFilters: () => void;
}

/** What a table without rows says: that loading failed, or that nothing matches. */
export function useAsTableStatus(grid: AsGrid): UseAsTableStatusReturn {
  const { state, rows, columns } = gridOf(grid);
  const error = useTracked(() => state.queryError.value ?? state.metadataError.value);
  const canRetry = useTracked(() => !state.metadataError.value);
  const isEmpty = useTracked(
    () => rows.value.length === 0 && !state.loading.value && columns.value.length > 0,
  );
  return useStatusOf(state, {
    error,
    isEmpty,
    retry: canRetry ? () => void state.query() : undefined,
  });
}

/** What to say in place of rows, or of groups. */
export function useStatusOf(
  state: ReactiveTableState,
  shown: Pick<UseAsTableStatusReturn, "error" | "retry"> & { isEmpty: boolean },
): UseAsTableStatusReturn {
  const { t } = useAsLocale();
  const { error, isEmpty, retry } = shown;
  const [handlers] = useState(() => createColumnHandlers(state));
  // Nothing renders for a letter typed into the search while there are rows.
  const searchTerm = useTracked(() => (isEmpty ? state.searchTerm.value : ""));
  const hasActiveFilters = useTracked(() => filledFilterCount(state.filters.value) > 0);
  const noMatchText = textAround(t, "UI_TABLE_NO_MATCH_SEARCH", "term", {
    term: searchTerm,
  });
  return {
    kind: error ? "error" : isEmpty ? "empty" : undefined,
    error,
    retry,
    searchTerm,
    noMatchText,
    hasActiveFilters,
    clearFilters: handlers.onClearFilters,
  };
}

export interface UseAsSelectionBannerReturn {
  /**
   * `"offer"`: every loaded row is selected, and there are more. `"query"`: every row that matches
   * is. `undefined`: nothing to say.
   */
  kind: "offer" | "query" | undefined;
  /** The table selects several rows: what announces the banner has to be there before it. */
  live: boolean;
  text: string;
  /** Rows that match. */
  totalCount: number;
  loadedCount: number;
  selection: QuerySelection | null;
  canSelectAllMatching: boolean;
  selectAllMatching: () => void;
  clearSelection: () => void;
}

/** The offer to select every row that matches, once every loaded one is selected. */
export function useAsSelectionBanner(
  /** What the table shows: a page, or what it has loaded so far. */
  scope: "page" | "loaded",
  table?: AsTableHandle,
): UseAsSelectionBannerReturn {
  const state = useCoreState("useAsSelectionBanner", table);
  const { t } = useAsLocale();
  const banner = useMemo(
    () => createSelectionBanner(state, { scope: () => scope, t }),
    [state, scope, t],
  );
  const kind = useTracked(banner.kind) ?? undefined;
  return {
    kind,
    live: useTracked(() => state.selectMode.value === "multi"),
    text: useTracked(() => (banner.kind.value ? banner.text.value : "")),
    totalCount: useTracked(state.totalCount),
    loadedCount: useTracked(banner.loadedCount),
    selection: useTracked(state.querySelection),
    canSelectAllMatching: useTracked(state.canSelectAllMatching),
    selectAllMatching: state.selectAllMatching,
    clearSelection: state.clearSelection,
  };
}

/** The label of a header cell that shows none: the column with the rows' actions. */
export function useAsHeaderLabel(column: ColumnDef): string | undefined {
  const { t } = useAsLocale();
  return column.fixed && column.path === ROW_ACTIONS_PATH ? t("UI_TABLE_ACTIONS") : undefined;
}
