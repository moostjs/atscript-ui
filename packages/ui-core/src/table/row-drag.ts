import type { ColumnReorderPosition } from "@atscript/ui-table";
import { ref, type Ref } from "../reactivity";
import { stepTowards } from "./direction";
import { createEdgeScroll, followPointerDrag } from "./pointer-drag";

/** On each row that can be dragged: its id. The rows in one parent are one list. */
export const ROW_ATTRIBUTE = "data-as-row";
const ROW = `[${ROW_ATTRIBUTE}]`;

/** How far beside the list the pointer may be, in px. */
const REACH = 40;

export interface DropPlace {
  id: string;
  position: ColumnReorderPosition;
}

/**
 * Dragging the rows of a list: those of the settings from top to bottom, chips and headers from left
 * to right. How they stand and which box scrolls is read from the page.
 */
export interface RowDrag {
  /** The dragged row. */
  dragged: Ref<string | null>;
  /** Where it goes when it is dropped now; `null` also where it would stay. */
  place: Ref<DropPlace | null>;
  /** The `pointerdown` of a row, or of a grip in it, which needs `touch-action: none`. */
  onDown: (event: PointerEvent) => void;
}

export function createRowDrag(
  onReorder: (id: string, target: string, position: ColumnReorderPosition) => void,
): RowDrag {
  const dragged = ref<string | null>(null);
  const place = ref<DropPlace | null>(null);
  let end = () => {};

  function onDown(event: PointerEvent): void {
    if (event.button !== 0 || !event.isPrimary) return;
    const row = (event.currentTarget as Element).closest<HTMLElement>(ROW);
    const id = row?.getAttribute(ROW_ATTRIBUTE);
    if (!row?.parentElement || !id) return;
    const list = row.parentElement;
    const axis = axisOf(rowsIn(list));
    const box = scrollBoxOf(list, axis);
    const scroll = box && createEdgeScroll(box, axis === "y" ? event.clientY : event.clientX, axis);
    let x = 0;
    let y = 0;
    const look = () => {
      const next = placeAt(rowsIn(list), id, axis, x, y);
      const now = place.value;
      if (next?.id !== now?.id || next?.position !== now?.position) place.value = next;
    };

    end();
    end = followPointerDrag(event, {
      onMove(toX, toY) {
        if (dragged.value === null) {
          dragged.value = id;
          // By itself at an edge, or by the wheel: other rows come below the pointer.
          box?.addEventListener("scroll", look);
        }
        x = toX;
        y = toY;
        look();
        scroll?.moveTo(axis === "y" ? y : x);
      },
      onDrop() {
        if (place.value) onReorder(id, place.value.id, place.value.position);
      },
      onEnd() {
        box?.removeEventListener("scroll", look);
        scroll?.stop();
        dragged.value = null;
        place.value = null;
      },
    });
  }

  return { dragged, place, onDown };
}

const rowsIn = (list: Element) => [...list.children].filter((child) => child.matches(ROW));

/** `x` as soon as two rows stand side by side: chips may take several lines. */
function axisOf(rows: readonly Element[]): "x" | "y" {
  const rects = rows.map((row) => row.getBoundingClientRect());
  const isBeside = rects.some((rect, i) => {
    const next = rects[i + 1];
    return next && next.top < rect.bottom && next.bottom > rect.top;
  });
  return isBeside ? "x" : "y";
}

function scrollBoxOf(list: Element, axis: "x" | "y"): HTMLElement | undefined {
  for (let el: Element | null = list; el; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el);
    const [overflow, isFull] =
      axis === "y"
        ? [overflowY, el.scrollHeight > el.clientHeight]
        : [overflowX, el.scrollWidth > el.clientWidth];
    if (isFull && /auto|scroll/.test(overflow)) return el as HTMLElement;
  }
  return undefined;
}

function placeAt(
  rows: readonly Element[],
  id: string,
  axis: "x" | "y",
  x: number,
  y: number,
): DropPlace | null {
  const ids = rows.map((row) => row.getAttribute(ROW_ATTRIBUTE)!);
  let nearest: { at: number; distance: number; isAfter: boolean } | undefined;
  for (const [at, row] of rows.entries()) {
    const { left, right, top, bottom, width, height } = row.getBoundingClientRect();
    const aside = Math.max(left - x, x - right, 0);
    const above = Math.max(top - y, y - bottom, 0);
    const distance = Math.hypot(aside, above);
    if (distance > REACH || (nearest && nearest.distance <= distance)) continue;
    const isAfter =
      axis === "y"
        ? y >= top + height / 2
        : stepTowards(x < left + width / 2 ? "left" : "right", row) > 0;
    nearest = { at, distance, isAfter };
  }
  if (!nearest) return null;
  const { at, isAfter } = nearest;
  const from = ids.indexOf(id);
  const to = isAfter ? at + 1 : at;
  // There it stands already.
  if (to === from || to === from + 1) return null;
  return { id: ids[at]!, position: isAfter ? "after" : "before" };
}
