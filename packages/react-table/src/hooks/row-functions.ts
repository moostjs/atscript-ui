import {
  createContext,
  use,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CellStatusMap,
  ReactiveTableState,
  RowHookContext,
  RowSelectableHook,
} from "@atscript/ui-core/table";
import { deepEqual } from "@atscript/ui";
import type { LocalRowAction } from "@atscript/ui-table";
import type { AsRow } from "./table-types";
import type { AsGridOptions } from "./use-as-grid";

// An app changes its rows and what its functions read in one update: `colors[row.id].name`. So a
// function may get the rows of its own render alone, while the table takes over a render piece by
// piece, and components show its rows before that. So it goes by the row which function is called.
// A row that no render of the component had is one of before or after it, and has no function: a
// grid that is new, or goes away, in the update that brings other rows. It never shows that row.

/** The functions of the app that get a row, as `F`. */
export interface RowFunctions<F> {
  /**
   * Those for a row: of the last render on the page. A row that is not there yet has those of the
   * render it comes with, and one that is gone those of the last render it was in. `undefined` for
   * any other, when the component knows all rows there are, or is gone.
   */
  of: (row: AsRow) => F | undefined;
  /** Those of the last render on the page. */
  shown: () => F;
  /** Those of the render that was last. It may never get on the page. */
  next: () => F;
  render: (functions: F) => void;
  /** The render is on the page. */
  show: (functions: F) => void;
  createList: () => RowList<F>;
  /** Whether the row is on the page. */
  has: (row: AsRow) => boolean;
  /** {@link RowList.render} for one row that a component gets from the app. */
  meet: (row: AsRow, functions: F) => void;
  /**
   * A component shows them, until the returned function is called. Those that nobody else shows are
   * gone then, and have the functions it is called with, if any.
   */
  hold: (rows: readonly AsRow[]) => (before?: { functions: F }) => void;
  /** Whether a render lists all rows there are. Of one on the page, or the first. */
  knowAll: (does: () => boolean, isOnPage: boolean) => void;
}

/** Rows that are on the page together. */
interface RowList<F> {
  isShown: (rows: readonly AsRow[]) => boolean;
  /** Those of a render that is not on the page yet. */
  render: (rows: readonly AsRow[], functions: F) => void;
  /** They are on the page; `before`: the functions of the render before. */
  show: (rows: readonly AsRow[], before: F) => void;
}

export function createRowFunctions<F>(first: F): RowFunctions<F> {
  let shown = first;
  let next = first;
  /** In how many lists on the page a row is. */
  const counts = new Map<AsRow, number>();
  /** For rows that are on their way, or gone. */
  const apart = new WeakMap<AsRow, F>();
  let knowsAll = () => false;
  let wasOnPage = false;
  function meet(row: AsRow, functions: F): void {
    if (!counts.has(row)) apart.set(row, functions);
  }
  function add(row: AsRow): void {
    counts.set(row, (counts.get(row) ?? 0) + 1);
    apart.delete(row);
  }
  /** Whether it is on the page no more. */
  function take(row: AsRow): boolean {
    const others = counts.get(row)! - 1;
    if (others > 0) counts.set(row, others);
    else counts.delete(row);
    return others === 0;
  }
  return {
    of(row) {
      if (apart.has(row)) return apart.get(row);
      return counts.has(row) || !knowsAll() ? shown : undefined;
    },
    shown: () => shown,
    next: () => next,
    render(functions) {
      next = functions;
    },
    show(functions) {
      shown = next = functions;
    },
    has: (row) => counts.has(row),
    meet,
    hold(rows) {
      rows.forEach(add);
      return (before) => {
        for (const row of rows) if (take(row) && before) apart.set(row, before.functions);
      };
    },
    knowAll(does, isOnPage) {
      if (!isOnPage && wasOnPage) return;
      knowsAll = does;
      wasOnPage = isOnPage;
    },
    createList() {
      let own: readonly AsRow[] = [];
      return {
        isShown: (rows) => rows === own,
        render(rows, functions) {
          rows.forEach((row, i) => {
            if (row !== own[i]) meet(row, functions);
          });
        },
        show(rows, before) {
          if (rows === own) return;
          const last = own;
          own = rows;
          rows.forEach((row, i) => {
            if (row !== last[i]) add(row);
          });
          last.forEach((row, i) => {
            if (row !== rows[i] && take(row)) apart.set(row, before);
          });
        },
      };
    },
  };
}

