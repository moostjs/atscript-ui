import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { planVirtualRows, type VirtualRows } from "@atscript/ui-table";
import { createAttachment, observeSize } from "./attachment";

export interface RowVirtualizerOptions {
  /** The scroll box around the table. */
  container: Ref<HTMLElement | null>;
  /** Rows of the table, rendered or not. */
  count: () => number;
  /** Height of a row, in px: every row has it. */
  rowHeight: () => number;
  /** Rows rendered past each end of the box. */
  overscan: () => number;
}

/** See {@link createRowVirtualizer}. */
export interface RowVirtualizer extends Unit {
  plan: ComputedRef<VirtualRows>;
  /** {@link plan} for another number of rows. */
  planOf: (count: number) => VirtualRows;
}

/**
 * The rows of a long table to render: those in its scroll box, and `overscan` more at each end.
 * None before the start, which is when the box is measured.
 */
export function createRowVirtualizer(opts: RowVirtualizerOptions): RowVirtualizer {
  const scrollTop = ref(0);
  const height = ref(0);
  // Numbers of their own, so that a scroll within a row plans nothing.
  const first = computed(() =>
    Math.max(0, Math.floor(scrollTop.value / opts.rowHeight()) - opts.overscan()),
  );
  const end = computed(() => {
    if (height.value <= 0) return -1;
    const inView = Math.floor((scrollTop.value + height.value) / opts.rowHeight());
    return inView + opts.overscan();
  });
  function planOf(count: number): VirtualRows {
    const rowHeight = opts.rowHeight();
    const last = Math.min(count - 1, end.value);
    // Fewer rows than before, and the box has not told yet that it scrolled back.
    const from = Math.max(0, Math.min(first.value, last));
    const items = Array.from({ length: Math.max(0, last - from + 1) }, (_, i) => {
      const index = from + i;
      return { index, start: index * rowHeight, end: (index + 1) * rowHeight };
    });
    return planVirtualRows(items, {
      count,
      overscan: opts.overscan(),
      rowHeight,
      totalSize: count * rowHeight,
    });
  }
  const plan = computed(() => planOf(opts.count()));
  const box = createAttachment(opts.container, (node) => {
    const onScroll = () => {
      scrollTop.value = node.scrollTop;
    };
    const onResize = () => {
      height.value = node.offsetHeight;
    };
    onScroll();
    onResize();
    node.addEventListener("scroll", onScroll, { passive: true });
    const unobserve = observeSize(node, onResize);
    return () => {
      node.removeEventListener("scroll", onScroll);
      unobserve();
    };
  });
  return { plan, planOf, start: () => box.start() };
}
