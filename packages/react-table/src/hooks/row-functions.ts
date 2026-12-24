import { useInsertionEffect, useMemo, useState } from "react";
import type { RowHookContext, RowSelectableHook } from "@atscript/ui-core/table";
import type { LocalRowAction } from "@atscript/ui-table";
import type { AsRow } from "./table-types";
import type { AsGridOptions } from "./use-as-grid";

// An app changes its rows and what its functions read in one update: `colors[row.id].name`. So a
// function may get the rows of its own render alone, while the table takes over a render piece by
// piece, and components show its rows before that. So it goes by the row which function is called.

/** The functions of the app that get a row, as `F`. */
export interface RowFunctions<F> {
  /**
   * Those for a row: of the last render on the page. A row that is not there yet has those of the
   * render it comes with, and one that is gone those of the last render it was in.
   */
  of: (row: AsRow) => F;
  /** Those of the last render on the page. */
  shown: () => F;
  /** Those of a render, for the rows that come with it, also in a component below. */
  render: (functions: F) => void;
  /** The render is on the page. */
  show: (functions: F) => void;
  createList: () => RowList<F>;
  /** {@link RowList.render} for one row that a component gets from the app. */
  meet: (row: AsRow) => void;
  /** The component is on the page, until the returned function is called. */
  hold: (row: AsRow) => () => void;
}

/** Rows that are on the page together. */
interface RowList<F> {
  /** Those of a render that is not on the page yet. */
  render: (rows: readonly AsRow[], functions?: F) => void;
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
  function meet(row: AsRow, functions = next): void {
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
    of: (row) => (apart.has(row) ? apart.get(row)! : shown),
    shown: () => shown,
    render(functions) {
      next = functions;
    },
    show(functions) {
      shown = next = functions;
    },
    meet: (row) => meet(row),
    hold(row) {
      add(row);
      return () => void take(row);
    },
    createList() {
      let own: readonly AsRow[] = [];
      return {
        render(rows, functions) {
          if (rows === own) return;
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

const NO_ROWS: readonly AsRow[] = [];

/**
 * The component shows `rows` in this render: with `functions`, or those of the last render of the
 * component that made `own`. `undefined`: as before.
 */
export function useRowsWith<F>(
  own: RowFunctions<F>,
  rows: readonly AsRow[] | undefined,
  functions?: F,
): void {
  "use no memo"; // `shown` is another at each render.
  const list = useMemo(() => own.createList(), [own]);
  const before = own.shown();
  if (rows) list.render(rows, functions);
  useInsertionEffect(() => {
    if (rows) list.show(rows, before);
  });
  useInsertionEffect(() => () => list.show(NO_ROWS, own.shown()), [list, own]);
}

/** {@link useRowsWith} for one row, which may be none of the table. */
export function useRowWith<F>(own: RowFunctions<F>, row: AsRow | undefined): void {
  "use no memo"; // What it meets is another at each render.
  if (row) own.meet(row);
  useInsertionEffect(() => row && own.hold(row), [own, row]);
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
export type GridRowFunctions = Pick<AsGridOptions, "rowClass" | "rowAttrs" | "rowSelectable">;

export function gridFunctionsOf(options: GridRowFunctions): GridRowFunctions | undefined {
  const { rowClass, rowAttrs, rowSelectable } = options;
  return rowClass || rowAttrs || rowSelectable ? { rowClass, rowAttrs, rowSelectable } : undefined;
}

/**
 * The function `name` of a grid for the core, which follows `options`: another one when the app has
 * given another, and `undefined` when there is none.
 */
export function followRow<K extends keyof GridRowFunctions>(
  functions: RowFunctions<GridRowFunctions | undefined>,
  options: GridRowFunctions,
  name: K,
): GridRowFunctions[K] {
  if (!options[name]) return undefined;
  const follow: RowSelectableHook = (row: AsRow, context: RowHookContext) =>
    (functions.of(row)?.[name] as RowSelectableHook | undefined)?.(row, context);
  return follow as GridRowFunctions[K];
}