/** The functions of this render, made by the component that gets them from the app. */
export function useRowFunctions<F>(functions: F): RowFunctions<F> {
  "use no memo"; // It tells of each render.
  const [own] = useState(() => createRowFunctions(functions));
  own.render(functions);
  useInsertionEffect(() => own.show(functions));
  return own;
}

/** Those of the table's options, of the render around. */
export interface FunctionsOfRender {
  own: RowFunctions<TableRowFunctions | undefined>;
  functions: TableRowFunctions | undefined;
}
export const FunctionsContext = createContext<FunctionsOfRender | null>(null);

/** What a table hands down in {@link FunctionsContext}. */
export function useFunctionsOfRender(own: FunctionsOfRender["own"]): FunctionsOfRender {
  "use no memo"; // `next` is another at each render.
  const functions = own.next();
  return useMemo(() => ({ own, functions }), [own, functions]);
}

const NO_ROWS: readonly AsRow[] = [];

/**
 * The component shows `rows` in this render, with the functions `take` gives. `undefined`: as
 * before.
 */
export function useRowsWith<F>(
  own: RowFunctions<F>,
  rows: readonly AsRow[] | undefined,
  take: () => F,
): void {
  "use no memo"; // `shown` is another at each render.
  const list = useMemo(() => own.createList(), [own]);
  const before = own.shown();
  if (rows && !list.isShown(rows)) list.render(rows, take());
  useInsertionEffect(() => {
    if (rows) list.show(rows, before);
  });
  useInsertionEffect(() => () => list.show(NO_ROWS, own.shown()), [list, own]);
}

/**
 * {@link useRowsWith} for the functions of the table, in a component that shows rows of its own.
 * `isOwn`: the table has rows of the app. The component lets go of them while it is hidden
 * (`<Activity>`): it does not hear then what becomes of them.
 */
export function useHeldRows(
  own: FunctionsOfRender["own"],
  rows: readonly AsRow[] | undefined,
  isOwn: boolean,
): void {
  "use no memo"; // What they meet is another at each render.
  if (rows?.some((row) => !own.has(row))) {
    let functions = own.next();
    // The last render of the table is not on the page. The context alone says whether this one is
    // part of it, or the component renders by itself.
    if (functions !== own.shown()) {
      const around = use(FunctionsContext);
      if (around?.own === own) functions = around.functions;
    }
    for (const row of rows) own.meet(row, functions);
  }
  // The component that makes the table may be this one, and has shown its new functions then.
  const last = useRef(own.shown());
  const before = own.shown();
  useInsertionEffect(() => void (last.current = before));
  useLayoutEffect(() => {
    if (!rows) return undefined;
    const letGo = own.hold(rows);
    return () => letGo(isOwn ? { functions: last.current } : undefined);
  }, [own, rows, isOwn]);
  useLayoutEffect(() => void (last.current = own.shown()));
}

/** Whether this render lists all rows there are: {@link RowFunctions.of}. */
export function useKnowsAll<F>(own: RowFunctions<F>, knowsAll: () => boolean): void {
  "use no memo"; // The first render tells it before it is on the page.
  own.knowAll(knowsAll, false);
  useInsertionEffect(() => own.knowAll(knowsAll, true));
  useInsertionEffect(() => () => own.knowAll(() => true, true), [own]);
}

/**
 * `read`, which calls a function of the app. React follows that of the last render for a moment
 * longer, also of a component that is gone: it is not asked any more then, and says what it said.
 */
