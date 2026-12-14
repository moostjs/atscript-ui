import { ref } from "vue";
import type { ColumnDef } from "@atscript/ui";
import type { ColumnReorderPosition, ColumnWidthsMap } from "@atscript/ui-table";
import { useRafBatch } from "./use-raf-batch";

export interface UseColumnHeaderDragResizeOptions {
  reorderable: () => boolean;
  resizable: () => boolean;
  columnMinWidth: () => number;
  columnWidths: () => ColumnWidthsMap;
  onReorder: (fromPath: string, toPath: string, position: ColumnReorderPosition) => void;
  onResize: (path: string, width: string) => void;
  /**
   * The `@ui.table.fill` column (see `useFillColumn`). Its rendered width
   * includes the spare width, so a drag commits only what goes past it; a
   * narrower result keeps the stored width.
   */
  fillPath?: () => string | undefined;
  /** Optional double-click auto-fit. When omitted, dblclick is a no-op. */
  onAutoFit?: (th: HTMLTableCellElement, path: string) => void;
}

/**
 * Pure width lookup shared by the header `<th>` and the `<colgroup>` `<col>`.
 * Resolves the applied width for a column from the widths map, falling back to
 * `col.width` for columns the table-state-side reconcile doesn't see — chiefly
 * the synthesized `__actions` pseudo-column, which lives in `<AsTable>`'s
 * `effectiveColumns` but never enters `state.columnWidths` (reconcile runs on
 * the table's columns and a renderer's `columns` only). Without this fallback
 * the synthesized column collapses to 0 and its cells become invisible. Both
 * the `<col>` and `<th>` MUST resolve width through this single function so
 * they never disagree.
 */
export function resolveColumnWidth(
  columnWidths: ColumnWidthsMap,
  col: ColumnDef,
): string | undefined {
  return columnWidths[col.path]?.w ?? col.width;
}

/**
 * Inline `{ width }` for a column's `<col>` / `<th>` via
 * {@link resolveColumnWidth}; none for the `@ui.table.fill` column (see
 * `useFillColumn`) or a column without a width.
 */
export function columnWidthStyle(
  columnWidths: ColumnWidthsMap,
  col: ColumnDef,
  fillPath?: string,
): { width: string } | undefined {
  if (col.path === fillPath) return undefined;
  const w = resolveColumnWidth(columnWidths, col);
  return w ? { width: w } : undefined;
}

/**
 * A CSS width in px as the `<table>` resolves it (the table's `min-width` sums
 * the column widths there) — measured with a hidden probe unless it already is
 * px. `NaN` when it can't be measured.
 */
function widthInPx(width: string, table: HTMLElement | null): number {
  if (width.endsWith("px")) return Number.parseFloat(width);
  if (!table) return Number.NaN;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;height:0;padding:0;border:0";
  probe.style.width = width;
  table.append(probe);
  const px = probe.getBoundingClientRect().width;
  probe.remove();
  return px > 0 ? px : Number.NaN;
}

function pathOf(event: Event): string | null {
  return (event.currentTarget as HTMLElement | null)?.dataset.columnPath ?? null;
}

function thFromHandleEvent(event: Event): { th: HTMLTableCellElement; path: string } | null {
  const target = event.currentTarget as HTMLElement | null;
  const th = target?.closest("th") as HTMLTableCellElement | null;
  const path = th?.dataset.columnPath;
  if (!th || !path) return null;
  return { th, path };
}

