import { createContext, use, useLayoutEffect, useMemo } from "react";
import { writeShown } from "@atscript/react-form/reactivity";
import type { LocalRows, LocalTable } from "@atscript/ui-core/table";
import { computed, shallowRef, type ComputedRef, type Ref } from "@atscript/ui-core/reactivity";
import { arraysEqual } from "@atscript/ui-table";
import type { AsRow, AsTableState } from "./table-types";

// The rows of an app (`rows` of a table). A render shows its own: they are part of the handle it
// has from `useTable`, and come down from `<AsTableRoot>` in a context. The table takes them over
// when the render is on the page.

/** The rows of one render. A later one has another `version`. */
export interface RenderedRows {
  rows: AsRow[];
  version: number;
}

/** The part of a table over rows of an app. */
export interface OwnRows {
  /** Those the table has. */
  shown: () => RenderedRows;
  /** Takes over the rows of the render on the page. */
  show: (rendered: RenderedRows) => void;
  /** What the table shows with those of a render that is not on the page yet; else `undefined`. */
  ahead: (rendered: RenderedRows) => LocalRows | undefined;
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
        shown.value = rendered;
        table.refresh();
      });
    },
    ahead: ({ rows, version }) => (version > shown.value.version ? table.preview(rows) : undefined),
  };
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
  return arraysEqual(rows, shown.rows) ? shown : { rows, version: shown.version + 1 };
}

/** Those of the render around, and the table they belong to; `null` in any other table. */
export const RowsContext = createContext<{ own: OwnRows; rendered: RenderedRows } | null>(null);

/** The rows of the render around for the table with `own`. */
export function useRowsAround(own: OwnRows | undefined): RenderedRows | undefined {
  const around = use(RowsContext);
  return own && around?.own === own ? around.rendered : undefined;
}

/** What a table says of its rows: `now`, or `of` the rows of a render that is not on the page yet. */
export function useAhead<T>(
  own: OwnRows | undefined,
  rendered: RenderedRows | undefined,
  now: ComputedRef<T>,
  of: (rows: LocalRows) => T,
): ComputedRef<T> {
  return useMemo(() => {
    if (!own || !rendered) return now;
    return computed(() => {
      const rows = own.ahead(rendered);
      return rows ? of(rows) : now.value;
    });
  }, [own, rendered, now, of]);
}

/** One for all who read the table in a render, by its rows. */
const views = new WeakMap<RenderedRows, { view: AsTableState; ahead: AsTableState }>();

/** `view`, with what follows from the rows as it is with those of a render. */
export function viewAhead(view: AsTableState, own: OwnRows, rendered: RenderedRows): AsTableState {
  const known = views.get(rendered);
  if (known?.view === view) return known.ahead;
  const of = <K extends "results" | "renderedResults" | "totalCount" | "loadedCount">(
    name: K,
    read: (rows: LocalRows) => AsTableState[K],
  ) => ({
    enumerable: true,
    get() {
      const rows = own.ahead(rendered);
      return rows ? read(rows) : view[name];
    },
  });
  const ahead = Object.defineProperties({} as AsTableState, {
    ...Object.getOwnPropertyDescriptors(view),
    results: of("results", ({ page }) => page),
    renderedResults: of("renderedResults", ({ page }) => page),
    totalCount: of("totalCount", ({ list }) => list.length),
    loadedCount: of("loadedCount", ({ page }) => page.length),
  });
  views.set(rendered, { view, ahead });
  return ahead;
}
