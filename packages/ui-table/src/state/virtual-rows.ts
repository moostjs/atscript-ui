/** A row a virtualizer renders: its index, and where it starts and ends, in px. */
export interface VirtualRowItem {
  index: number;
  start: number;
  end: number;
}

export interface VirtualRowsOptions {
  /** Rows of the table, rendered or not. */
  count: number;
  /** Rows the virtualizer renders past the viewport. */
  overscan: number;
  /** Height a row is taken to have, in px. */
  rowHeight: number;
  /** Height of all rows, in px. */
  totalSize: number;
}

/** What a virtualized `<tbody>` renders: the rows, between two spacer rows. */
export interface VirtualRows {
  indexes: number[];
  /** Height of the spacer row above, in px; `0`: none. */
  paddingTop: number;
  /** Height of the spacer row below. */
  paddingBottom: number;
}

/**
 * The rows to render for what a virtualizer gives (`items`). The spacer rows hold the height of
 * the others: a `<tbody>` does not reliably keep a height of its own.
 *
 * At the end of a table barely longer than its viewport a virtualizer can leave out the last row
 * or two. A gap of that size is filled with those rows.
 */
export function planVirtualRows(
  items: readonly VirtualRowItem[],
  opts: VirtualRowsOptions,
): VirtualRows {
  const indexes = items.map((item) => item.index);
  const last = items[items.length - 1];
  if (!last) return { indexes, paddingTop: 0, paddingBottom: 0 };
  const gap = opts.totalSize - last.end;
  const missing = opts.count - 1 - last.index;
  if (missing > 0 && missing <= opts.overscan && gap <= (missing + 1) * opts.rowHeight) {
    for (let i = last.index + 1; i < opts.count; i++) indexes.push(i);
  }
  return {
    indexes,
    paddingTop: items.length >= opts.count ? 0 : items[0]!.start,
    paddingBottom: indexes.length >= opts.count ? 0 : gap,
  };
}