export function useWhileShown<T>(read: () => T): () => T {
  const [page] = useState((): { shows?: object } => ({}));
  const now = useMemo(() => createWhileShown(read, page), [read, page]);
  useInsertionEffect(() => now.show(), [now]);
  return now.read;
}

function createWhileShown<T>(read: () => T, page: { shows?: object }) {
  let last: { said: T } | undefined;
  let wasShown = false;
  const self = {
    read(this: void): T {
      if (!wasShown || page.shows === self || !last) last = { said: read() };
      return last.said;
    },
    show() {
      page.shows = self;
      wasShown = true;
      return () => {
        if (page.shows === self) page.shows = undefined;
      };
    },
  };
  return self;
}

/** Those of the options of a table; `undefined`: it has none. */
export interface TableRowFunctions {
  rowValueFn: ((row: AsRow) => unknown) | undefined;
  extra: LocalRowAction[] | undefined;
}

/** Those of the options of a grid. */
export type GridRowFunctions = Pick<
  AsGridOptions,
  "rowClass" | "rowAttrs" | "rowSelectable" | "rowStatus" | "cellStatus"
>;
type RowHookName = "rowClass" | "rowAttrs" | "rowSelectable";

export function gridFunctionsOf(options: GridRowFunctions): GridRowFunctions | undefined {
  const { rowClass, rowAttrs, rowSelectable, rowStatus, cellStatus } = options;
  return rowClass || rowAttrs || rowSelectable || rowStatus || cellStatus
    ? { rowClass, rowAttrs, rowSelectable, rowStatus, cellStatus }
    : undefined;
}

/** `rowSelectable` of a grid for the core: `toggleRow` of the app may get a copy of a row. */
export const followSelectable = (
  functions: RowFunctions<GridRowFunctions | undefined>,
  options: GridRowFunctions,
  { rowByValue, rowValueFn }: Pick<ReactiveTableState, "rowByValue" | "rowValueFn">,
) =>
  followRow(functions, options, "rowSelectable", (row) =>
    rowWithValue(rowByValue.value, rowValueFn(row)),
  );

/** An object as the value may be another one for a copy: without a `rowValueFn` it is the copy. */
function rowWithValue(rows: ReadonlyMap<unknown, AsRow>, value: unknown): AsRow | undefined {
  const row = rows.get(value);
  if (row || typeof value !== "object" || value === null) return row;
  for (const [known, one] of rows) if (deepEqual(known, value)) return one;
  return undefined;
}

/**
 * The function `name` of a grid for the core, which follows `options`: another one when the app has
 * given another, and `undefined` when there is none. `rowOf`: the row of the table with the same
 * value. The app may pass a copy of it, which stands for that row.
 */
export function followRow<K extends RowHookName>(
  functions: RowFunctions<GridRowFunctions | undefined>,
  options: GridRowFunctions,
  name: K,
  rowOf?: (row: AsRow) => AsRow | undefined,
): GridRowFunctions[K] {
  if (!options[name]) return undefined;
  const follow: RowSelectableHook = (row: AsRow, context: RowHookContext) => {
    const own = functions.of(row);
    const asked = own ? row : rowOf?.(row);
    const of = own ?? (asked && functions.of(asked));
    return (of?.[name] as RowSelectableHook | undefined)?.(asked!, context);
  };
  return follow as GridRowFunctions[K];
}

/** `cellStatus` of a grid for the core: each function is the one of the render the row is of. */
export function followCellStatus(
  functions: RowFunctions<GridRowFunctions | undefined>,
  { cellStatus }: GridRowFunctions,
): CellStatusMap | undefined {
  if (!cellStatus) return undefined;
  const paths = Object.keys(cellStatus).filter((path) => cellStatus[path]);
  return Object.fromEntries(
    paths.map((path) => [path, (row: AsRow) => functions.of(row)?.cellStatus?.[path]?.(row)]),
  );
}
