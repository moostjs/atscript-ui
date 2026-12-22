/**
 * The width a column needs for its content, in px and at least `minWidth`: what a double click on
 * the resize handle of its header (`th`) sets. `undefined` outside a table.
 */
export function fitColumnWidth(th: HTMLTableCellElement, minWidth: number): string | undefined {
  const table = th.closest("table");
  if (!table) return undefined;
  const width = measureNaturalWidth(th, table) || contentWidth(th, table);
  return `${Math.max(width, minWidth)}px`;
}

/**
 * Lets the browser size the column to its content across all rendered rows, in one reflow.
 * `scrollWidth` does not tell it: it equals the cell's own width once that is wider than the
 * content. The table must shrink too, or the column takes the width the others leave.
 */
function measureNaturalWidth(th: HTMLTableCellElement, table: HTMLTableElement): number {
  const path = th.dataset.columnPath;
  // The `<col>` pins the column's width as well.
  const col = path
    ? table.querySelector<HTMLTableColElement>(`colgroup col[data-column-path="${path}"]`)
    : null;
  const before = {
    tableLayout: table.style.tableLayout,
    width: table.style.width,
    minWidth: table.style.minWidth,
    th: th.style.width,
    col: col?.style.width ?? "",
  };
  table.style.tableLayout = "auto";
  table.style.minWidth = "0";
  table.style.width = "max-content";
  th.style.width = "max-content";
  if (col) col.style.width = "";
  const measured = Math.ceil(th.offsetWidth);
  if (col) col.style.width = before.col;
  th.style.width = before.th;
  table.style.width = before.width;
  table.style.minWidth = before.minWidth;
  table.style.tableLayout = before.tableLayout;
  return measured;
}

/** For an environment without layout, where nothing measures. */
function contentWidth(th: HTMLTableCellElement, table: HTMLTableElement): number {
  let width = th.scrollWidth;
  for (const row of table.querySelectorAll("tbody tr")) {
    const cell = row.children[th.cellIndex] as HTMLElement | undefined;
    if (cell) width = Math.max(width, cell.scrollWidth);
  }
  return width;
}
