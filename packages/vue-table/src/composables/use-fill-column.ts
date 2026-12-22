import { computed, type ComputedRef } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type { ColumnWidthsMap } from "@atscript/ui-table";
import { SELECT_COLUMN_WIDTH } from "../utils/select-column-width";
import { resolveColumnWidth } from "./use-column-header-drag-resize";

/**
 * The `@ui.table.fill` layout shared by `<AsTableBase>` and
 * `<AsWindowTableBase>`. The first visible column with `fill` takes the
 * table's spare width in place of the trailing filler column: its `<col>` /
 * `<th>` get no width (`auto`), every other column keeps its own, and the
 * table's `min-width` becomes `max(100%, <sum of the column widths>)` — the
 * fill column's own width is its minimum, the table scrolls sideways instead
 * of squeezing it, and a resize moves any other column by exactly the drag.
 * (`min-width` on a `<col>` would be simpler, but WebKit ignores it.)
 *
 * The layout needs every visible column's width: with one unknown (a
 * stateless `<AsTableBase>`, such as the filter dropdown's), the spare width
 * would be split with it, so such a table keeps the filler column instead.
 */
export function useFillColumn(opts: {
  columns: () => ColumnDef[];
  columnWidths: () => ColumnWidthsMap;
  hasSelect: () => boolean;
  /** `false` turns the layout off (a non-stretched `<AsTableBase>`). */
  enabled?: () => boolean;
}): {
  /** Path of the fill column, or `undefined` when there is none. */
  fillPath: ComputedRef<string | undefined>;
  /** Whether the trailing filler column renders: layout on, no fill column. */
  withFiller: ComputedRef<boolean>;
  /** Inline style for the `<table>`. */
  tableStyle: ComputedRef<{ minWidth: string } | undefined>;
} {
  const enabled = () => opts.enabled?.() !== false;

  /** Every visible column's width, in order — `undefined` while any is unknown. */
  const widths = computed(() => {
    const map = opts.columnWidths();
    const out: string[] = [];
    for (const col of opts.columns()) {
      const w = resolveColumnWidth(map, col);
      if (!w) return undefined;
      out.push(w);
    }
    return out;
  });

  const fillPath = computed(() => {
    if (!enabled()) return undefined;
    const path = opts.columns().find((col) => col.fill && !col.fixed)?.path;
    return path !== undefined && widths.value ? path : undefined;
  });
  const withFiller = computed(() => enabled() && fillPath.value === undefined);

  const tableStyle = computed(() => {
    if (fillPath.value === undefined) return undefined;
    const terms = opts.hasSelect() ? [SELECT_COLUMN_WIDTH, ...widths.value!] : widths.value!;
    return { minWidth: `max(100%, ${terms.join(" + ")})` };
  });

  return { fillPath, withFiller, tableStyle };
}
