import { useEffect, type RefObject } from "react";
import { useTableContext, useTableState } from "@atscript/react-table";

/** Asks for the next rows when the table around it is scrolled near its end. */
export function InfiniteScroll({ container }: { container: RefObject<HTMLElement | null> }) {
  const table = useTableContext();
  const loaded = useTableState((state) => state.loadedCount);
  const total = useTableState((state) => state.totalCount);
  const isLoading = useTableState((state) => state.queryingNext);
  const hasMore = loaded < total;
  useEffect(() => {
    const box = container.current?.querySelector(".as-table-scroll-container");
    if (!box || !hasMore || isLoading) return undefined;
    const load = () => {
      if (box.scrollHeight - box.scrollTop - box.clientHeight < 200) table.queryNext();
    };
    // The rows so far may not fill the box.
    load();
    box.addEventListener("scroll", load, { passive: true });
    return () => box.removeEventListener("scroll", load);
  }, [container, table, hasMore, isLoading, loaded]);
  if (!isLoading && (hasMore || total === 0)) return null;
  return (
    <div
      className="infinite-scroll-status flex items-center justify-center gap-$s py-$s text-callout text-current/60"
      data-state={isLoading ? "loading" : "done"}
    >
      {isLoading ? (
        <span className="flex items-center gap-$xs">
          <span className="i-ph:circle-notch animate-spin" aria-hidden="true" />
          <span>Loading more…</span>
        </span>
      ) : (
        <span className="infinite-scroll-loaded">All {total} rows loaded</span>
      )}
    </div>
  );
}
