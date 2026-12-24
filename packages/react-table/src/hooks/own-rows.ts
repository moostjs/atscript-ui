import { createContext, use, useLayoutEffect, useMemo } from "react";
import { keep, sameParts, writeShown } from "@atscript/react-form/internal";
import type { LocalRows, LocalTable } from "@atscript/ui-core/table";
import { computed, shallowRef, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";
import { arraysEqual } from "@atscript/ui-table";
import { keepRows } from "./keep-same";
import type { AsRow, AsTableState } from "./table-types";
import type { AsRowView } from "./use-as-grid";

// The rows of an app (`rows` of a table). A render shows its own: they are part of the handle it
// has from `useTable`, and come down from `<AsTableRoot>` in a context. The table takes them over
// when the render is on the page.

/** The rows of one render. A later one has another `version`. */
export interface RenderedRows {
  rows: AsRow[];
  version: number;
}

/** Rows of an app, that of a table or of the grid that shows them. */
export interface OwnRows {
  /** Those the table has. */
  shown: () => RenderedRows;
  /** Takes over the rows of the render on the page. */
  show: (rendered: RenderedRows) => void;
  /** What the table shows with those of a render that is not on the page yet; else `undefined`. */
  ahead: (rendered: RenderedRows) => LocalRows | undefined;
  /** For a table: the selected ones of the rows it has loaded then. */
  selected?: (loaded: AsRow[]) => AsRow[];
}

/** The rows of a render, and whose they are. */
export interface RowsOfRender {
  own: OwnRows;
  rendered: RenderedRows;
}

/** Rows a grid shows in the place of the table's; `sort`: the order they are shown in. */
export function createShownRows(
  rows: AsRow[] = [],
  sort: (rows: AsRow[]) => AsRow[],
): OwnRows & { now: () => LocalRows } {
  const shown = shallowRef<RenderedRows>({ rows: [...rows], version: 0 });
  // By the rows: what a render shows of its own is what is shown of them after it.
  const sorted = new WeakMap<AsRow[], ComputedRef<LocalRows>>();
  function rowsOf(rows: AsRow[]): LocalRows {
    let known = sorted.get(rows);
    if (!known) {
      known = computed(() => {
        const page = sort(rows);
        return { list: page, page };
      });
      sorted.set(rows, known);
    }
    return known.value;
  }
  return {
    now: () => rowsOf(shown.value.rows),
    shown: () => shown.value,
    show(rendered) {
      if (rendered !== shown.value) writeShown(() => (shown.value = rendered));
    },
    ahead: ({ rows, version }) => (version > shown.value.version ? rowsOf(rows) : undefined),
  };
}

/** `source`: where the table reads its rows. */
export function createOwnRows(table: LocalTable, source: Ref<AsRow[]>): OwnRows {
  const shown = shallowRef<RenderedRows>({ rows: source.value, version: 0 });
  return {
    shown: () => shown.value,
    show(rendered) {
      if (rendered === shown.value) return;
      writeShown(() => {
        source.value = rendered.rows;
        table.refresh();
        // At the end: until now a component shows them as those ahead.
        shown.value = rendered;
      });
    },
    ahead: ({ rows, version }) => (version > shown.value.version ? table.preview(rows) : undefined),
    selected: (loaded) => selectedOf(table.state, loaded),
  };
}

/** `state.selectedRowObjects`, with other rows in the place of the loaded ones. */
function selectedOf(state: LocalTable["state"], loaded: AsRow[]): AsRow[] {
  const { rowValueFn } = state;
  if (state.querySelection.value) {
    return loaded.filter((row) => state.isPkSelected(rowValueFn(row)));
  }
  const values = state.selectedRows.value;
  if (values.length === 0) return [];
  const byValue = new Map(loaded.map((row) => [rowValueFn(row), row]));
  return values
    .map((value) => (typeof value === "object" ? (value as AsRow | null) : byValue.get(value)))
    .filter((row) => !!row);
}

/**
 * The rows of this render, which the table has once the render is on the page and before the
 * browser paints. The same object for the same rows, also in another array: `data ?? []` is one at
 * every render.
 */
export function useRenderedRows(
  own: OwnRows | undefined,
  rows: AsRow[] | undefined,
): RenderedRows | undefined {
  const rendered = own && rendering(own, rows);
  useLayoutEffect(() => {
    if (rendered) own?.show(rendered);
  }, [own, rendered]);
  return rendered;
}

function rendering(own: OwnRows, rows: AsRow[] = []): RenderedRows {
  const shown = own.shown();
  if (arraysEqual(rows, shown.rows)) return shown;
  // A copy: the app may add to its array before it makes another one of it.
  return { rows: [...rows], version: shown.version + 1 };
}

/** Those of the render around, and the table they belong to; `null` in any other table. */
export const RowsContext = createContext<RowsOfRender | null>(null);

/** The rows of the render around for the table with `own`. */
export function useRowsAround(own: OwnRows | undefined): RowsOfRender | undefined {
  const around = use(RowsContext);
  return own && around?.own === own ? around : undefined;
}

/** The rows as shown: `now`, or `of` the rows of a render that is not on the page yet. */
export function useAhead(
  ofRender: RowsOfRender | undefined,
  now: ComputedRef<AsRowView[]>,
  of: (rows: LocalRows) => AsRowView[],
): ComputedRef<AsRowView[]> {
  return useMemo(() => {
    if (!ofRender) return now;
    const { own, rendered } = ofRender;
    return computed((before) => {
      const rows = own.ahead(rendered);
      return keepRows(before, rows ? of(rows) : now.value);
    });
  }, [ofRender, now, of]);
}

/** One for all who read the table in a render, by its rows. */
const views = new WeakMap<RenderedRows, { view: AsTableState; ahead: AsTableState }>();

/**
 * `view`, with what follows from the rows as it is with those of a render. Each part is the same
 * before the table has them and after: who reads it does not render again for it.
 */
export function viewAhead(view: AsTableState, { own, rendered }: RowsOfRender): AsTableState {
  const known = views.get(rendered);
  if (known?.view === view) return known.ahead;
  const of = <K extends keyof AsTableState>(
    name: K,
    read: (rows: LocalRows) => AsTableState[K],
  ) => {
    const part = computed<AsTableState[K]>((before) => {
      const rows = own.ahead(rendered);
      return keep(before, rows ? read(rows) : view[name], sameParts);
    });
    return { enumerable: true, get: () => part.value };
  };
  const ahead = Object.defineProperties({} as AsTableState, {
    ...Object.getOwnPropertyDescriptors(view),
    results: of("results", ({ page }) => page),
    renderedResults: of("renderedResults", ({ page }) => page),
    totalCount: of("totalCount", ({ list }) => list.length),
    loadedCount: of("loadedCount", ({ page }) => page.length),
    selectAllState: {
      enumerable: true,
      value: (rows = own.ahead(rendered)?.page) => view.selectAllState(rows),
    },
    selectedRowObjects: of("selectedRowObjects", ({ page }) => own.selected!(page)),
  });
  views.set(rendered, { view, ahead });
  return ahead;
}