export function useColumnHeaderDragResize(opts: UseColumnHeaderDragResizeOptions) {
  const dragSourcePath = ref<string | null>(null);
  const dropTarget = ref<{ path: string; position: ColumnReorderPosition } | null>(null);
  const resizingPath = ref<string | null>(null);
  let resizeStartX = 0;
  let resizeStartWidth = 0;
  /** Dragging the fill column, its stored width at drag start, and that width in px. */
  let resizeFill = false;
  let resizeFillStored: string | undefined;
  let resizeFillStoredPx = Number.NaN;
  // pointermove fires >120Hz; coalesce so widthStyle re-evaluates once per frame.
  const resizeBatch = useRafBatch<{ path: string; width: string }>(({ path, width }) =>
    opts.onResize(path, width),
  );

  function onHeaderDragStart(event: DragEvent) {
    if (!opts.reorderable()) return;
    // Suppress native drag-reorder when a pointer-driven resize is in flight.
    // `pointerdown` on the handle fires before `dragstart`, so this catches
    // the real-browser case where `<th draggable=true>` initiates drag even
    // though the gesture started inside `.as-th-resize-handle` (draggable=false).
    if (resizingPath.value !== null) {
      event.preventDefault();
      return;
    }
    const path = pathOf(event);
    if (!path) return;
    dragSourcePath.value = path;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      // Firefox requires a non-empty payload to actually start a drag.
      event.dataTransfer.setData("text/plain", path);
    }
  }

  function onHeaderDragOver(event: DragEvent) {
    if (!opts.reorderable() || dragSourcePath.value === null) return;
    const path = pathOf(event);
    if (!path) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const position: ColumnReorderPosition =
      event.clientX - rect.left < rect.width / 2 ? "before" : "after";
    if (dropTarget.value?.path !== path || dropTarget.value?.position !== position) {
      dropTarget.value = { path, position };
    }
  }

  function onHeaderDrop(event: DragEvent) {
    if (!opts.reorderable()) return;
    event.preventDefault();
    const path = pathOf(event);
    const source = dragSourcePath.value;
    const target = dropTarget.value;
    if (path && source && target && target.path === path && source !== target.path) {
      opts.onReorder(source, target.path, target.position);
    }
    dragSourcePath.value = null;
    dropTarget.value = null;
  }

  function onHeaderDragEnd() {
    dragSourcePath.value = null;
    dropTarget.value = null;
  }

  function onResizeHandlePointerDown(event: PointerEvent) {
    if (!opts.resizable()) return;
    const found = thFromHandleEvent(event);
    if (!found) return;
    resizingPath.value = found.path;
    resizeStartX = event.clientX;
    resizeStartWidth = found.th.getBoundingClientRect().width;
    resizeFill = found.path === opts.fillPath?.();
    resizeFillStored = resizeFill ? opts.columnWidths()[found.path]?.w : undefined;
    resizeFillStoredPx =
      resizeFillStored === undefined
        ? Number.NaN
        : widthInPx(resizeFillStored, found.th.closest("table"));
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  function onResizeHandlePointerMove(event: PointerEvent) {
    if (!resizingPath.value) return;
    const next = Math.round(
      Math.max(resizeStartWidth + (event.clientX - resizeStartX), opts.columnMinWidth()),
    );
    // A fill column narrowed within its spare room keeps its stored width:
    // committing the rendered one would make it the column's minimum. Below
    // the stored width the drag is committed (it lowers the minimum).
    if (resizeFill && next <= resizeStartWidth && !(next < resizeFillStoredPx)) {
      if (resizeFillStored !== undefined) {
        resizeBatch.schedule({ path: resizingPath.value, width: resizeFillStored });
      }
      return;
    }
    resizeBatch.schedule({ path: resizingPath.value, width: `${next}px` });
  }

  function onResizeHandleEnd() {
    resizingPath.value = null;
    resizeBatch.flushNow();
  }

  function onResizeHandleDoubleClick(event: MouseEvent) {
    if (!opts.resizable() || !opts.onAutoFit) return;
    const found = thFromHandleEvent(event);
    if (!found) return;
    opts.onAutoFit(found.th, found.path);
  }

  function widthStyle(col: ColumnDef, fillPath?: string): { width: string } | undefined {
    return columnWidthStyle(opts.columnWidths(), col, fillPath);
  }

  function thClasses(path: string): Record<string, boolean> {
    const reorder = opts.reorderable();
    const resize = opts.resizable();
    if (!reorder && !resize) return {};
    return {
      "as-th-reorderable": reorder,
      "as-th-dragging": reorder && dragSourcePath.value === path,
      "as-th-drop-indicator-before":
        reorder && dropTarget.value?.path === path && dropTarget.value?.position === "before",
      "as-th-drop-indicator-after":
        reorder && dropTarget.value?.path === path && dropTarget.value?.position === "after",
      "as-th-resizing": resize && resizingPath.value === path,
    };
  }

  return {
    onHeaderDragStart,
    onHeaderDragOver,
    onHeaderDrop,
    onHeaderDragEnd,
    onResizeHandlePointerDown,
    onResizeHandlePointerMove,
    onResizeHandleEnd,
    onResizeHandleDoubleClick,
    thClasses,
    widthStyle,
  };
}
