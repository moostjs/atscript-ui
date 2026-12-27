import { useTableContext, useTableState } from "@atscript/react-table";

/** The first and the last page, the current one and its neighbours; `undefined` for a gap. */
function pagesToShow(current: number, last: number): (number | undefined)[] {
  // Always as many entries, so that the buttons stay where they are.
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, undefined, last];
  if (current >= last - 3) {
    return [1, undefined, last - 4, last - 3, last - 2, last - 1, last];
  }
  return [1, undefined, current - 1, current, current + 1, undefined, last];
}

export function TablePagination() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const last = Math.max(1, Math.ceil(total / itemsPerPage));
  const goTo = (next: number) => table.set({ pagination: { page: next, itemsPerPage } });
  const arrows = [
    ["First page", "i-ph:caret-double-left", 1],
    ["Previous page", "i-ph:caret-left", page - 1],
    ["Next page", "i-ph:caret-right", page + 1],
    ["Last page", "i-ph:caret-double-right", last],
  ] as const;
  const [first, previous, next, end] = arrows.map(([label, icon, to]) => (
    <button
      key={label}
      type="button"
      className="table-pagination-btn"
      aria-label={label}
      disabled={to < 1 || to > last || to === page}
      onClick={() => goTo(to)}
    >
      <span className={icon} aria-hidden="true" />
    </button>
  ));
  return (
    <div className="table-pagination">
      <label className="flex items-center gap-$xs text-callout text-current/60">
        <span>Rows per page</span>
        <span className="table-pagination-select">
          <select
            value={itemsPerPage}
            onChange={(event) =>
              table.set({ pagination: { page: 1, itemsPerPage: Number(event.target.value) } })
            }
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
        </span>
      </label>
      <nav>
        <div className="table-pagination-list">
          {first}
          {previous}
          {pagesToShow(page, last).map((number, index) =>
            number === undefined ? (
              <div key={`gap-${index}`} className="table-pagination-ellipsis">
                <span className="i-ph:dots-three" aria-hidden="true" />
              </div>
            ) : (
              <button
                key={number}
                type="button"
                className={`table-pagination-btn${number === page ? " table-pagination-btn-active" : ""}`}
                aria-label={`Page ${number}`}
                aria-current={number === page ? "page" : undefined}
                onClick={() => goTo(number)}
              >
                {number}
              </button>
            ),
          )}
          {next}
          {end}
        </div>
      </nav>
    </div>
  );
}
