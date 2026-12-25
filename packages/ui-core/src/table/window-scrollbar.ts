import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { clampTopIndex } from "@atscript/ui-table";
import { createAttachment, observeSize } from "./attachment";
import { createRafBatch } from "./raf-batch";

export interface WindowScrollbarOptions {
  topIndex: () => number;
  viewportRowCount: () => number;
  totalCount: () => number;
  /** The element the thumb moves in. */
  track: Ref<HTMLElement | null>;
  /** Smallest height of the thumb, in px. */
  thumbMinHeight: () => number;
  onTopIndexChange: (index: number) => void;
}

/** The scrollbar of a window table: the thumb's place, and the handlers of the thumb and the track. */
export interface WindowScrollbar extends Unit {
  /** Whether there is anything to scroll. */
  visible: ComputedRef<boolean>;
  /** The largest `topIndex`. */
  maxIndex: ComputedRef<number>;
  thumbHeight: ComputedRef<number>;
  thumbY: ComputedRef<number>;
  dragging: Ref<boolean>;
  onThumbPointerDown: (event: PointerEvent) => void;
  onThumbPointerMove: (event: PointerEvent) => void;
  /** The thumb is released, or the browser took the pointer away. */
  onThumbPointerEnd: (event: PointerEvent) => void;
  /** A click beside the thumb moves one viewport towards it. */
  onTrackClick: (event: MouseEvent) => void;
}

export function createWindowScrollbar(opts: WindowScrollbarOptions): WindowScrollbar {
  const trackHeight = ref(0);
  const dragging = ref(false);
  let drag: { y: number; top: number; pointerId: number } | null = null;

  const maxIndex = computed(() => Math.max(0, opts.totalCount() - opts.viewportRowCount()));
  const visible = computed(() => maxIndex.value > 0);
  const thumbHeight = computed(() => {
    const min = opts.thumbMinHeight();
    const total = opts.totalCount();
    if (total <= 0 || trackHeight.value <= 0) return min;
    return Math.max(min, (opts.viewportRowCount() / total) * trackHeight.value);
  });
  const thumbY = computed(() => {
    if (maxIndex.value <= 0 || trackHeight.value <= 0) return 0;
    return (opts.topIndex() / maxIndex.value) * (trackHeight.value - thumbHeight.value);
  });

  const clamp = (n: number) => clampTopIndex(n, opts.totalCount(), opts.viewportRowCount());

  // One move per frame, however many pointer events come.
  const batch = createRafBatch<number>((next) => {
    if (next !== opts.topIndex()) opts.onTopIndexChange(next);
  });

  function endDrag() {
    dragging.value = false;
    drag = null;
  }

  const size = createAttachment(opts.track, (node) => {
    trackHeight.value = node.offsetHeight;
    const unobserve = observeSize(node, ({ height }) => {
      trackHeight.value = height;
    });
    return () => {
      unobserve();
      trackHeight.value = 0;
    };
  });

  return {
    visible,
    maxIndex,
    thumbHeight,
    thumbY,
    dragging,
    onThumbPointerDown(event) {
      event.preventDefault();
      dragging.value = true;
      drag = { y: event.clientY, top: opts.topIndex(), pointerId: event.pointerId };
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    onThumbPointerMove(event) {
      if (!drag) return;
      const span = trackHeight.value - thumbHeight.value;
      if (span <= 0) return;
      const moved = ((event.clientY - drag.y) * maxIndex.value) / span;
      batch.schedule(clamp(Math.round(drag.top + moved)));
    },
    onThumbPointerEnd(event) {
      if (!drag) return;
      const { pointerId } = drag;
      // First: the release throws when the browser has taken the pointer back already.
      endDrag();
      (event.currentTarget as HTMLElement).releasePointerCapture?.(pointerId);
    },
    onTrackClick(event) {
      const track = opts.track.value;
      // One on the thumb, as after each drag, comes up to the track too.
      if (!track || event.target !== track) return;
      const rect = track.getBoundingClientRect();
      const thumbCenter = thumbY.value + thumbHeight.value / 2;
      const direction = event.clientY - rect.top < thumbCenter ? -1 : 1;
      opts.onTopIndexChange(clamp(opts.topIndex() + direction * opts.viewportRowCount()));
    },
    start() {
      const stop = size.start();
      return () => {
        stop();
        batch.cancel();
        endDrag();
      };
    },
  };
}
